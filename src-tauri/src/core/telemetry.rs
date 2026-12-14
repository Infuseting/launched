use crate::auth::discord::site_url;
use crate::core::settings::SettingsManager;
use serde::Serialize;
use std::time::Duration;
use sysinfo::System;

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum TelemetryEvent {
    #[serde(rename_all = "camelCase")]
    LauncherOpen {
        os: &'static str,
        arch: &'static str,
        version: &'static str,
        auth_mode: String,
        ram_bucket: &'static str,
    },
    #[serde(rename_all = "camelCase")]
    SessionLaunch {
        session_slug: String,
        mc_version: String,
        loader: String,
        auth_type: &'static str,
        launch_source: &'static str,
        discord_rpc_active: bool,
    },
    #[serde(rename_all = "camelCase")]
    SyncResult {
        success: bool,
        duration_bucket: &'static str,
        bytes_bucket: &'static str,
    },
    #[serde(rename_all = "camelCase")]
    GameExit {
        status: &'static str,
        play_duration_bucket: &'static str,
    },
    #[serde(rename_all = "camelCase")]
    LauncherError { category: &'static str },
}

pub fn normalize_os(os: &str) -> &'static str {
    match os {
        "windows" => "windows",
        "macos" => "macos",
        "linux" => "linux",
        _ => "other",
    }
}

pub fn normalize_arch(arch: &str) -> &'static str {
    match arch {
        "x86_64" => "x86_64",
        "aarch64" => "aarch64",
        "x86" => "x86",
        _ => "other",
    }
}

pub fn ram_bucket(total_mb: u64) -> &'static str {
    if total_mb <= 4096 {
        "<=4g"
    } else if total_mb <= 8192 {
        "8g"
    } else if total_mb <= 16384 {
        "16g"
    } else {
        "32g+"
    }
}

pub fn sync_duration_bucket(ms: u128) -> &'static str {
    if ms < 5_000 {
        "<5s"
    } else if ms < 30_000 {
        "5-30s"
    } else if ms < 120_000 {
        "30s-2m"
    } else {
        "2m+"
    }
}

pub fn bytes_bucket(bytes: u64) -> &'static str {
    if bytes == 0 {
        "0"
    } else if bytes < 10 * 1024 * 1024 {
        "<10mb"
    } else if bytes < 100 * 1024 * 1024 {
        "10-100mb"
    } else if bytes < 1024 * 1024 * 1024 {
        "100mb-1gb"
    } else {
        "1gb+"
    }
}

pub fn play_duration_bucket(secs: u64) -> &'static str {
    if secs < 300 {
        "<5m"
    } else if secs < 1800 {
        "5-30m"
    } else if secs < 7200 {
        "30m-2h"
    } else {
        "2h+"
    }
}

pub fn categorize_error(msg: &str) -> &'static str {
    let lower = msg.to_lowercase();
    if lower.contains("discord") {
        "auth_discord"
    } else if lower.contains("microsoft") || lower.contains("xbox") || lower.contains("xsts") {
        "auth_microsoft"
    } else if lower.contains("java") {
        "install_java"
    } else if lower.contains("forge") || lower.contains("fabric") || lower.contains("loader") {
        "install_loader"
    } else if lower.contains("disk") || lower.contains("espace") || lower.contains("permission") {
        "sync_disk"
    } else if lower.contains("http")
        || lower.contains("network")
        || lower.contains("réseau")
        || lower.contains("timeout")
        || lower.contains("connect")
    {
        "sync_network"
    } else if lower.contains("spawn") || lower.contains("process") {
        "launch_spawn"
    } else if lower.contains("update") || lower.contains("mise à jour") {
        "update"
    } else {
        "other"
    }
}

fn system_ram_mb() -> u64 {
    let mut sys = System::new();
    sys.refresh_memory();
    sys.total_memory() / 1024 / 1024
}

pub fn track(app_handle: &tauri::AppHandle, event: TelemetryEvent) {
    let settings = SettingsManager::load(app_handle);
    if !settings.telemetry_enabled {
        return;
    }
    let Ok(base) = site_url() else {
        return;
    };
    let Ok(endpoint) = base.join("/api/telemetry") else {
        return;
    };

    tauri::async_runtime::spawn(async move {
        let Ok(client) = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(3))
            .timeout(Duration::from_secs(5))
            .build()
        else {
            return;
        };
        let _ = client.post(endpoint).json(&event).send().await;
    });
}

#[tauri::command]
pub async fn report_launcher_open(
    auth_mode: String,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let mode = if auth_mode == "discord" {
        "discord".to_string()
    } else {
        "guest".to_string()
    };
    let ram = ram_bucket(system_ram_mb());
    track(
        &app_handle,
        TelemetryEvent::LauncherOpen {
            os: normalize_os(std::env::consts::OS),
            arch: normalize_arch(std::env::consts::ARCH),
            version: env!("CARGO_PKG_VERSION"),
            auth_mode: mode,
            ram_bucket: ram,
        },
    );
    Ok(())
}

#[tauri::command]
pub async fn report_telemetry_error(
    category: String,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let normalized = match category.as_str() {
        "auth_discord" | "auth_microsoft" | "sync_network" | "sync_disk" | "install_java"
        | "install_loader" | "launch_spawn" | "update" => category.as_str(),
        _ => "other",
    };
    let static_cat: &'static str = match normalized {
        "auth_discord" => "auth_discord",
        "auth_microsoft" => "auth_microsoft",
        "sync_network" => "sync_network",
        "sync_disk" => "sync_disk",
        "install_java" => "install_java",
        "install_loader" => "install_loader",
        "launch_spawn" => "launch_spawn",
        "update" => "update",
        _ => "other",
    };
    track(
        &app_handle,
        TelemetryEvent::LauncherError {
            category: static_cat,
        },
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bucket_boundaries() {
        assert_eq!(ram_bucket(4096), "<=4g");
        assert_eq!(ram_bucket(8192), "8g");
        assert_eq!(ram_bucket(16384), "16g");
        assert_eq!(ram_bucket(32768), "32g+");

        assert_eq!(sync_duration_bucket(4999), "<5s");
        assert_eq!(sync_duration_bucket(5000), "5-30s");
        assert_eq!(sync_duration_bucket(30000), "30s-2m");
        assert_eq!(sync_duration_bucket(120000), "2m+");

        assert_eq!(bytes_bucket(0), "0");
        assert_eq!(bytes_bucket(1024), "<10mb");
        assert_eq!(bytes_bucket(20 * 1024 * 1024), "10-100mb");

        assert_eq!(play_duration_bucket(60), "<5m");
        assert_eq!(play_duration_bucket(600), "5-30m");
        assert_eq!(play_duration_bucket(3600), "30m-2h");
        assert_eq!(play_duration_bucket(8000), "2h+");
    }
}
