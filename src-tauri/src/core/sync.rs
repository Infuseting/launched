pub use crate::core::download::DownloadProgress as SyncProgress;
use crate::core::download::{Checksum, DownloadEngine, DownloadTask};
use futures::stream::{self, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{Emitter, Manager};

#[derive(Debug, Default, Deserialize, Serialize, Clone)]
struct CachedFileEntry {
    size: u64,
    mtime_ms: u64,
    md5: String,
}

#[derive(Debug, Default, Deserialize, Serialize)]
struct SyncCache {
    entries: HashMap<String, CachedFileEntry>,
    #[serde(skip)]
    dirty: bool,
}

impl SyncCache {
    async fn load(base_dir: &Path) -> Self {
        let path = base_dir.join(crate::core::optional_files::SYNC_CACHE_NAME);
        let Ok(content) = tokio::fs::read_to_string(&path).await else {
            return Self::default();
        };
        serde_json::from_str(&content).unwrap_or_default()
    }

    async fn save(&mut self, base_dir: &Path) {
        if !self.dirty {
            return;
        }
        let path = base_dir.join(crate::core::optional_files::SYNC_CACHE_NAME);
        let tmp_path = base_dir.join(format!(
            ".tmp_{}_{}",
            uuid::Uuid::new_v4().simple(),
            crate::core::optional_files::SYNC_CACHE_NAME
        ));
        if let Ok(json) = serde_json::to_string(&self) {
            if tokio::fs::write(&tmp_path, json).await.is_ok() {
                if tokio::fs::rename(&tmp_path, &path).await.is_ok() {
                    self.dirty = false;
                } else {
                    let _ = tokio::fs::remove_file(&tmp_path).await;
                }
            }
        }
    }

    fn update(&mut self, key: String, size: u64, mtime_ms: u64, md5: String) {
        let changed = self
            .entries
            .get(&key)
            .map(|e| e.size != size || e.mtime_ms != mtime_ms || !e.md5.eq_ignore_ascii_case(&md5))
            .unwrap_or(true);
        if changed {
            self.entries.insert(
                key,
                CachedFileEntry {
                    size,
                    mtime_ms,
                    md5: md5.to_lowercase(),
                },
            );
            self.dirty = true;
        }
    }

    fn remove(&mut self, key: &str) {
        if self.entries.remove(key).is_some() {
            self.dirty = true;
        }
    }

    fn retain_keys(&mut self, valid_keys: &HashSet<String>) {
        let before = self.entries.len();
        self.entries.retain(|k, _| valid_keys.contains(k));
        if self.entries.len() != before {
            self.dirty = true;
        }
    }
}

async fn file_stat(path: &Path) -> Option<(u64, u64)> {
    let meta = tokio::fs::metadata(path).await.ok()?;
    if !meta.is_file() {
        return None;
    }
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)?;
    Some((meta.len(), mtime_ms))
}

fn file_stat_sync(path: &Path) -> Option<(u64, u64)> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)?;
    Some((meta.len(), mtime_ms))
}

#[derive(Debug, Default, Deserialize, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SyncFileType {
    #[default]
    Mandatory,
    Optional,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SyncFile {
    pub name: String,
    pub size: String,
    pub md5: String,
    #[serde(rename = "type", default)]
    pub file_type: SyncFileType,
}

pub(crate) fn relative_path_key(path: &str) -> String {
    let normalized = path.replace('\\', "/");
    if cfg!(windows) {
        normalized.to_lowercase()
    } else {
        normalized
    }
}

impl SyncFile {
    /**
     * Returns destination relative path on the client by stripping "mandatory/" or "optional/" prefix.
     */
    pub fn destination_path(&self) -> String {
        let normalized = self.name.replace('\\', "/");
        let stripped = if let Some(s) = normalized.strip_prefix("mandatory/") {
            s
        } else if let Some(s) = normalized.strip_prefix("optional/") {
            s
        } else {
            &normalized
        };
        stripped.to_string()
    }
}

/// Validate portable relative paths, including Windows drive paths and alternate streams.
pub(crate) fn validate_relative_path(path: &str) -> Result<(), String> {
    let normalized = path.replace('\\', "/");
    let clean = normalized.strip_suffix('/').unwrap_or(&normalized);
    if clean.is_empty()
        || clean.split('/').any(|part| {
            part.is_empty()
                || part == "."
                || part == ".."
                || part.ends_with(['.', ' '])
                || part
                    .chars()
                    .any(|c| c.is_control() || "<>:\"|?*".contains(c))
                || matches!(
                    part.split('.')
                        .next()
                        .unwrap_or("")
                        .to_ascii_uppercase()
                        .as_str(),
                    "CON"
                        | "PRN"
                        | "AUX"
                        | "NUL"
                        | "COM1"
                        | "COM2"
                        | "COM3"
                        | "COM4"
                        | "COM5"
                        | "COM6"
                        | "COM7"
                        | "COM8"
                        | "COM9"
                        | "LPT1"
                        | "LPT2"
                        | "LPT3"
                        | "LPT4"
                        | "LPT5"
                        | "LPT6"
                        | "LPT7"
                        | "LPT8"
                        | "LPT9"
                )
        })
    {
        return Err(format!("Chemin de synchronisation invalide : {path}"));
    }
    Ok(())
}

/// Reject links in existing ancestors before reading, renaming or deleting files.
pub(crate) async fn local_path(base_dir: &Path, relative: &str) -> Result<PathBuf, String> {
    let mut verified = HashSet::new();
    local_path_with_cache(base_dir, relative, &mut verified).await
}

/// Same as `local_path`, reusing already-verified non-symlink ancestors across many paths.
pub(crate) async fn local_path_with_cache(
    base_dir: &Path,
    relative: &str,
    verified_ancestors: &mut HashSet<PathBuf>,
) -> Result<PathBuf, String> {
    local_path_with_cache_sync(base_dir, relative, verified_ancestors)
}

/// Synchronous version of `local_path_with_cache` for batching inside `spawn_blocking`.
pub(crate) fn local_path_with_cache_sync(
    base_dir: &Path,
    relative: &str,
    verified_ancestors: &mut HashSet<PathBuf>,
) -> Result<PathBuf, String> {
    validate_relative_path(relative)?;
    let normalized = relative.replace('\\', "/");
    let target = base_dir.join(normalized.trim_end_matches('/'));
    for ancestor in target.ancestors().collect::<Vec<_>>().into_iter().rev() {
        if verified_ancestors.contains(ancestor) {
            continue;
        }
        match std::fs::symlink_metadata(ancestor) {
            Ok(meta) if meta.file_type().is_symlink() => {
                return Err(format!("Lien symbolique interdit : {}", ancestor.display()));
            }
            // A file ancestor is a type conflict, staged separately by sync.
            // Its descendants cannot contain links until that conflict is resolved.
            Ok(meta) if meta.is_file() => break,
            Ok(_) => {
                verified_ancestors.insert(ancestor.to_path_buf());
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.to_string()),
        }
    }
    Ok(target)
}

pub(crate) fn validate_manifest(manifest: &[SyncFile]) -> Result<(), String> {
    let mut files = HashSet::new();
    let mut directories = HashSet::new();
    for file in manifest {
        validate_relative_path(&file.name)?;
        let dest = file.destination_path();
        if dest.is_empty() {
            continue;
        } // mandatory/ and optional/ roots
        if crate::core::optional_files::is_launcher_metadata(&dest) {
            return Err(format!("Chemin réservé au launcher : {dest}"));
        }
        validate_relative_path(&dest)?;
        let key = dest.trim_end_matches('/').to_lowercase();
        if dest.ends_with('/') {
            directories.insert(key.clone());
        } else if !files.insert(key.clone()) {
            return Err(format!(
                "Plusieurs fichiers ciblent le même chemin : {dest}"
            ));
        }
        let mut parent = Path::new(&key).parent();
        while let Some(path) = parent.filter(|p| !p.as_os_str().is_empty()) {
            directories.insert(path.to_string_lossy().replace('\\', "/"));
            parent = path.parent();
        }
    }
    if let Some(conflict) = files.intersection(&directories).next() {
        return Err(format!("Un fichier remplace un dossier : {conflict}"));
    }
    for path in &files {
        if files.contains(&format!("{path}.disabled"))
            || directories.contains(&format!("{path}.disabled"))
        {
            return Err(format!(
                "Chemin réservé à la désactivation : {path}.disabled"
            ));
        }
    }
    Ok(())
}

pub(crate) fn download_url(manifest_url: &str, source: &str) -> Result<String, String> {
    let mut url = reqwest::Url::parse(manifest_url).map_err(|e| e.to_string())?;
    url.set_query(None);
    url.set_fragment(None);
    let normalized = source.replace('\\', "/");
    let json_manifest = url.path().ends_with(".json");
    let mut segments = url
        .path_segments_mut()
        .map_err(|_| "URL de synchronisation invalide")?;
    segments.pop_if_empty();
    if json_manifest {
        segments.pop();
    }
    segments.extend(normalized.split('/'));
    drop(segments);
    Ok(url.to_string())
}

/**
 * Service for synchronizing session files.
 */
pub struct SyncService;

impl SyncService {
    /**
     * Fetches manifest from the remote URL.
     */
    pub async fn fetch_manifest(
        &self,
        app: &tauri::AppHandle,
        url: &str,
    ) -> Result<Vec<SyncFile>, String> {
        let manifest = crate::auth::discord::site_get(app, url)
            .await?
            .json::<Vec<SyncFile>>()
            .await
            .map_err(|e| e.to_string())?;
        validate_manifest(&manifest)?;
        Ok(manifest)
    }

    /**
     * Synchronizes directories based on server manifest.
     */
    pub async fn sync(
        &self,
        app: &tauri::AppHandle,
        window: &tauri::Window,
        base_dir: &Path,
        manifest_url: &str,
        sync_dirs: &str,
        enabled_optional_files: Option<&[String]>,
    ) -> Result<(), String> {
        self.sync_with_bytes(
            app,
            window,
            base_dir,
            manifest_url,
            sync_dirs,
            enabled_optional_files,
        )
        .await
        .map(|_| ())
    }

    pub async fn sync_with_bytes(
        &self,
        app: &tauri::AppHandle,
        window: &tauri::Window,
        base_dir: &Path,
        manifest_url: &str,
        sync_dirs: &str,
        enabled_optional_files: Option<&[String]>,
    ) -> Result<u64, String> {
        log::info!(
            "SyncService::sync starting (manifest_url={}, base_dir={}, sync_dirs={})",
            manifest_url,
            base_dir.display(),
            sync_dirs
        );
        let manifest = self.fetch_manifest(app, manifest_url).await.map_err(|e| {
            log::error!(
                "Failed to fetch/validate manifest from {}: {}",
                manifest_url,
                e
            );
            e
        })?;
        self.sync_with_manifest_and_bytes(
            window,
            base_dir,
            manifest_url,
            sync_dirs,
            enabled_optional_files,
            manifest,
        )
        .await
    }

    pub async fn sync_with_manifest_and_bytes(
        &self,
        window: &tauri::Window,
        base_dir: &Path,
        manifest_url: &str,
        sync_dirs: &str,
        enabled_optional_files: Option<&[String]>,
        manifest: Vec<SyncFile>,
    ) -> Result<u64, String> {
        log::info!("Fetched sync manifest with {} entries", manifest.len());
        let sync_dir_list: Vec<&str> = sync_dirs
            .split(',')
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .collect();

        // Validate every path before any local mutation in a single blocking pass.
        {
            let base = base_dir.to_path_buf();
            let dests: Vec<String> = manifest
                .iter()
                .map(SyncFile::destination_path)
                .filter(|d| !d.is_empty())
                .collect();
            let dirs: Vec<String> = sync_dir_list.iter().map(|s| (*s).to_string()).collect();
            tokio::task::spawn_blocking(move || -> Result<(), String> {
                let mut verified_ancestors = HashSet::new();
                for dest in &dests {
                    local_path_with_cache_sync(&base, dest, &mut verified_ancestors)?;
                }
                for dir_name in &dirs {
                    if crate::core::optional_files::is_launcher_metadata(dir_name) {
                        return Err("Dossier de synchronisation réservé au launcher".into());
                    }
                    local_path_with_cache_sync(&base, dir_name, &mut verified_ancestors)?;
                }
                Ok(())
            })
            .await
            .map_err(|e| e.to_string())??;
        }

        let managed = crate::core::optional_files::OptionalFilesManager::managed_files(
            base_dir,
            enabled_optional_files.unwrap_or(&[]),
        )
        .await?;
        let mut conflicts = crate::core::sync_conflicts::SyncConflicts::prepare(
            base_dir,
            &manifest,
            &sync_dir_list,
            &managed,
        )
        .await?;
        let result = self
            .sync_manifest(
                window,
                base_dir,
                manifest_url,
                &sync_dir_list,
                enabled_optional_files,
                &manifest,
            )
            .await;
        match result {
            Ok(bytes) => conflicts.commit().await.map(|()| bytes),
            Err(error) => match conflicts.rollback().await {
                Ok(()) => Err(error),
                Err(restore) => Err(format!("{error}. Restauration incomplète : {restore}")),
            },
        }
    }

    async fn sync_manifest(
        &self,
        window: &tauri::Window,
        base_dir: &Path,
        manifest_url: &str,
        sync_dir_list: &[&str],
        enabled_optional_files: Option<&[String]>,
        manifest: &[SyncFile],
    ) -> Result<u64, String> {
        crate::core::optional_files::OptionalFilesManager::record_manifest(
            base_dir,
            manifest,
            enabled_optional_files.unwrap_or(&[]),
        )
        .await?;

        let enabled_set = crate::core::optional_files::OptionalFilesManager::resolve_selection(
            manifest,
            enabled_optional_files,
        );

        // 4. Prepare download tasks for files needing update
        // Handle optional file toggles first (typically a small subset of the manifest).
        for sync_file in manifest {
            if sync_file.file_type != SyncFileType::Optional {
                continue;
            }
            let dest_path = sync_file.destination_path();
            if dest_path.is_empty() || dest_path == "/" {
                continue;
            }
            let normalized_dest = dest_path.replace('\\', "/");
            if normalized_dest.ends_with('/') {
                continue;
            }
            let is_enabled = enabled_set.contains(&normalized_dest);
            crate::core::optional_files::OptionalFilesManager::toggle_file(
                base_dir,
                &normalized_dest,
                is_enabled,
            )
            .await?;
        }

        let mut cache = SyncCache::load(base_dir).await;
        let (cache_hits, to_check, seen_keys) = {
            let base = base_dir.to_path_buf();
            let manifest_owned = manifest.to_vec();
            let enabled_owned = enabled_set.clone();
            let cache_entries = cache.entries.clone();
            tokio::task::spawn_blocking(move || -> Result<_, String> {
                let mut verified_ancestors = HashSet::new();
                let mut seen_keys = HashSet::with_capacity(manifest_owned.len());
                let mut cache_hits = 0usize;
                let mut to_check = Vec::new();

                for sync_file in manifest_owned {
                    let dest_path = sync_file.destination_path();
                    if dest_path.is_empty() || dest_path == "/" {
                        continue; // Skip root folder entries (e.g. "mandatory/", "optional/")
                    }

                    let normalized_dest = dest_path.replace('\\', "/");
                    let is_dir = normalized_dest.ends_with('/');
                    let local_file_path = local_path_with_cache_sync(
                        &base,
                        &normalized_dest,
                        &mut verified_ancestors,
                    )?;

                    if is_dir {
                        std::fs::create_dir_all(&local_file_path).map_err(|e| e.to_string())?;
                        continue;
                    }

                    if sync_file.file_type == SyncFileType::Optional
                        && !enabled_owned.contains(&normalized_dest)
                    {
                        // Do not download disabled optional files
                        continue;
                    }

                    let expected_size = sync_file.size.parse::<u64>().ok();
                    let checksum = if !sync_file.md5.is_empty() {
                        Some(Checksum::Md5(sync_file.md5.clone()))
                    } else {
                        None
                    };

                    let cache_key = relative_path_key(&normalized_dest);
                    seen_keys.insert(cache_key.clone());

                    let local_stat = file_stat_sync(&local_file_path);
                    if let (Some((size, mtime_ms)), false) = (local_stat, sync_file.md5.is_empty())
                    {
                        let hit = expected_size.map(|s| s == size).unwrap_or(true)
                            && cache_entries.get(&cache_key).is_some_and(|entry| {
                                entry.size == size
                                    && entry.mtime_ms == mtime_ms
                                    && entry.md5.eq_ignore_ascii_case(&sync_file.md5)
                            });
                        if hit {
                            cache_hits += 1;
                            continue;
                        }
                    }

                    to_check.push((
                        sync_file.name,
                        normalized_dest,
                        cache_key,
                        local_file_path,
                        expected_size,
                        checksum,
                        sync_file.md5,
                        local_stat,
                    ));
                }

                Ok((cache_hits, to_check, seen_keys))
            })
            .await
            .map_err(|e| e.to_string())??
        };

        let cache_misses = to_check.len();
        let checked_results = stream::iter(to_check.into_iter().map(
            |(
                source_name,
                normalized_dest,
                cache_key,
                local_file_path,
                expected_size,
                checksum,
                md5,
                local_stat,
            )| async move {
                let valid =
                    DownloadEngine::is_file_valid(&local_file_path, expected_size, &checksum).await;
                let stat = if valid {
                    match local_stat {
                        Some(s) => Some(s),
                        None => file_stat(&local_file_path).await,
                    }
                } else {
                    None
                };
                (
                    source_name,
                    normalized_dest,
                    cache_key,
                    local_file_path,
                    expected_size,
                    checksum,
                    md5,
                    valid,
                    stat,
                )
            },
        ))
        .buffer_unordered(16)
        .collect::<Vec<_>>()
        .await;

        let mut tasks = Vec::new();
        for (
            source_name,
            normalized_dest,
            cache_key,
            local_file_path,
            expected_size,
            checksum,
            md5,
            valid,
            stat,
        ) in checked_results
        {
            if valid {
                if let (Some((size, mtime_ms)), false) = (stat, md5.is_empty()) {
                    cache.update(cache_key, size, mtime_ms, md5);
                }
            } else {
                cache.remove(&cache_key);
                let file_url = download_url(manifest_url, &source_name)?;
                tasks.push(DownloadTask {
                    url: file_url,
                    dest: local_file_path,
                    size: expected_size,
                    checksum,
                    is_executable: false,
                    description: Some(normalized_dest),
                });
            }
        }

        log::info!(
            "Sync cache stats: {} hit(s), {} checked, {} to download",
            cache_hits,
            cache_misses,
            tasks.len()
        );

        let downloaded_bytes: u64 = tasks.iter().filter_map(|t| t.size).sum();

        if tasks.is_empty() {
            let _ = window.emit(
                "sync-progress",
                SyncProgress {
                    current_file: "Tous les fichiers sont à jour".to_string(),
                    files_done: 0,
                    total_files: 0,
                    percentage: 100.0,
                },
            );
        } else {
            let auth_token = crate::auth::discord::current_auth_token(window.app_handle())?;
            let engine = DownloadEngine::new(16).with_auth_token(auth_token);
            engine
                .download_all(Some(window), tasks.clone(), "Synchronisation")
                .await?;
            for task in &tasks {
                if let (Some(desc), Some(Checksum::Md5(md5)), Some((size, mtime_ms))) = (
                    &task.description,
                    &task.checksum,
                    file_stat(&task.dest).await,
                ) {
                    cache.update(relative_path_key(desc), size, mtime_ms, md5.clone());
                }
            }
        }

        cache.retain_keys(&seen_keys);
        cache.save(base_dir).await;

        // Only remove obsolete versions after all replacements downloaded successfully.
        let cleanup_started = std::time::Instant::now();
        let manifest_index = ManifestCleanupIndex::from_manifest(manifest);
        for dir_name in sync_dir_list {
            let path = local_path(base_dir, dir_name).await?;
            if path.exists() {
                self.cleanup_local_files_indexed(&path, &manifest_index, base_dir)
                    .await?;
            }
        }
        log::info!(
            "Sync cleanup completed in {} ms",
            cleanup_started.elapsed().as_millis()
        );
        crate::core::optional_files::OptionalFilesManager::cleanup_replaced_files(
            base_dir,
            manifest,
            enabled_optional_files.unwrap_or(&[]),
        )
        .await?;

        Ok(downloaded_bytes)
    }

    /**
     * Recursively cleans up local files that are not in the manifest.
     */
    #[cfg(test)]
    pub(crate) async fn cleanup_local_files(
        &self,
        current_path: &Path,
        manifest: &[SyncFile],
        base_dir: &Path,
    ) -> Result<(), String> {
        let index = ManifestCleanupIndex::from_manifest(manifest);
        self.cleanup_local_files_indexed(current_path, &index, base_dir)
            .await
    }

    async fn cleanup_local_files_indexed(
        &self,
        current_path: &Path,
        index: &ManifestCleanupIndex,
        base_dir: &Path,
    ) -> Result<(), String> {
        let mut entries = tokio::fs::read_dir(current_path)
            .await
            .map_err(|e| e.to_string())?;

        while let Some(entry) = entries.next_entry().await.map_err(|e| e.to_string())? {
            let path = entry.path();
            let relative_path = path.strip_prefix(base_dir).map_err(|e| e.to_string())?;
            let mut relative_path_str = relative_path.to_string_lossy().replace('\\', "/");

            let file_type = entry.file_type().await.map_err(|e| e.to_string())?;
            if file_type.is_symlink() {
                return Err(format!("Lien symbolique interdit : {}", path.display()));
            }
            if file_type.is_dir() {
                // Ensure directory path ends with / for comparison
                if !relative_path_str.ends_with('/') {
                    relative_path_str.push('/');
                }

                // Recurse into directory
                Box::pin(self.cleanup_local_files_indexed(&path, index, base_dir)).await?;

                // Remove directory if empty AND not in manifest
                let mut sub_entries = tokio::fs::read_dir(&path)
                    .await
                    .map_err(|e| e.to_string())?;
                if sub_entries
                    .next_entry()
                    .await
                    .map_err(|e| e.to_string())?
                    .is_none()
                {
                    let in_manifest = index.dirs.contains(&relative_path_key(&relative_path_str));
                    if !in_manifest {
                        tokio::fs::remove_dir(&path)
                            .await
                            .map_err(|e| e.to_string())?;
                    }
                }
            } else {
                let file_name = path.file_name().unwrap().to_string_lossy();
                let key = relative_path_key(&relative_path_str);
                let in_manifest = index.files.contains(&key);

                // Check if file is a valid .disabled version of an optional file in manifest
                let is_valid_disabled_optional =
                    if let Some(base_rel) = relative_path_str.strip_suffix(".disabled") {
                        index.optional_files.contains(&relative_path_key(base_rel))
                    } else {
                        false
                    };

                if !in_manifest && !is_valid_disabled_optional {
                    // Ignore files starting with '!'
                    if !file_name.starts_with('!') {
                        tokio::fs::remove_file(path)
                            .await
                            .map_err(|e| e.to_string())?;
                    }
                }
            }
        }
        Ok(())
    }
}

struct ManifestCleanupIndex {
    files: HashSet<String>,
    dirs: HashSet<String>,
    optional_files: HashSet<String>,
}

impl ManifestCleanupIndex {
    fn from_manifest(manifest: &[SyncFile]) -> Self {
        let mut files = HashSet::with_capacity(manifest.len());
        let mut dirs = HashSet::new();
        let mut optional_files = HashSet::new();
        for f in manifest {
            let dest = f.destination_path();
            if dest.is_empty() {
                continue;
            }
            let key = relative_path_key(&dest);
            if f.file_type == SyncFileType::Optional {
                optional_files.insert(key.clone());
            }
            files.insert(key);
            let mut dir_dest = dest;
            if !dir_dest.ends_with('/') {
                dir_dest.push('/');
            }
            dirs.insert(relative_path_key(&dir_dest));
        }
        Self {
            files,
            dirs,
            optional_files,
        }
    }
}
