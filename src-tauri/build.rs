use chrono::Datelike;
use std::{env, path::PathBuf, process::Command};
mod seasonal_calendar;

fn java_tool(name: &str) -> Command {
    let executable = format!("{name}{}", env::consts::EXE_SUFFIX);
    let path = env::var_os("JAVA_HOME")
        .map(PathBuf::from)
        .map(|home| home.join("bin").join(&executable))
        .filter(|path| path.is_file())
        .unwrap_or_else(|| PathBuf::from(executable));
    Command::new(path)
}

fn build_discord_agent() {
    const AGENT_CLASS: &str = "fr/infuseting/launched/discord/DiscordPresenceAgent";
    let source = format!("java/{AGENT_CLASS}.java");
    println!("cargo:rerun-if-changed={source}");
    println!("cargo:rerun-if-changed=java/discord-presence.mf");
    println!("cargo:rerun-if-env-changed=JAVA_HOME");

    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let status = java_tool("javac")
        .args(["--release", "8", "-d"])
        .arg(&output)
        .arg(source)
        .status()
        .expect("A JDK (Java 9 or newer) is required to build Launched's Discord agent");
    assert!(status.success(), "Could not compile the Discord agent");

    let status = java_tool("jar")
        .arg("cfm")
        .arg(output.join("discord-presence.jar"))
        .arg("java/discord-presence.mf")
        .arg("-C")
        .arg(&output)
        .arg(format!("{AGENT_CLASS}.class"))
        .status()
        .expect("The JDK jar tool is required to package the Discord agent");
    assert!(status.success(), "Could not package the Discord agent");
}

fn main() {
    build_discord_agent();
    println!("cargo:rerun-if-env-changed=LAUNCHED_BUILD_SEASON");
    println!("cargo:rerun-if-changed=seasonal_calendar.rs");
    for theme in [
        "icon",
        "winter",
        "halloween",
        "easter",
        "birthday",
        "valentine",
    ] {
        println!("cargo:rerun-if-changed=icons/{theme}.ico");
    }
    let season = env::var("LAUNCHED_BUILD_SEASON")
        .inspect(|value| {
            assert!(
                ["normal", "winter", "halloween", "easter", "birthday", "valentine"].contains(&value.as_str()),
                "LAUNCHED_BUILD_SEASON must be normal, winter, halloween, easter, birthday or valentine"
            );
        })
        .unwrap_or_else(|_| {
            let date = chrono::Local::now();
            seasonal_calendar::Season::from_date(date.month(), date.day()).name().to_owned()
        });
    let icon = if season == "normal" {
        "icons/icon.ico".to_owned()
    } else {
        format!("icons/{season}.ico")
    };
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .windows_attributes(tauri_build::WindowsAttributes::new().window_icon_path(&icon)),
    )
    .expect("Could not build Tauri resources");
    // Tauri embeds Common Controls v6 in the app binary, but Rust test harnesses
    // also import TaskDialogIndirect and need their own activation manifest.
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows")
        && env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc")
    {
        println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
        println!("cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'");
        // The app already has Tauri's resource manifest; generating another one
        // would create a duplicate resource. Test harnesses still need embedding.
        println!("cargo:rustc-link-arg-bin=app=/MANIFEST:NO");
    }
}
