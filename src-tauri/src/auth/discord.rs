use crate::auth::loopback::{self, OAuthFlowCoordinator};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{Client, StatusCode, Url};
use serde::{Deserialize, Serialize};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        OnceLock,
    },
    time::Duration,
};
use tauri::{Emitter, Manager};

#[derive(Default)]
pub struct DiscordState {
    flow: OAuthFlowCoordinator,
    guest: AtomicBool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordAuthUrlPayload {
    pub url: String,
}

fn guest_mode(app: &tauri::AppHandle) -> bool {
    app.state::<DiscordState>().guest.load(Ordering::SeqCst)
}

#[tauri::command]
pub fn continue_without_discord(state: tauri::State<'_, DiscordState>) -> Result<(), String> {
    if state.flow.is_active() {
        return Err("Annulez la connexion Discord avant de continuer.".into());
    }
    state.guest.store(true, Ordering::SeqCst);
    Ok(())
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordUser {
    pub discord_id: String,
    pub username: String,
    pub avatar: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct Credentials {
    token: String,
    user: DiscordUser,
}

pub fn site_url() -> Result<Url, String> {
    let configured = std::env::var("LAUNCHED_SITE_URL")
        .or_else(|_| std::env::var("LAUNCHED_SERVERS_URL"))
        .unwrap_or_else(|_| "https://launched.infuseting.fr".into());
    parse_site_url(&configured)
}

fn parse_site_url(configured: &str) -> Result<Url, String> {
    let mut url = Url::parse(configured).map_err(|_| "URL du site invalide")?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err("URL du site invalide.".into());
    }
    if url.scheme() != "https"
        && !(url.scheme() == "http" && matches!(url.host_str(), Some("localhost" | "127.0.0.1")))
    {
        return Err("Le site doit utiliser HTTPS.".into());
    }
    url.set_path("/");
    url.set_query(None);
    url.set_fragment(None);
    Ok(url)
}

fn client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    if let Some(cached) = CLIENT.get() {
        return Ok(cached);
    }
    let built = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let _ = CLIENT.set(built);
    Ok(CLIENT.get().expect("OnceLock initialized"))
}

fn path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("discord-auth.json"))
}

fn load(app: &tauri::AppHandle) -> Result<Option<Credentials>, String> {
    super::secure_storage::load(&path(app)?, |value| {
        serde_json::from_str(value).map_err(|_| {
            "Connexion Discord enregistrée illisible. Déconnectez ce compte pour réessayer.".into()
        })
    })
}

pub(crate) fn migrate_storage(app: &tauri::AppHandle) -> Result<(), String> {
    load(app).map(|_| ())
}

fn clear(app: &tauri::AppHandle) -> Result<(), String> {
    super::secure_storage::clear(&path(app)?)
}

async fn checked(
    app: &tauri::AppHandle,
    response: reqwest::Response,
    token: Option<&str>,
) -> Result<reqwest::Response, String> {
    if response.status() == StatusCode::UNAUTHORIZED {
        // An old in-flight request must not disconnect a newly signed-in account.
        if let Some(token) = token {
            if !guest_mode(app) && load(app)?.is_some_and(|credentials| credentials.token == token)
            {
                clear(app)?;
                let _ = app.emit("discord-auth-required", ());
            }
        }
        return Err(if token.is_some() {
            "Connexion Discord expirée. Reconnectez-vous."
        } else {
            "Le site n’a pas autorisé l’accès aux sessions publiques. Réessayez dans un instant."
        }
        .into());
    }
    if !response.status().is_success() {
        return Err(format!(
            "Le site a refusé la requête (HTTP {}).",
            response.status().as_u16()
        ));
    }
    Ok(response)
}

// Credentials are only attached to the configured site, never to Minecraft/CDN URLs.
pub async fn site_get(app: &tauri::AppHandle, url: &str) -> Result<reqwest::Response, String> {
    let target = trusted_target(url, &site_url()?)?;
    let credentials = if guest_mode(app) {
        None
    } else {
        Some(load(app)?.ok_or("Connexion Discord requise.")?)
    };
    let mut request = client()?.get(target);
    if let Some(credentials) = &credentials {
        request = request.bearer_auth(&credentials.token);
    }
    let response = request.send().await.map_err(|e| e.to_string())?;
    checked(
        app,
        response,
        credentials
            .as_ref()
            .map(|credentials| credentials.token.as_str()),
    )
    .await
}

pub fn current_auth_token(app: &tauri::AppHandle) -> Result<Option<String>, String> {
    if guest_mode(app) {
        Ok(None)
    } else {
        Ok(load(app)?.map(|c| c.token))
    }
}

fn trusted_target(url: &str, site: &Url) -> Result<Url, String> {
    let target = Url::parse(url).map_err(|e| e.to_string())?;
    if target.origin() != site.origin()
        || !target.username().is_empty()
        || target.password().is_some()
    {
        return Err("Origine de session non autorisée.".into());
    }
    Ok(target)
}

#[tauri::command]
pub async fn get_discord_auth(app_handle: tauri::AppHandle) -> Result<Option<DiscordUser>, String> {
    if guest_mode(&app_handle) || load(&app_handle)?.is_none() {
        return Ok(None);
    }
    let url = site_url()?
        .join("api/auth/launcher/me")
        .map_err(|e| e.to_string())?;
    match site_get(&app_handle, url.as_str()).await {
        Ok(response) => response.json().await.map(Some).map_err(|e| e.to_string()),
        Err(_) if load(&app_handle)?.is_none() => Ok(None),
        Err(e) => Err(e),
    }
}

#[tauri::command]
pub async fn login_discord(
    app_handle: tauri::AppHandle,
    state: tauri::State<'_, DiscordState>,
) -> Result<DiscordUser, String> {
    log::info!("login_discord started");
    let result = state
        .flow
        .run(
            &app_handle,
            "Une connexion Discord est déjà en cours.",
            || login(&app_handle),
        )
        .await;
    match &result {
        Ok(user) => log::info!(
            "login_discord succeeded for user '{}' ({})",
            user.username,
            user.discord_id
        ),
        Err(e) => log::warn!("login_discord ended with error: {}", e),
    }
    result
}

#[tauri::command]
pub fn cancel_discord_login(state: tauri::State<'_, DiscordState>) {
    log::info!("cancel_discord_login requested");
    state.flow.cancel_active();
}

async fn login(app: &tauri::AppHandle) -> Result<DiscordUser, String> {
    let site = site_url()?;
    ensure_login_ready(&site).await?;
    let flow = loopback::run_pkce_loopback(
        "Discord",
        "/callback",
        "La connexion a expiré. Réessayez.",
        |redirect_uri, challenge, expected_state| {
            let mut url = site
                .join("api/auth/discord/login")
                .map_err(|e| e.to_string())?;
            url.query_pairs_mut()
                .append_pair("launcher_redirect", redirect_uri)
                .append_pair("code_challenge", challenge)
                .append_pair("launcher_state", expected_state);
            Ok(url)
        },
        |url| {
            if let Err(error) = app.emit(
                "discord-auth-url",
                DiscordAuthUrlPayload {
                    url: url.to_string(),
                },
            ) {
                log::warn!("Failed to emit discord-auth-url event: {}", error);
            }
            Ok(())
        },
        |error, _| authentication_error(error).into(),
    )
    .await?;

    let response = client()?
        .post(
            site.join("api/auth/launcher/token")
                .map_err(|e| e.to_string())?,
        )
        .json(&serde_json::json!({ "code": flow.code, "verifier": flow.verifier }))
        .send()
        .await
        .map_err(|_| {
            "Impossible de joindre le site Launched. Vérifiez votre connexion puis réessayez."
        })?;
    if !response.status().is_success() {
        return Err(if response.status() == StatusCode::UNAUTHORIZED {
            "Le code de connexion est expiré ou invalide. Recommencez la connexion Discord."
        } else {
            "Le site n’a pas pu valider votre connexion. Réessayez dans un instant."
        }
        .into());
    }
    let credentials: Credentials = response
        .json()
        .await
        .map_err(|_| "La réponse du site est invalide. Réessayez.")?;
    super::secure_storage::save(&path(app)?, &credentials)?;
    app.state::<DiscordState>()
        .guest
        .store(false, Ordering::SeqCst);
    Ok(credentials.user)
}

async fn ensure_login_ready(site: &Url) -> Result<(), String> {
    let response = client()?
        .get(
            site.join("api/auth/launcher/ready")
                .map_err(|e| e.to_string())?,
        )
        .send()
        .await
        .map_err(|_| {
            "Impossible de joindre le site Launched. Vérifiez votre connexion puis réessayez."
        })?;
    let success = response.status().is_success();
    let body = response
        .json::<serde_json::Value>()
        .await
        .map_err(|_| "Le service de connexion du site est indisponible. Réessayez plus tard.")?;
    if success && body.get("ready").and_then(|value| value.as_bool()) == Some(true) {
        return Ok(());
    }
    Err(body
        .get("error")
        .and_then(|value| value.as_str())
        .filter(|message| !message.is_empty())
        .map(|message| message.chars().take(240).collect())
        .unwrap_or_else(|| "Le service de connexion est indisponible. Réessayez plus tard.".into()))
}

fn authentication_error(code: &str) -> &'static str {
    match code {
        "access_denied" => "Vous avez annulé l’autorisation Discord.",
        "invalid_csrf_state" => "La demande de connexion a expiré ou n’est plus valide. Réessayez.",
        "missing_code" => "Discord n’a pas renvoyé de code de connexion. Réessayez.",
        "auth_failed" => "Discord n’a pas pu valider la connexion. Réessayez.",
        "profile_failed" => "Impossible de récupérer votre profil Discord. Réessayez.",
        "server_configuration" => {
            "La connexion Discord est indisponible sur le site. Réessayez plus tard."
        }
        "server_error" => "Le site n’a pas pu terminer la connexion. Réessayez dans un instant.",
        _ => "La connexion Discord a échoué. Réessayez.",
    }
}

#[tauri::command]
pub async fn logout_discord(app_handle: tauri::AppHandle) -> Result<(), String> {
    if let Some(credentials) = load(&app_handle)? {
        let response = client()?
            .post(
                site_url()?
                    .join("api/auth/launcher/logout")
                    .map_err(|e| e.to_string())?,
            )
            .bearer_auth(credentials.token)
            .send()
            .await
            .map_err(|_| {
                "Déconnexion impossible : vérifiez votre connexion au site puis réessayez."
            })?;
        if !response.status().is_success() {
            return Err("Le site n’a pas confirmé la déconnexion. Réessayez.".into());
        }
    }
    clear(&app_handle)?;
    app_handle
        .state::<DiscordState>()
        .guest
        .store(false, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub async fn fetch_session_image(
    app_handle: tauri::AppHandle,
    url: String,
) -> Result<String, String> {
    let response = site_get(&app_handle, &url).await?;
    let mime = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/png")
        .to_string();
    if !mime.starts_with("image/") {
        return Err("Visuel invalide.".into());
    }
    let bytes = response.bytes().await.map_err(|e| e.to_string())?;
    Ok(format!("data:{};base64,{}", mime, STANDARD.encode(bytes)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn discord_credentials_survive_protected_storage_and_migration() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("discord-auth.json");
        let credentials = Credentials {
            token: "discord-session-secret".into(),
            user: DiscordUser {
                discord_id: "123".into(),
                username: "Player".into(),
                avatar: None,
            },
        };
        std::fs::write(&path, serde_json::to_vec(&credentials).unwrap()).unwrap();
        for _ in 0..2 {
            let loaded: Credentials = crate::auth::secure_storage::load(&path, |content| {
                serde_json::from_str(content).map_err(|_| "Invalid credentials".into())
            })
            .unwrap()
            .unwrap();
            assert_eq!(loaded.token, credentials.token);
            assert_eq!(loaded.user.discord_id, credentials.user.discord_id);
            assert_eq!(loaded.user.username, credentials.user.username);
            let bytes = std::fs::read(&path).unwrap();
            assert!(!bytes
                .windows(credentials.token.len())
                .any(|part| part == credentials.token.as_bytes()));
        }
    }

    #[test]
    fn authentication_error_maps_known_and_unknown_codes_safely() {
        assert_eq!(
            authentication_error("access_denied"),
            "Vous avez annulé l’autorisation Discord."
        );
        assert_eq!(
            authentication_error("server_error"),
            "Le site n’a pas pu terminer la connexion. Réessayez dans un instant."
        );
        assert_eq!(
            authentication_error("<script>secret</script>"),
            "La connexion Discord a échoué. Réessayez."
        );
    }

    #[test]
    fn credentials_only_go_to_the_exact_site_origin() {
        let site = parse_site_url("https://launched.example/sessions").unwrap();
        assert!(trusted_target(
            "https://launched.example:443/api/sessions/private/sync",
            &site
        )
        .is_ok());
        for url in [
            "https://cdn.example/mod.jar",
            "https://launched.example.evil.test/sessions",
            "http://launched.example/sessions",
            "https://launched.example:8443/sessions",
            "https://user@launched.example/sessions",
        ] {
            assert!(trusted_target(url, &site).is_err(), "{}", url);
        }
    }

    #[test]
    fn site_requires_https_except_local_development() {
        assert_eq!(
            parse_site_url("https://launched.example/sessions?secret=unused")
                .unwrap()
                .as_str(),
            "https://launched.example/"
        );
        assert!(parse_site_url("http://127.0.0.1:3000").is_ok());
        assert!(parse_site_url("http://localhost:3000").is_ok());
        assert!(parse_site_url("http://remote.example").is_err());
        assert!(parse_site_url("https://user:password@launched.example").is_err());
    }
}
