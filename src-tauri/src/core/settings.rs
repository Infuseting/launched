use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use sysinfo::System;
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SessionSettings {
    pub min_ram: u32,
    pub max_ram: u32,
    pub jvm_args: String,
    pub wrapper_command: String,
    pub show_logs: bool,
    #[serde(default)]
    pub enabled_optional_files: Option<Vec<String>>,
    #[serde(default)]
    pub optional_files_configured: Option<bool>,
}

fn default_telemetry_enabled() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    // Global Settings
    pub game_resolution: String,
    pub active_account_uuid: Option<String>,
    pub last_crack_pseudo: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub discord_login_skipped: Option<bool>,
    #[serde(default = "default_telemetry_enabled")]
    pub telemetry_enabled: bool,

    // Session-specific Overrides
    pub sessions: HashMap<String, SessionSettings>,

    // Fallback/Default Settings
    pub default_settings: SessionSettings,
}

fn get_system_ram_mb() -> u32 {
    // Memory detection must not scan every running process during startup.
    let mut sys = System::new();
    sys.refresh_memory();
    (sys.total_memory() / 1024 / 1024) as u32
}

impl Default for SessionSettings {
    fn default() -> Self {
        let total_ram = get_system_ram_mb();
        let max_ram = if total_ram >= 4096 {
            4096
        } else {
            total_ram.saturating_sub(1024).max(1024)
        };
        Self {
            min_ram: 1024,
            max_ram,
            jvm_args: "".to_string(),
            wrapper_command: "".to_string(),
            show_logs: false,
            enabled_optional_files: None,
            optional_files_configured: None,
        }
    }
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            game_resolution: "400x300".to_string(),
            active_account_uuid: None,
            last_crack_pseudo: None,
            discord_login_skipped: None,
            telemetry_enabled: true,
            sessions: HashMap::new(),
            default_settings: SessionSettings::default(),
        }
    }
}

pub struct SettingsManager;

impl SettingsManager {
    fn get_path(app_handle: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
        app_handle
            .path()
            .app_data_dir()
            .map(|d| d.join("settings.json"))
            .map_err(|e| format!("Failed to resolve settings directory: {}", e))
    }

    pub fn load(app_handle: &tauri::AppHandle) -> AppSettings {
        let path = match Self::get_path(app_handle) {
            Ok(p) => p,
            Err(e) => {
                log::warn!("Could not resolve settings path: {}", e);
                return AppSettings::default();
            }
        };
        let content = match std::fs::read_to_string(&path) {
            Ok(c) => c,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return AppSettings::default(),
            Err(e) => {
                log::warn!("Failed to read settings file {:?}: {}", path, e);
                return AppSettings::default();
            }
        };
        {
            // Check if it's already the new format by looking for "sessions" key
            let is_new_format = content.contains("\"sessions\"");

            if is_new_format {
                match serde_json::from_str::<AppSettings>(&content) {
                    Ok(settings) => return settings,
                    Err(e) => {
                        log::error!(
                            "Failed to parse new settings format: {}. Attempting fallback.",
                            e
                        );
                    }
                }
            }

            // Fallback: Try to migrate from old flat structure if "sessions" is missing or parsing failed
            #[derive(Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct OldSettings {
                min_ram: u32,
                max_ram: u32,
                game_resolution: String,
                active_account_uuid: Option<String>,
                last_crack_pseudo: Option<String>,
                jvm_args: String,
                wrapper_command: String,
                show_logs: bool,
            }

            if let Ok(old) = serde_json::from_str::<OldSettings>(&content) {
                log::info!("Migrating old flat settings to session-specific structure");
                return AppSettings {
                    game_resolution: old.game_resolution,
                    active_account_uuid: old.active_account_uuid,
                    last_crack_pseudo: old.last_crack_pseudo,
                    discord_login_skipped: None,
                    telemetry_enabled: true,
                    sessions: HashMap::new(),
                    default_settings: SessionSettings {
                        min_ram: old.min_ram,
                        max_ram: old.max_ram,
                        jvm_args: old.jvm_args,
                        wrapper_command: old.wrapper_command,
                        show_logs: old.show_logs,
                        enabled_optional_files: None,
                        optional_files_configured: None,
                    },
                };
            }
        }

        log::warn!("Failed to parse settings file {:?}; using defaults", path);
        AppSettings::default()
    }

    pub fn save(app_handle: &tauri::AppHandle, settings: &AppSettings) -> Result<(), String> {
        let path = Self::get_path(app_handle)?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
        std::fs::write(&path, json).map_err(|e| e.to_string())?;
        crate::core::discord_presence::notify_account_change(app_handle);
        Ok(())
    }
}
