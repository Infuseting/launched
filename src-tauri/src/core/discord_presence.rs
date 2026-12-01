mod rpc;

use super::settings::SettingsManager;
use crate::auth::secrets::SecretManager;
use fs2::FileExt;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    env,
    ffi::OsString,
    fs,
    io::{self, ErrorKind},
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};
use tauri::Manager;
use tokio::{io::AsyncReadExt, sync::Notify, time::sleep};

const LAUNCHED_APPLICATION_ID: &str = "1552256142317453423";
const LAUNCHED_LOGO_URL: &str = "https://launched.infuseting.fr/branding/launched-presence-v2.png";
const LAUNCHED_DISCORD_INVITE: &str = "https://discord.gg/MT2urwnNx";
const AGENT_JAR: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/discord-presence.jar"));
const WORKER_ENV: &str = "LAUNCHED_DISCORD_WORKER";
const CONFIG_ENV: &str = "LAUNCHED_DISCORD_PRESENCE";
const LOCK_DIR_ENV: &str = "LAUNCHED_DISCORD_LOCK_DIR";
const LOCK_POLL_INTERVAL: Duration = Duration::from_millis(250);

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordPresence {
    application_id: String,
    show_elapsed: bool,
    activity: Activity,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
struct Activity {
    #[serde(rename = "type")]
    kind: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    status_display_type: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    details: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    details_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    state: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    state_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    assets: Option<Assets>,
    #[serde(skip_serializing_if = "Option::is_none")]
    buttons: Option<Vec<Button>>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
struct Assets {
    #[serde(skip_serializing_if = "Option::is_none")]
    large_image: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    large_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    large_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    small_image: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    small_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    small_url: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
struct Button {
    label: String,
    url: String,
}

#[derive(Clone, Debug)]
pub(crate) struct PresenceContext<'a> {
    pub player: &'a str,
    pub uuid: &'a str,
    pub session: &'a str,
    pub minecraft: &'a str,
}

fn has_authority_braces(url: &str) -> bool {
    let Some((_, rest)) = url.split_once("://") else {
        return false;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or(rest);
    authority.contains('{') || authority.contains('}')
}

fn valid_url(url: &str) -> bool {
    url.len() <= 256
        && !has_authority_braces(url)
        && reqwest::Url::parse(url).is_ok_and(|parsed| {
            matches!(parsed.scheme(), "http" | "https")
                && parsed.username().is_empty()
                && parsed.password().is_none()
                && parsed.has_host()
        })
}

impl DiscordPresence {
    /// Substitute player and session template variables in a custom presence
    /// and re-apply Discord length/URL invariants after expansion.
    pub(crate) fn with_variables(mut self, ctx: &PresenceContext<'_>) -> Self {
        let player = sanitize_single_line(ctx.player);
        let uuid_simple = uuid::Uuid::parse_str(ctx.uuid)
            .map(|parsed| parsed.simple().to_string())
            .unwrap_or_else(|_| sanitize_single_line(ctx.uuid));
        let avatar = minecraft_avatar(ctx.uuid).unwrap_or_else(|| {
            format!(
                "https://mc-heads.net/avatar/{}/64.png",
                percent_encode_component(&player)
            )
        });
        let session = sanitize_single_line(ctx.session);
        let minecraft = sanitize_single_line(ctx.minecraft);

        let resolve_text_opt = |value: Option<String>, max_utf16: usize, min_utf16: usize| {
            value.and_then(|template| {
                let expanded = replace_variables(
                    &template,
                    &[
                        ("{player}", &player),
                        ("{uuid}", &uuid_simple),
                        ("{avatar}", &avatar),
                        ("{session}", &session),
                        ("{minecraft}", &minecraft),
                    ],
                );
                let cleaned = sanitize_single_line(&expanded);
                let truncated = truncate_utf16(&cleaned, max_utf16);
                (truncated.encode_utf16().count() >= min_utf16).then_some(truncated)
            })
        };

        let player_url = percent_encode_component(&player);
        let uuid_url = percent_encode_component(&uuid_simple);
        let session_url = percent_encode_component(&session);
        let minecraft_url = percent_encode_component(&minecraft);

        let resolve_url_opt = |value: Option<String>| {
            value.and_then(|template| {
                let expanded = replace_variables(
                    &template,
                    &[
                        ("{player}", &player_url),
                        ("{uuid}", &uuid_url),
                        ("{session}", &session_url),
                        ("{minecraft}", &minecraft_url),
                    ],
                );
                valid_url(&expanded).then_some(expanded)
            })
        };

        let resolve_image_opt = |value: Option<String>| {
            value.and_then(|image| {
                if image == "{avatar}" {
                    Some(avatar.clone())
                } else if image
                    .bytes()
                    .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, b'-' | b'_'))
                {
                    (!image.is_empty()).then_some(image)
                } else {
                    resolve_url_opt(Some(image))
                }
            })
        };

        self.activity.name = resolve_text_opt(self.activity.name.take(), 128, 2);
        self.activity.details = resolve_text_opt(self.activity.details.take(), 128, 2);
        self.activity.details_url = if self.activity.details.is_some() {
            resolve_url_opt(self.activity.details_url.take())
        } else {
            None
        };
        self.activity.state = resolve_text_opt(self.activity.state.take(), 128, 2);
        self.activity.state_url = if self.activity.state.is_some() {
            resolve_url_opt(self.activity.state_url.take())
        } else {
            None
        };
        if matches!(self.activity.status_display_type, Some(1)) && self.activity.state.is_none() {
            self.activity.status_display_type = None;
        }
        if matches!(self.activity.status_display_type, Some(2)) && self.activity.details.is_none() {
            self.activity.status_display_type = None;
        }

        if let Some(mut assets) = self.activity.assets.take() {
            assets.large_image = resolve_image_opt(assets.large_image.take());
            if assets.large_image.is_some() {
                assets.large_text = resolve_text_opt(assets.large_text.take(), 128, 2);
                assets.large_url = resolve_url_opt(assets.large_url.take());
            } else {
                assets.large_text = None;
                assets.large_url = None;
            }
            assets.small_image = resolve_image_opt(assets.small_image.take());
            if assets.small_image.is_some() {
                assets.small_text = resolve_text_opt(assets.small_text.take(), 128, 2);
                assets.small_url = resolve_url_opt(assets.small_url.take());
            } else {
                assets.small_text = None;
                assets.small_url = None;
            }
            if assets.large_image.is_some() || assets.small_image.is_some() {
                self.activity.assets = Some(assets);
            }
        }

        if let Some(buttons) = self.activity.buttons.take() {
            let resolved: Vec<Button> = buttons
                .into_iter()
                .filter_map(|button| {
                    let label = resolve_text_opt(Some(button.label), 32, 1)?;
                    let url = resolve_url_opt(Some(button.url))?;
                    Some(Button { label, url })
                })
                .collect();
            if !resolved.is_empty() {
                self.activity.buttons = Some(resolved);
            }
        }

        self
    }

    /// Add a public launch link without replacing explicitly configured buttons.
    /// The URL identifies the session; the receiver must still pass access checks.
    pub(crate) fn with_session_button(mut self, slug: Option<&str>, site: &reqwest::Url) -> Self {
        let Some(slug) = slug.filter(|slug| {
            !slug.is_empty()
                && slug.split('-').all(|part| {
                    !part.is_empty()
                        && part
                            .bytes()
                            .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit())
                })
        }) else {
            return self;
        };
        let mut target = site.clone();
        target.set_query(None);
        target.set_fragment(None);
        if let Ok(mut path) = target.path_segments_mut() {
            path.clear().push("launch").push(slug);
        } else {
            return self;
        }
        if !valid_url(target.as_str()) {
            return self;
        }
        let buttons = self.activity.buttons.get_or_insert_with(Vec::new);
        let already_present = buttons.iter().any(|button| {
            reqwest::Url::parse(&button.url).is_ok_and(|url| {
                url.origin() == target.origin() && url.path().trim_end_matches('/') == target.path()
            })
        });
        if buttons.len() < 2 && !already_present {
            buttons.push(Button {
                label: "Rejoindre sur Launched".into(),
                url: target.into(),
            });
        }
        self
    }

    pub(crate) fn launched(session_name: Option<&str>, account_uuid: Option<&str>) -> Self {
        Self {
            application_id: LAUNCHED_APPLICATION_ID.into(),
            show_elapsed: session_name.is_some(),
            activity: Activity {
                kind: 0,
                status_display_type: None,
                name: None,
                details: Some(
                    session_name.map_or_else(|| "Dans le launcher".into(), session_details),
                ),
                details_url: None,
                state: None,
                state_url: None,
                assets: Some(Assets {
                    large_image: Some(LAUNCHED_LOGO_URL.into()),
                    small_image: account_uuid.and_then(minecraft_avatar),
                    ..Assets::default()
                }),
                buttons: Some(vec![Button {
                    label: "Discord".into(),
                    url: LAUNCHED_DISCORD_INVITE.into(),
                }]),
            },
        }
    }

    fn is_valid(&self) -> bool {
        let activity = &self.activity;
        let id = &self.application_id;
        let mut links = vec![
            activity.details_url.as_deref(),
            activity.state_url.as_deref(),
        ];
        if let Some(assets) = &activity.assets {
            links.extend([assets.large_url.as_deref(), assets.small_url.as_deref()]);
            links.extend(
                [&assets.large_image, &assets.small_image]
                    .into_iter()
                    .map(|image| {
                        image.as_deref().filter(|value| {
                            *value != "{avatar}"
                                && !value.bytes().all(|ch| {
                                    ch.is_ascii_alphanumeric() || matches!(ch, b'-' | b'_')
                                })
                        })
                    }),
            );
        }
        (17..=20).contains(&id.len())
            && id.as_bytes()[0].is_ascii_digit()
            && !id.starts_with('0')
            && id.parse::<u64>().is_ok()
            && matches!(activity.kind, 0 | 2 | 3 | 5)
            && matches!(activity.status_display_type, None | Some(0..=2))
            && links.into_iter().flatten().all(valid_url)
            && activity.buttons.as_ref().map_or(true, |buttons| {
                buttons.len() <= 2
                    && buttons.iter().all(|button| {
                        (1..=32).contains(&button.label.encode_utf16().count())
                            && valid_url(&button.url)
                    })
            })
    }

    fn payload(&self, started_at: i64) -> Value {
        let mut activity = json!(self.activity);
        if self.show_elapsed {
            activity["timestamps"] = json!({"start": started_at});
        }
        activity
    }
}

fn sanitize_single_line(text: &str) -> String {
    text.chars()
        .filter(|ch| !ch.is_control() || ch.is_whitespace())
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn truncate_utf16(text: &str, max_units: usize) -> String {
    text.chars()
        .scan(max_units, |remaining, ch| {
            *remaining = remaining.checked_sub(ch.len_utf16())?;
            Some(ch)
        })
        .collect()
}

fn replace_variables(input: &str, vars: &[(&str, &str)]) -> String {
    let mut output = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(pos) = rest.find('{') {
        output.push_str(&rest[..pos]);
        rest = &rest[pos..];
        if let Some((token, value)) = vars.iter().find(|(token, _)| rest.starts_with(token)) {
            output.push_str(value);
            rest = &rest[token.len()..];
        } else {
            output.push('{');
            rest = &rest[1..];
        }
    }
    output.push_str(rest);
    output
}

fn percent_encode_component(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(byte as char);
        } else {
            use std::fmt::Write as _;
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}

fn session_details(name: &str) -> String {
    let name = sanitize_single_line(name);
    if name.is_empty() {
        return "En jeu".into();
    }
    truncate_utf16(&format!("Sur {name}"), 128)
}

fn minecraft_avatar(account_uuid: &str) -> Option<String> {
    let uuid = uuid::Uuid::parse_str(account_uuid).ok()?;
    (!uuid.is_nil()).then(|| format!("https://mc-heads.net/avatar/{}/64.png", uuid.simple()))
}

pub(crate) fn deserialize_optional<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<DiscordPresence>, D::Error> {
    let value = Value::deserialize(deserializer)?;
    Ok(serde_json::from_value::<DiscordPresence>(value)
        .ok()
        .filter(DiscordPresence::is_valid))
}

pub(crate) fn configure_java(
    cmd: &mut Command,
    game_dir: &Path,
    app_dir: &Path,
    presence: &DiscordPresence,
) -> io::Result<()> {
    let executable = env::current_exe()?;
    #[cfg(target_os = "linux")]
    let executable = env::var_os("APPIMAGE")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute() && path.is_file())
        .unwrap_or(executable);
    let jar_hash = Sha256::digest(AGENT_JAR);
    let file = format!("discord-presence-{jar_hash:x}.jar");
    let mut jar = app_dir.join("discord-presence").join(&file);
    let mut agent_arg = OsString::from("-javaagent:");
    if jar.to_string_lossy().contains('=') {
        // HotSpot uses '=' to separate a javaagent path from its options.
        let relative = PathBuf::from(".launched").join(file);
        jar = game_dir.join(&relative);
        agent_arg.push(relative);
    } else {
        agent_arg.push(&jar);
    }
    install_agent(&jar)?;

    let config = serde_json::to_string(presence)?;
    cmd.arg(agent_arg)
        .env(WORKER_ENV, executable)
        .env(CONFIG_ENV, config)
        .env(LOCK_DIR_ENV, app_dir.join("discord-presence"));
    #[cfg(unix)]
    cmd.env(
        "LAUNCHED_DISCORD_LIBRARY_PATH",
        env::var_os("LD_LIBRARY_PATH").unwrap_or_default(),
    );
    Ok(())
}

fn install_agent(jar: &Path) -> io::Result<()> {
    if fs::read(jar).is_ok_and(|bytes| bytes == AGENT_JAR) {
        return Ok(());
    }
    fs::create_dir_all(jar.parent().unwrap())?;
    let temporary = jar.with_extension(uuid::Uuid::new_v4().to_string());
    let result = fs::write(&temporary, AGENT_JAR).and_then(|_| fs::rename(&temporary, jar));
    if result.is_err() {
        let _ = fs::remove_file(temporary);
        if fs::read(jar).is_ok_and(|bytes| bytes == AGENT_JAR) {
            return Ok(());
        }
    }
    result
}

struct PresenceLocks {
    game: fs::File,
    launcher: fs::File,
}

impl PresenceLocks {
    fn open(dir: &Path) -> io::Result<Self> {
        fs::create_dir_all(dir)?;
        let open = |file| {
            fs::OpenOptions::new()
                .read(true)
                .write(true)
                .create(true)
                .truncate(false)
                .open(dir.join(file))
        };
        Ok(Self {
            game: open("game.lock")?,
            launcher: open("launcher.lock")?,
        })
    }

    fn game_active(&self) -> io::Result<bool> {
        if acquired(FileExt::try_lock_exclusive(&self.game))? {
            FileExt::unlock(&self.game)?;
            return Ok(false);
        }
        Ok(true)
    }

    fn acquire_launcher(&self) -> io::Result<bool> {
        if self.game_active()? || !acquired(FileExt::try_lock_exclusive(&self.launcher))? {
            return Ok(false);
        }
        // A game might have started between probing and acquiring the lease.
        if self.game_active()? {
            FileExt::unlock(&self.launcher)?;
            return Ok(false);
        }
        Ok(true)
    }
}

fn acquired(result: io::Result<()>) -> io::Result<bool> {
    match result {
        Ok(()) => Ok(true),
        Err(error) if error.raw_os_error() == fs2::lock_contended_error().raw_os_error() => {
            Ok(false)
        }
        Err(error) => Err(error),
    }
}

async fn wait_for(mut ready: impl FnMut() -> io::Result<bool>) -> io::Result<()> {
    while !ready()? {
        sleep(LOCK_POLL_INTERVAL).await;
    }
    Ok(())
}

#[derive(Default)]
pub(crate) struct LauncherPresenceState {
    account_changed: Notify,
}

pub(crate) fn notify_account_change(app: &tauri::AppHandle) {
    if let Some(presence) = app.try_state::<LauncherPresenceState>() {
        presence.account_changed.notify_one();
    }
}

fn active_account_uuid(app: &tauri::AppHandle) -> Option<String> {
    let settings = SettingsManager::load(app);
    SecretManager::get_active_account(app, settings.active_account_uuid.as_deref())
        .map_err(|error| log::error!("Could not read account for Discord presence: {error}"))
        .ok()
        .flatten()
        .map(|account| account.uuid)
}

pub(crate) async fn launcher_presence(app: &tauri::AppHandle, app_dir: &Path) -> io::Result<()> {
    let locks = PresenceLocks::open(&app_dir.join("discord-presence"))?;
    let state = app.state::<LauncherPresenceState>();
    loop {
        wait_for(|| locks.acquire_launcher()).await?;
        let account_uuid = active_account_uuid(app);
        let config = DiscordPresence::launched(None, account_uuid.as_deref());
        rpc::publish_until(&config, async {
            let game_started = wait_for(|| locks.game_active());
            tokio::pin!(game_started);
            loop {
                tokio::select! {
                    biased;
                    result = &mut game_started => return result,
                    _ = state.account_changed.notified() => {
                        if active_account_uuid(app) != account_uuid {
                            return Ok(());
                        }
                    }
                }
            }
        })
        .await?;
        FileExt::unlock(&locks.launcher)?;
    }
}

// Entered before Tauri setup. The only lifetime signal is the pipe from Java.
#[tokio::main(flavor = "current_thread")]
pub async fn run_worker() -> io::Result<()> {
    let config = env::var(CONFIG_ENV)
        .ok()
        .and_then(|value| serde_json::from_str::<DiscordPresence>(&value).ok())
        .filter(DiscordPresence::is_valid)
        .ok_or(ErrorKind::InvalidInput)?;
    let lock_dir = env::var_os(LOCK_DIR_ENV).ok_or(ErrorKind::InvalidInput)?;
    let locks = PresenceLocks::open(Path::new(&lock_dir))?;

    let mut pipe = tokio::io::stdin();
    let mut signal = [0u8; 1];
    let shutdown = async { pipe.read(&mut signal).await.map(|_| ()) };
    tokio::pin!(shutdown);

    // Mark the game active before waiting for any launcher to clear its status.
    // Shared leases allow concurrent games while keeping the launcher suspended.
    tokio::select! {
        biased;
        result = &mut shutdown => return result,
        result = wait_for(|| acquired(FileExt::try_lock_shared(&locks.game))) => result?,
    }
    tokio::select! {
        biased;
        result = &mut shutdown => return result,
        result = wait_for(|| acquired(FileExt::try_lock_shared(&locks.launcher))) => result?,
    }
    rpc::publish_until(&config, shutdown).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_game_presence_adds_a_public_session_link_without_credentials() {
        let site =
            reqwest::Url::parse("https://launched.example/?token=must-not-be-shared#private")
                .unwrap();
        let presence = DiscordPresence::launched(Some("MineRP"), None)
            .with_session_button(Some("mine-rp"), &site);
        assert!(presence.is_valid());
        assert_eq!(
            presence.payload(123)["buttons"],
            json!([
                {"label": "Discord", "url": LAUNCHED_DISCORD_INVITE},
                {"label": "Rejoindre sur Launched", "url": "https://launched.example/launch/mine-rp"},
            ])
        );
    }

    #[test]
    fn session_button_preserves_custom_buttons_and_never_exceeds_two() {
        let site = reqwest::Url::parse("https://launched.example/").unwrap();
        let mut without_buttons = DiscordPresence::launched(Some("MineRP"), None);
        without_buttons.activity.buttons = None;
        assert_eq!(
            without_buttons
                .with_session_button(Some("mine-rp"), &site)
                .payload(0)["buttons"],
            json!([
                {"label": "Rejoindre sur Launched", "url": "https://launched.example/launch/mine-rp"}
            ])
        );
        let mut custom = DiscordPresence::launched(Some("MineRP"), None);
        custom.activity.buttons = Some(vec![Button {
            label: "Site".into(),
            url: "https://example.com/".into(),
        }]);
        let linked = custom.with_session_button(Some("mine-rp"), &site);
        assert_eq!(linked.payload(0)["buttons"][0]["label"], "Site");
        assert_eq!(linked.payload(0)["buttons"].as_array().unwrap().len(), 2);
        let before = linked.payload(0);
        let full = linked.with_session_button(Some("another-session"), &site);
        assert_eq!(full.payload(0), before);

        let mut configured = DiscordPresence::launched(Some("MineRP"), None);
        configured.activity.buttons.as_mut().unwrap().push(Button {
            label: "Site".into(),
            url: "https://example.com/".into(),
        });
        let before = configured.payload(0);
        assert_eq!(
            configured
                .with_session_button(Some("mine-rp"), &site)
                .payload(0),
            before
        );

        let mut duplicate = DiscordPresence::launched(Some("MineRP"), None);
        duplicate.activity.buttons = Some(vec![Button {
            label: "Rejoindre".into(),
            url: "https://launched.example/launch/mine-rp/?from=discord".into(),
        }]);
        assert_eq!(
            duplicate
                .with_session_button(Some("mine-rp"), &site)
                .payload(0)["buttons"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
    }

    #[test]
    fn missing_or_invalid_session_identifiers_do_not_publish_broken_links() {
        let site = reqwest::Url::parse("https://launched.example/").unwrap();
        for slug in [
            None,
            Some(""),
            Some("../private"),
            Some("private?token=secret"),
            Some("UPPER"),
            Some("two--words"),
        ] {
            let presence =
                DiscordPresence::launched(Some("MineRP"), None).with_session_button(slug, &site);
            assert!(presence.is_valid());
            assert_eq!(presence.payload(0)["buttons"].as_array().unwrap().len(), 1);
        }
    }

    #[test]
    fn agent_keeps_the_default_package_free_for_signed_minecraft_classes() {
        let jar = zip::ZipArchive::new(io::Cursor::new(AGENT_JAR)).unwrap();
        let classes: Vec<_> = jar
            .file_names()
            .filter(|name| name.ends_with(".class"))
            .collect();
        assert!(!classes.is_empty());
        assert!(classes.iter().all(|name| name.contains('/')));
    }

    #[test]
    fn launched_activity_uses_branding_and_the_selected_minecraft_head() {
        let launcher =
            DiscordPresence::launched(None, Some("c5ef3347-4593-4f39-8bb1-2eaa40dd986e"));
        assert_eq!(launcher.application_id, "1552256142317453423");
        assert!(launcher.is_valid());
        assert_eq!(
            launcher.payload(123),
            json!({
                "type": 0,
                "details": "Dans le launcher",
                "assets": {
                    "large_image": "https://launched.infuseting.fr/branding/launched-presence-v2.png",
                    "small_image": "https://mc-heads.net/avatar/c5ef334745934f398bb12eaa40dd986e/64.png",
                },
                "buttons": [{"label": "Discord", "url": "https://discord.gg/MT2urwnNx"}],
            })
        );

        let game = DiscordPresence::launched(
            Some("  MineRP\n  Saison 2  "),
            Some("7fae8afc9afa4ca580e6dbaa80d78f7d"),
        );
        let activity = game.payload(123);
        assert_eq!(activity["details"], "Sur MineRP Saison 2");
        assert_eq!(activity["timestamps"]["start"], 123);
        assert_eq!(
            activity["assets"]["small_image"],
            "https://mc-heads.net/avatar/7fae8afc9afa4ca580e6dbaa80d78f7d/64.png"
        );
    }

    #[test]
    fn offline_activity_keeps_the_logo_and_bounds_the_session_text() {
        let name = "🎮".repeat(128);
        let offline =
            DiscordPresence::launched(Some(&name), Some("00000000-0000-0000-0000-000000000000"));
        let activity = offline.payload(123);
        assert_eq!(
            activity["assets"],
            json!({"large_image": LAUNCHED_LOGO_URL})
        );
        assert_eq!(
            activity["details"].as_str().unwrap().encode_utf16().count(),
            128
        );
    }

    #[test]
    fn custom_presence_expands_player_and_session_variables_safely() {
        let raw = json!({
            "applicationId": "1552256142317453423",
            "showElapsed": true,
            "activity": {
                "type": 0,
                "status_display_type": 2,
                "name": "{session} ({minecraft})",
                "details": "Joue en tant que {player}",
                "details_url": "https://example.com/players/{player}?u={uuid}",
                "state": "Session {session}",
                "assets": {
                    "large_image": "https://mc-heads.net/avatar/{player}/128.png",
                    "large_text": "Skin de {player}",
                    "large_url": "https://namemc.com/profile/{uuid}",
                    "small_image": "{avatar}",
                    "small_text": "{player}"
                },
                "buttons": [
                    {
                        "label": "Profil de {player}",
                        "url": "https://example.com/sessions/{session}/{player}"
                    }
                ]
            }
        });
        let parsed: DiscordPresence = serde_json::from_value(raw).unwrap();
        assert!(parsed.is_valid());

        let resolved = parsed.with_variables(&PresenceContext {
            player: "Notch",
            uuid: "069a79f4-44e9-4726-a5be-fca90e38aaf5",
            session: "MineRP {player} 2",
            minecraft: "1.20.1",
        });
        assert!(resolved.is_valid());
        let activity = resolved.payload(100);
        assert_eq!(activity["name"], "MineRP {player} 2 (1.20.1)");
        assert_eq!(activity["details"], "Joue en tant que Notch");
        assert_eq!(
            activity["details_url"],
            "https://example.com/players/Notch?u=069a79f444e94726a5befca90e38aaf5"
        );
        assert_eq!(activity["state"], "Session MineRP {player} 2");
        assert_eq!(
            activity["assets"]["large_image"],
            "https://mc-heads.net/avatar/Notch/128.png"
        );
        assert_eq!(activity["assets"]["large_text"], "Skin de Notch");
        assert_eq!(
            activity["assets"]["large_url"],
            "https://namemc.com/profile/069a79f444e94726a5befca90e38aaf5"
        );
        assert_eq!(
            activity["assets"]["small_image"],
            "https://mc-heads.net/avatar/069a79f444e94726a5befca90e38aaf5/64.png"
        );
        assert_eq!(activity["assets"]["small_text"], "Notch");
        assert_eq!(activity["buttons"][0]["label"], "Profil de Notch");
        assert_eq!(
            activity["buttons"][0]["url"],
            "https://example.com/sessions/MineRP%20%7Bplayer%7D%202/Notch"
        );
    }

    #[test]
    fn custom_presence_handles_crack_fallback_and_short_or_long_values() {
        let raw = json!({
            "applicationId": "1552256142317453423",
            "showElapsed": true,
            "activity": {
                "type": 0,
                "status_display_type": 2,
                "details": "{player}",
                "details_url": "https://example.com/u/{player}",
                "state": "Sur {session}",
                "assets": {
                    "small_image": "{avatar}",
                    "small_text": "Joueur {player}"
                },
                "buttons": [
                    {
                        "label": "Voir le profil complet de {session}",
                        "url": "https://example.com/s/{session}"
                    }
                ]
            }
        });
        let parsed: DiscordPresence = serde_json::from_value(raw).unwrap();
        let long_session = "A".repeat(140);
        let resolved = parsed.with_variables(&PresenceContext {
            player: "X",
            uuid: "00000000-0000-0000-0000-000000000000",
            session: &long_session,
            minecraft: "1.21.4",
        });
        assert!(resolved.is_valid());
        let activity = resolved.payload(100);
        assert!(activity.get("details").is_none());
        assert!(activity.get("details_url").is_none());
        assert!(activity.get("status_display_type").is_none());
        assert_eq!(
            activity["state"].as_str().unwrap().encode_utf16().count(),
            128
        );
        assert_eq!(
            activity["assets"]["small_image"],
            "https://mc-heads.net/avatar/X/64.png"
        );
        assert_eq!(activity["assets"]["small_text"], "Joueur X");
        assert_eq!(
            activity["buttons"][0]["label"]
                .as_str()
                .unwrap()
                .encode_utf16()
                .count(),
            32
        );
    }

    #[test]
    fn authority_braces_are_rejected_in_presence_urls() {
        assert!(!valid_url("https://{player}.example.com/skin.png"));
        assert!(!valid_url("https://{player}@example.com/skin.png"));
        assert!(valid_url("https://mc-heads.net/avatar/{player}/64.png"));
    }
}
