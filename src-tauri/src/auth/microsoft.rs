use crate::auth::loopback::{self, OAuthFlowCoordinator};
use crate::auth::{AuthResponse, AuthStrategy};
use async_trait::async_trait;
use models::*;
use reqwest::{Client, Url};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use std::borrow::Cow;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{Emitter, Manager};
use tokio::time::sleep;

pub mod models;

const DEFAULT_CLIENT_ID: &str = "9a9fff69-042f-420f-a14e-9cb3b9035f99";
const MS_AUTH_SCOPE: &str = "XboxLive.signin offline_access";
const MS_AUTHORIZE_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize";
const MS_TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const MS_DEVICECODE_URL: &str =
    "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const APP_USER_AGENT: &str = "Launched/0.1";

#[derive(Default)]
pub struct MicrosoftAuthState {
    flow: OAuthFlowCoordinator,
}

impl MicrosoftAuthState {
    pub fn cancel_active(&self) -> bool {
        self.flow.cancel_active()
    }
}

fn http_client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    if let Some(cached) = CLIENT.get() {
        return Ok(cached);
    }
    let built = Client::builder()
        .user_agent(APP_USER_AGENT)
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;
    let _ = CLIENT.set(built);
    Ok(CLIENT.get().expect("OnceLock initialized"))
}

fn client_id() -> Cow<'static, str> {
    match std::env::var("LAUNCHED_MICROSOFT_CLIENT_ID") {
        Ok(value) => {
            let trimmed = value.trim();
            if trimmed.is_empty() {
                Cow::Borrowed(DEFAULT_CLIENT_ID)
            } else {
                Cow::Owned(trimmed.to_string())
            }
        }
        Err(_) => Cow::Borrowed(DEFAULT_CLIENT_ID),
    }
}

/**
 * Microsoft authentication strategy.
 */
pub struct MicrosoftAuth;

#[async_trait]
impl AuthStrategy for MicrosoftAuth {
    /**
     * Authenticates using Microsoft account via default PKCE flow.
     */
    async fn authenticate(&self, window: &tauri::Window) -> Result<AuthResponse, String> {
        let app_handle = window.app_handle().clone();
        let state = app_handle.state::<MicrosoftAuthState>();
        self.authenticate_with_mode(&app_handle, window, &state, MicrosoftAuthMode::Pkce)
            .await
    }
}

#[derive(Debug, Deserialize)]
struct MinecraftProfile {
    id: String,
    name: String,
}

impl MicrosoftAuth {
    pub async fn authenticate_with_mode(
        &self,
        app_handle: &tauri::AppHandle,
        window: &tauri::Window,
        state: &MicrosoftAuthState,
        mode: MicrosoftAuthMode,
    ) -> Result<AuthResponse, String> {
        let client = http_client()?;
        state
            .flow
            .run(
                app_handle,
                "Une connexion Microsoft est déjà en cours.",
                || async move {
                    match mode {
                        MicrosoftAuthMode::Pkce => self.authenticate_pkce(window, client).await,
                        MicrosoftAuthMode::DeviceCode => {
                            self.authenticate_device_code(window, client).await
                        }
                    }
                },
            )
            .await
    }

    async fn authenticate_pkce(
        &self,
        window: &tauri::Window,
        client: &Client,
    ) -> Result<AuthResponse, String> {
        log::info!("Starting Microsoft Authorization Code + PKCE flow...");
        let active_client_id = client_id();

        let flow = loopback::run_pkce_loopback(
            "Microsoft",
            "/",
            "La connexion Microsoft a expiré. Veuillez réessayer.",
            |redirect_uri, challenge, expected_state| {
                Self::build_pkce_authorize_url(
                    &active_client_id,
                    redirect_uri,
                    challenge,
                    expected_state,
                )
            },
            |url| {
                window
                    .emit(
                        "ms-auth-pkce",
                        MicrosoftPkcePayload {
                            url: url.to_string(),
                        },
                    )
                    .map_err(|e: tauri::Error| format!("Failed to emit PKCE auth event: {}", e))
            },
            Self::format_oauth_callback_error,
        )
        .await?;

        log::info!("Microsoft authorization code received, exchanging for token...");
        let ms_token_resp = self
            .post_token_form(
                client,
                &[
                    ("client_id", active_client_id.as_ref()),
                    ("grant_type", "authorization_code"),
                    ("code", flow.code.as_str()),
                    ("redirect_uri", flow.redirect_uri.as_str()),
                    ("code_verifier", flow.verifier.as_str()),
                    ("scope", MS_AUTH_SCOPE),
                ],
                "Microsoft authorization code token endpoint",
            )
            .await?;

        self.complete_xbox_minecraft_chain(client, ms_token_resp)
            .await
    }

    async fn authenticate_device_code(
        &self,
        window: &tauri::Window,
        client: &Client,
    ) -> Result<AuthResponse, String> {
        log::info!("Starting Microsoft Device Code flow...");

        let device_code_resp = self.get_device_code(client).await?;

        let code_for_clipboard = device_code_resp.user_code.clone();
        let _ = tokio::task::spawn_blocking(move || {
            if let Ok(mut clipboard) = arboard::Clipboard::new() {
                if clipboard.set_text(code_for_clipboard).is_ok() {
                    log::info!("Microsoft device code copied to clipboard");
                }
            }
        })
        .await;

        window
            .emit("ms-device-code", &device_code_resp)
            .map_err(|e: tauri::Error| format!("Failed to emit device code event: {}", e))?;

        log::info!("Microsoft device code received. Waiting for user...");

        loopback::open_browser_best_effort(&device_code_resp.verification_uri, "Microsoft (code)")
            .await;

        let ms_token_resp = self.poll_for_token(client, &device_code_resp).await?;
        log::info!("Microsoft token received.");

        self.complete_xbox_minecraft_chain(client, ms_token_resp)
            .await
    }

    async fn complete_xbox_minecraft_chain(
        &self,
        client: &Client,
        ms_token_resp: MicrosoftTokenResponse,
    ) -> Result<AuthResponse, String> {
        let xbl_resp = self
            .get_xbl_token(client, &ms_token_resp.access_token)
            .await?;
        log::info!("Xbox Live token received.");

        let xsts_resp = self.get_xsts_token(client, &xbl_resp.Token).await?;
        log::info!("XSTS token received.");

        let uhs = xsts_resp
            .DisplayClaims
            .xui
            .first()
            .ok_or_else(|| "Missing UHS in XSTS response".to_string())?
            .uhs
            .clone();

        let mc_token = self.get_mc_token(client, &xsts_resp.Token, &uhs).await?;
        log::info!("Minecraft token received.");

        let profile = self.get_mc_profile(client, &mc_token).await?;
        log::info!("Minecraft profile received for user: {}", profile.name);

        Ok(AuthResponse {
            access_token: mc_token,
            uuid: profile.id,
            name: profile.name,
            refresh_token: ms_token_resp.refresh_token,
        })
    }

    fn build_pkce_authorize_url(
        active_client_id: &str,
        redirect_uri: &str,
        challenge: &str,
        expected_state: &str,
    ) -> Result<Url, String> {
        let mut url = Url::parse(MS_AUTHORIZE_URL)
            .map_err(|e| format!("Invalid Microsoft auth URL: {}", e))?;
        url.query_pairs_mut()
            .append_pair("client_id", active_client_id)
            .append_pair("response_type", "code")
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("response_mode", "query")
            .append_pair("scope", MS_AUTH_SCOPE)
            .append_pair("state", expected_state)
            .append_pair("code_challenge", challenge)
            .append_pair("code_challenge_method", "S256")
            .append_pair("prompt", "select_account");
        Ok(url)
    }

    fn format_oauth_callback_error(error: &str, description: Option<&str>) -> String {
        match error {
            "access_denied" => "Vous avez annulé la connexion Microsoft.".to_string(),
            "missing_code" => {
                "Microsoft n'a pas renvoyé de code d'autorisation. Veuillez réessayer.".to_string()
            }
            _ => match description {
                Some(desc) if !desc.trim().is_empty() => format!(
                    "Erreur lors de la connexion Microsoft ({}): {}",
                    error,
                    desc.chars().take(240).collect::<String>()
                ),
                _ => format!("Erreur lors de la connexion Microsoft ({}).", error),
            },
        }
    }

    async fn post_token_form(
        &self,
        client: &Client,
        params: &[(&str, &str)],
        endpoint_label: &str,
    ) -> Result<MicrosoftTokenResponse, String> {
        let response = client
            .post(MS_TOKEN_URL)
            .form(params)
            .send()
            .await
            .map_err(|e| format!("Failed to reach {}: {}", endpoint_label, e))?;

        Self::parse_json_response::<MicrosoftTokenResponse>(response, endpoint_label).await
    }

    async fn parse_json_response<T: DeserializeOwned>(
        response: reqwest::Response,
        endpoint_label: &str,
    ) -> Result<T, String> {
        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|e| format!("Failed to read {} response body: {}", endpoint_label, e))?;

        if !status.is_success() {
            return Err(format!(
                "{} failed (status {}): {}",
                endpoint_label, status, body
            ));
        }

        // Never include raw HTTP 200 response bodies in parse errors since they may contain tokens.
        serde_json::from_str::<T>(&body).map_err(|e| {
            format!(
                "Failed to parse {} response at line {}, column {}",
                endpoint_label,
                e.line(),
                e.column()
            )
        })
    }

    fn map_xsts_error(xerr: Option<u64>) -> Option<&'static str> {
        match xerr {
            Some(2148916233) => Some(
                "Votre compte Microsoft n'a pas de profil Xbox. Ouvrez xbox.com et terminez la creation du profil.",
            ),
            Some(2148916235) => Some(
                "Votre compte Xbox ne peut pas utiliser ce service actuellement (restriction de region ou de compte).",
            ),
            Some(2148916236) => Some(
                "Votre compte Xbox demande une verification supplementaire. Connectez-vous sur xbox.com pour la finaliser.",
            ),
            Some(2148916237) => Some(
                "Compte enfant detecte: un compte adulte doit valider les parametres famille Xbox.",
            ),
            _ => None,
        }
    }

    fn format_xsts_error(status: reqwest::StatusCode, body: &str) -> String {
        if let Ok(parsed) = serde_json::from_str::<XstsErrorResponse>(body) {
            let xerr = parsed.XErr;
            let api_message = parsed.Message.unwrap_or_else(|| "no message".to_string());

            if let Some(user_message) = Self::map_xsts_error(xerr) {
                return format!(
                    "XSTS authorize endpoint failed (status {}): {} (XErr: {:?}, API: {})",
                    status, user_message, xerr, api_message
                );
            }

            return format!(
                "XSTS authorize endpoint failed (status {}): XErr {:?}, API: {}",
                status, xerr, api_message
            );
        }

        format!(
            "XSTS authorize endpoint failed (status {}): {}",
            status, body
        )
    }

    pub async fn is_mc_token_valid(mc_token: &str) -> bool {
        let client = match http_client() {
            Ok(c) => c,
            Err(_) => return false,
        };

        let response = client
            .get("https://api.minecraftservices.com/minecraft/profile")
            .bearer_auth(mc_token)
            .send()
            .await;

        match response {
            Ok(r) => {
                let status = r.status();
                // Only treat the token as invalid if we get an explicit auth error (401/403).
                // 429 Too Many Requests or 5xx server errors or network errors mean the token might still be valid.
                status != reqwest::StatusCode::UNAUTHORIZED
                    && status != reqwest::StatusCode::FORBIDDEN
            }
            Err(e) => {
                log::warn!("Network error checking if MC token is valid: {}. Assuming it is valid to prevent accidental logout.", e);
                true
            }
        }
    }

    pub async fn refresh_auth(&self, refresh_token: &str) -> Result<AuthResponse, String> {
        let client = http_client()?;
        let active_client_id = client_id();
        let ms_token_resp = self
            .post_token_form(
                client,
                &[
                    ("client_id", active_client_id.as_ref()),
                    ("grant_type", "refresh_token"),
                    ("scope", MS_AUTH_SCOPE),
                    ("refresh_token", refresh_token),
                ],
                "Microsoft token refresh endpoint",
            )
            .await?;

        let mut auth = self
            .complete_xbox_minecraft_chain(client, ms_token_resp)
            .await?;
        if auth.refresh_token.is_none() {
            auth.refresh_token = Some(refresh_token.to_string());
        }
        Ok(auth)
    }

    async fn get_device_code(&self, client: &Client) -> Result<DeviceCodeResponse, String> {
        let active_client_id = client_id();
        let params = [
            ("client_id", active_client_id.as_ref()),
            ("scope", MS_AUTH_SCOPE),
        ];

        let response = client
            .post(MS_DEVICECODE_URL)
            .form(&params)
            .send()
            .await
            .map_err(|e| format!("Failed to request device code: {}", e))?;

        Self::parse_json_response::<DeviceCodeResponse>(response, "Microsoft Device Code API").await
    }

    async fn poll_for_token(
        &self,
        client: &Client,
        device_code: &DeviceCodeResponse,
    ) -> Result<MicrosoftTokenResponse, String> {
        let active_client_id = client_id();
        let params = [
            ("client_id", active_client_id.as_ref()),
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("device_code", device_code.device_code.as_str()),
        ];

        let mut interval_secs = (device_code.interval as u64).max(1);
        let mut total_waited = 0u64;
        let expires_in = device_code.expires_in as u64;

        log::info!(
            "Polling for Microsoft token every {}s (expires in {}s)...",
            interval_secs,
            expires_in
        );

        while total_waited < expires_in {
            sleep(Duration::from_secs(interval_secs)).await;
            total_waited += interval_secs;

            let response = client
                .post(MS_TOKEN_URL)
                .form(&params)
                .send()
                .await
                .map_err(|e| format!("Network error while polling for token: {}", e))?;

            let status = response.status();
            if status.is_success() {
                return Self::parse_json_response::<MicrosoftTokenResponse>(
                    response,
                    "Microsoft Device Code token endpoint",
                )
                .await;
            } else {
                let error_resp: serde_json::Value = response.json().await.map_err(|e| {
                    format!(
                        "Failed to parse Microsoft error response (status {}): {}",
                        status, e
                    )
                })?;

                match error_resp.get("error").and_then(|v| v.as_str()) {
                    Some("authorization_pending") => continue,
                    Some("slow_down") => {
                        interval_secs += 5;
                        continue;
                    }
                    Some(error) => {
                        return Err(format!(
                            "Microsoft Token API error: {} ({})",
                            error,
                            error_resp
                                .get("error_description")
                                .and_then(|v| v.as_str())
                                .unwrap_or("no description")
                        ));
                    }
                    None => {
                        return Err(format!(
                            "Microsoft Token API failed with status {} and no error field",
                            status
                        ));
                    }
                }
            }
        }

        Err("Microsoft authentication timed out. Please try again.".to_string())
    }

    async fn get_xbl_token(
        &self,
        client: &Client,
        ms_token: &str,
    ) -> Result<XboxLiveResponse, String> {
        let body = serde_json::json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={}", ms_token)
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        });

        let response = client
            .post("https://user.auth.xboxlive.com/user/authenticate")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Failed to get XBL token: {}", e))?;

        Self::parse_json_response::<XboxLiveResponse>(response, "Xbox Live authenticate endpoint")
            .await
    }

    async fn get_xsts_token(
        &self,
        client: &Client,
        xbl_token: &str,
    ) -> Result<XboxLiveResponse, String> {
        let body = serde_json::json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl_token]
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        });

        let response = client
            .post("https://xsts.auth.xboxlive.com/xsts/authorize")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Failed to get XSTS token: {}", e))?;

        let status = response.status();
        let response_body = response
            .text()
            .await
            .map_err(|e| format!("Failed to read XSTS response body: {}", e))?;

        if !status.is_success() {
            return Err(Self::format_xsts_error(status, &response_body));
        }

        serde_json::from_str::<XboxLiveResponse>(&response_body).map_err(|e| {
            format!(
                "Failed to parse XSTS response at line {}, column {}",
                e.line(),
                e.column()
            )
        })
    }

    async fn get_mc_token(
        &self,
        client: &Client,
        xsts_token: &str,
        uhs: &str,
    ) -> Result<String, String> {
        let body = serde_json::json!({
            "identityToken": format!("XBL3.0 x={};{}", uhs, xsts_token)
        });

        let response = client
            .post("https://api.minecraftservices.com/authentication/login_with_xbox")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Failed to get Minecraft token: {}", e))?;

        let token_response = Self::parse_json_response::<MinecraftTokenResponse>(
            response,
            "Minecraft login_with_xbox endpoint",
        )
        .await?;

        Ok(token_response.access_token)
    }

    async fn get_mc_profile(
        &self,
        client: &Client,
        mc_token: &str,
    ) -> Result<MinecraftProfile, String> {
        let response = client
            .get("https://api.minecraftservices.com/minecraft/profile")
            .bearer_auth(mc_token)
            .send()
            .await
            .map_err(|e| format!("Failed to get Minecraft profile: {}", e))?;

        Self::parse_json_response::<MinecraftProfile>(response, "Minecraft profile endpoint").await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static ENV_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn client_id_uses_default_and_respects_env_override() {
        let _guard = ENV_LOCK.lock().unwrap();
        let previous = std::env::var_os("LAUNCHED_MICROSOFT_CLIENT_ID");
        std::env::remove_var("LAUNCHED_MICROSOFT_CLIENT_ID");
        assert_eq!(client_id(), DEFAULT_CLIENT_ID);

        std::env::set_var("LAUNCHED_MICROSOFT_CLIENT_ID", "   ");
        assert_eq!(client_id(), DEFAULT_CLIENT_ID);

        std::env::set_var("LAUNCHED_MICROSOFT_CLIENT_ID", "custom-client-id");
        assert_eq!(client_id(), "custom-client-id");

        match previous {
            Some(val) => std::env::set_var("LAUNCHED_MICROSOFT_CLIENT_ID", val),
            None => std::env::remove_var("LAUNCHED_MICROSOFT_CLIENT_ID"),
        }
    }

    #[test]
    fn pkce_authorize_url_contains_expected_oauth_parameters() {
        let url = MicrosoftAuth::build_pkce_authorize_url(
            DEFAULT_CLIENT_ID,
            "http://127.0.0.1:43210/",
            "challenge123",
            "state456",
        )
        .unwrap();

        assert_eq!(
            url.origin().ascii_serialization(),
            "https://login.microsoftonline.com"
        );
        assert_eq!(url.path(), "/consumers/oauth2/v2.0/authorize");
        let params: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        assert_eq!(
            params.get("client_id").map(String::as_str),
            Some(DEFAULT_CLIENT_ID)
        );
        assert_eq!(
            params.get("response_type").map(String::as_str),
            Some("code")
        );
        assert_eq!(
            params.get("redirect_uri").map(String::as_str),
            Some("http://127.0.0.1:43210/")
        );
        assert_eq!(
            params.get("response_mode").map(String::as_str),
            Some("query")
        );
        assert_eq!(params.get("scope").map(String::as_str), Some(MS_AUTH_SCOPE));
        assert_eq!(params.get("state").map(String::as_str), Some("state456"));
        assert_eq!(
            params.get("code_challenge").map(String::as_str),
            Some("challenge123")
        );
        assert_eq!(
            params.get("code_challenge_method").map(String::as_str),
            Some("S256")
        );
        assert_eq!(
            params.get("prompt").map(String::as_str),
            Some("select_account")
        );
    }

    #[test]
    fn microsoft_auth_mode_deserializes_snake_case() {
        assert_eq!(
            serde_json::from_str::<MicrosoftAuthMode>(r#""pkce""#).unwrap(),
            MicrosoftAuthMode::Pkce
        );
        assert_eq!(
            serde_json::from_str::<MicrosoftAuthMode>(r#""device_code""#).unwrap(),
            MicrosoftAuthMode::DeviceCode
        );
    }

    #[test]
    fn oauth_callback_error_maps_cancellation_and_provider_descriptions() {
        assert_eq!(
            MicrosoftAuth::format_oauth_callback_error("access_denied", Some("ignored")),
            "Vous avez annulé la connexion Microsoft."
        );
        assert_eq!(
            MicrosoftAuth::format_oauth_callback_error("server_error", Some("Temporary outage")),
            "Erreur lors de la connexion Microsoft (server_error): Temporary outage"
        );
    }
}
