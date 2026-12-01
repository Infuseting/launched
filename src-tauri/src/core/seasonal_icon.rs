use chrono::{Datelike, Local};
use tauri::{image::Image, AppHandle, Manager};

#[path = "../../seasonal_calendar.rs"]
mod calendar;
use calendar::Season;

fn pixels(season: Season) -> &'static [u8] {
    match season {
        Season::Normal => include_bytes!("../../icons/normal.rgba"),
        Season::Winter => include_bytes!("../../icons/winter.rgba"),
        Season::Halloween => include_bytes!("../../icons/halloween.rgba"),
        Season::Easter => include_bytes!("../../icons/easter.rgba"),
        Season::Birthday => include_bytes!("../../icons/birthday.rgba"),
        Season::Valentine => include_bytes!("../../icons/valentine.rgba"),
    }
}

/// Refreshes window/taskbar icons across seasonal dates, without a new release.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut previous = None;
        loop {
            let date = Local::now();
            let season = Season::from_date(date.month(), date.day());
            if previous != Some(season) {
                log::debug!("Applying {} seasonal icon", season.name());
                for window in app.webview_windows().values() {
                    // The runtime calendar is independent of the embedded build icon.
                    if let Err(error) =
                        window.set_icon(Image::new_owned(pixels(season).to_vec(), 128, 128))
                    {
                        log::warn!("Could not update seasonal window icon: {error}");
                    }
                }
                #[cfg(windows)]
                {
                    let handle = app.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        if let Err(error) = update_shortcuts(&handle, season) {
                            log::warn!("Could not update seasonal shortcut icons: {error}");
                        }
                    });
                }
                previous = Some(season);
            }
            tokio::time::sleep(std::time::Duration::from_secs(60)).await;
        }
    });
}

#[cfg(windows)]
fn update_shortcuts(app: &AppHandle, season: Season) -> Result<(), Box<dyn std::error::Error>> {
    use std::{fs, os::windows::process::CommandExt, process::Command};

    let directory = app.path().app_local_data_dir()?.join("branding");
    fs::create_dir_all(&directory)?;
    let icon = directory.join(format!("{}.ico", season.name()));
    let bytes: &[u8] = match season {
        Season::Normal => include_bytes!("../../icons/icon.ico"),
        Season::Winter => include_bytes!("../../icons/winter.ico"),
        Season::Halloween => include_bytes!("../../icons/halloween.ico"),
        Season::Easter => include_bytes!("../../icons/easter.ico"),
        Season::Birthday => include_bytes!("../../icons/birthday.ico"),
        Season::Valentine => include_bytes!("../../icons/valentine.ico"),
    };
    if fs::read(&icon).ok().as_deref() != Some(bytes) {
        fs::write(&icon, bytes)?;
    }
    // Arguments are passed via environment variables, never interpolated into shell code.
    // Update only existing shortcuts targeting this exact executable, never unrelated links.
    let status = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            include_str!("seasonal_shortcuts.ps1"),
        ])
        .env("LAUNCHED_ICON_PATH", &icon)
        .env("LAUNCHED_EXE_PATH", std::env::current_exe()?)
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .status()?;
    if !status.success() {
        return Err(format!("shortcut icon update exited with {status}").into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_runtime_icons_have_the_expected_dimensions() {
        for season in [
            Season::Normal,
            Season::Winter,
            Season::Halloween,
            Season::Easter,
            Season::Birthday,
            Season::Valentine,
        ] {
            assert_eq!(
                pixels(season).len(),
                128 * 128 * 4,
                "{} RGBA dimensions",
                season.name()
            );
        }
    }
}
