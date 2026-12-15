use base64::{
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
    Engine,
};
use reqwest::Url;
use sha2::{Digest, Sha256};
use std::{collections::HashMap, future::Future, time::Duration};
use tauri::Manager;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
    sync::watch,
};

pub(crate) const CANCELLED_ERROR_MESSAGE: &str = "Connexion annulée.";

#[derive(Debug, Clone)]
pub(crate) struct PkcePair {
    pub verifier: String,
    pub challenge: String,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum CallbackOutcome {
    Code(String),
    ProviderError {
        error: String,
        description: Option<String>,
    },
}

#[derive(Default)]
pub(crate) struct OAuthFlowCoordinator {
    login: tokio::sync::Mutex<()>,
    cancel_tx: std::sync::Mutex<Option<watch::Sender<bool>>>,
}

impl OAuthFlowCoordinator {
    pub(crate) fn is_active(&self) -> bool {
        self.login.try_lock().is_err()
    }

    pub(crate) fn cancel_active(&self) -> bool {
        let guard = self
            .cancel_tx
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(sender) = guard.as_ref() {
            let _ = sender.send(true);
            true
        } else {
            false
        }
    }

    pub(crate) async fn run<F, Fut, T>(
        &self,
        app: &tauri::AppHandle,
        busy_error: &str,
        build_future: F,
    ) -> Result<T, String>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<T, String>>,
    {
        let _guard = self.login.try_lock().map_err(|_| busy_error.to_string())?;

        let (tx, mut rx) = watch::channel(false);
        {
            let mut cancel_guard = self
                .cancel_tx
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            *cancel_guard = Some(tx);
        }

        let result = run_cancellable(&mut rx, build_future()).await;

        {
            let mut cancel_guard = self
                .cancel_tx
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            *cancel_guard = None;
        }

        focus_launcher(app);
        result
    }
}

pub(crate) fn random_secret() -> String {
    // UUID v4 draws from the OS CSPRNG; two UUIDs provide more than 240 random bits.
    URL_SAFE_NO_PAD.encode(
        [
            uuid::Uuid::new_v4().as_bytes().as_slice(),
            uuid::Uuid::new_v4().as_bytes().as_slice(),
        ]
        .concat(),
    )
}

pub(crate) fn generate_pkce() -> PkcePair {
    let verifier = random_secret();
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    PkcePair {
        verifier,
        challenge,
    }
}

pub(crate) fn focus_launcher(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub(crate) async fn open_browser_best_effort(url: &str, provider_label: &str) {
    let target = url.to_string();
    let label = provider_label.to_string();
    match tokio::task::spawn_blocking(move || open::that(target)).await {
        Ok(Ok(())) => {}
        Ok(Err(error)) => {
            log::warn!(
                "Impossible d'ouvrir automatiquement le navigateur pour {} : {}",
                label,
                error
            );
        }
        Err(error) => {
            log::warn!(
                "La tache d'ouverture du navigateur pour {} a echoue : {}",
                label,
                error
            );
        }
    }
}

async fn wait_cancelled(cancel_rx: &mut watch::Receiver<bool>) {
    while !*cancel_rx.borrow_and_update() {
        if cancel_rx.changed().await.is_err() {
            std::future::pending::<()>().await;
        }
    }
}

pub(crate) async fn run_cancellable<F, T>(
    cancel_rx: &mut watch::Receiver<bool>,
    future: F,
) -> Result<T, String>
where
    F: Future<Output = Result<T, String>>,
{
    if *cancel_rx.borrow() {
        return Err(CANCELLED_ERROR_MESSAGE.into());
    }
    tokio::select! {
        biased;
        _ = wait_cancelled(cancel_rx) => Err(CANCELLED_ERROR_MESSAGE.into()),
        result = future => result,
    }
}

pub(crate) struct PkceFlowResult {
    pub code: String,
    pub redirect_uri: String,
    pub verifier: String,
}

pub(crate) async fn run_pkce_loopback<B, E, M>(
    provider_label: &str,
    callback_path: &'static str,
    timeout_message: &str,
    build_url: B,
    emit_url: E,
    map_error: M,
) -> Result<PkceFlowResult, String>
where
    B: FnOnce(&str, &str, &str) -> Result<Url, String>,
    E: FnOnce(&str) -> Result<(), String>,
    M: FnOnce(&str, Option<&str>) -> String,
{
    let server = LoopbackServer::bind(callback_path).await?;
    let pkce = generate_pkce();
    let expected_state = random_secret();
    let auth_url = build_url(server.redirect_uri(), &pkce.challenge, &expected_state)?;
    let url_string = auth_url.as_str().to_string();

    emit_url(&url_string)?;
    open_browser_best_effort(&url_string, provider_label).await;

    let callback_result = tokio::time::timeout(
        Duration::from_secs(600),
        server.receive_callback(&expected_state),
    )
    .await
    .map_err(|_| timeout_message.to_string())??;

    let code = match callback_result {
        CallbackOutcome::Code(code) => code,
        CallbackOutcome::ProviderError { error, description } => {
            return Err(map_error(&error, description.as_deref()));
        }
    };

    Ok(PkceFlowResult {
        code,
        redirect_uri: server.redirect_uri().to_string(),
        verifier: pkce.verifier,
    })
}

pub(crate) struct LoopbackServer {
    listener: TcpListener,
    path: &'static str,
    redirect_uri: String,
}

impl LoopbackServer {
    pub(crate) async fn bind(path: &'static str) -> Result<Self, String> {
        let listener = TcpListener::bind("127.0.0.1:0").await.map_err(|e| {
            format!(
                "Impossible d'ouvrir le port local d'authentification : {}",
                e
            )
        })?;
        let port = listener
            .local_addr()
            .map_err(|e| format!("Impossible de lire le port local : {}", e))?
            .port();
        let redirect_uri = format!("http://127.0.0.1:{}{}", port, path);
        Ok(Self {
            listener,
            path,
            redirect_uri,
        })
    }

    pub(crate) fn redirect_uri(&self) -> &str {
        &self.redirect_uri
    }

    pub(crate) async fn receive_callback(
        &self,
        expected_state: &str,
    ) -> Result<CallbackOutcome, String> {
        receive_callback_on(&self.listener, self.path, expected_state).await
    }
}

pub(crate) fn parse_callback(
    callback: &Url,
    expected_path: &str,
    expected_state: &str,
) -> Option<Result<CallbackOutcome, String>> {
    let params: HashMap<_, _> = callback.query_pairs().into_owned().collect();
    if callback.path() != expected_path
        || params.get("state").map(String::as_str) != Some(expected_state)
    {
        return None;
    }
    Some(if let Some(error) = params.get("error") {
        Ok(CallbackOutcome::ProviderError {
            error: error.clone(),
            description: params
                .get("error_description")
                .filter(|desc| !desc.is_empty())
                .cloned(),
        })
    } else if let Some(code) = params.get("code").filter(|code| !code.is_empty()) {
        Ok(CallbackOutcome::Code(code.clone()))
    } else {
        Ok(CallbackOutcome::ProviderError {
            error: "missing_code".into(),
            description: None,
        })
    })
}

pub(crate) fn callback_response(expected_path: &str) -> String {
    // Never reflect the authorization code, state or provider error in the page.
    let serialized_path = serde_json::to_string(expected_path).unwrap_or_else(|_| "\"/\"".into());
    let script = format!(
        "try {{ history.replaceState(null, '', {serialized_path}); }} catch {{}} window.close();"
    );
    let script_hash = STANDARD.encode(Sha256::digest(script.as_bytes()));
    let body = format!(
        r#"<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Launched</title><script>{script}</script><style>html{{color-scheme:dark}}body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#a3a3a3;font:14px system-ui}}main{{text-align:center;padding:24px}}p{{margin:8px 0}}strong{{color:#fff;font-weight:600}}</style></head><body><main><p><strong>Retour dans Launched</strong></p><p>Vous pouvez fermer cet onglet.</p></main></body></html>"#
    );
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; script-src 'sha256-{}'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        script_hash,
        body.len(),
        body
    )
}

async fn receive_callback_on(
    listener: &TcpListener,
    expected_path: &str,
    expected_state: &str,
) -> Result<CallbackOutcome, String> {
    loop {
        let (mut stream, _) = listener.accept().await.map_err(|e| e.to_string())?;
        let mut bytes = vec![0u8; 8192];
        let count = match tokio::time::timeout(Duration::from_secs(3), async {
            let mut count = 0;
            while count < bytes.len() {
                let read = stream.read(&mut bytes[count..]).await?;
                if read == 0 {
                    break;
                }
                count += read;
                if bytes[..count].windows(4).any(|part| part == b"\r\n\r\n") {
                    break;
                }
            }
            Ok::<usize, std::io::Error>(count)
        })
        .await
        {
            Ok(Ok(count)) => count,
            _ => continue,
        };
        let request = String::from_utf8_lossy(&bytes[..count]);
        let target = request
            .lines()
            .next()
            .and_then(|line| line.strip_prefix("GET "))
            .and_then(|line| line.split_whitespace().next());
        let callback =
            target.and_then(|target| Url::parse(&format!("http://127.0.0.1{}", target)).ok());
        let Some(callback) = callback else { continue };
        let Some(result) = parse_callback(&callback, expected_path, expected_state) else {
            let _ = stream
                .write_all(
                    b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                )
                .await;
            continue;
        };
        // Browser closure is best-effort; a blocked close or disconnected
        // browser must never prevent the result from reaching the launcher.
        let reply = callback_response(expected_path);
        let _ = tokio::time::timeout(Duration::from_secs(2), async {
            stream.write_all(reply.as_bytes()).await?;
            stream.shutdown().await
        })
        .await;
        return result;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use reqwest::{Client, StatusCode};

    #[test]
    fn parse_callback_validates_path_and_state() {
        let callback =
            |query: &str| Url::parse(&format!("http://127.0.0.1/callback?{}", query)).unwrap();

        assert_eq!(
            parse_callback(&callback("state=wrong&code=abc"), "/callback", "expected"),
            None
        );
        assert_eq!(
            parse_callback(
                &Url::parse("http://127.0.0.1/other?state=expected&code=abc").unwrap(),
                "/callback",
                "expected"
            ),
            None
        );
        assert_eq!(
            parse_callback(
                &callback("state=expected&code=authorization-secret"),
                "/callback",
                "expected"
            ),
            Some(Ok(CallbackOutcome::Code("authorization-secret".into())))
        );
        assert_eq!(
            parse_callback(
                &callback("state=expected&error=access_denied&error_description=User+cancelled"),
                "/callback",
                "expected"
            ),
            Some(Ok(CallbackOutcome::ProviderError {
                error: "access_denied".into(),
                description: Some("User cancelled".into()),
            }))
        );
        assert_eq!(
            parse_callback(&callback("state=expected"), "/callback", "expected"),
            Some(Ok(CallbackOutcome::ProviderError {
                error: "missing_code".into(),
                description: None,
            }))
        );
    }

    #[test]
    fn callback_page_has_no_credentials_and_permits_only_its_close_script() {
        let response = callback_response("/callback");
        let (headers, body) = response.split_once("\r\n\r\n").unwrap();
        let script = body
            .split_once("<script>")
            .unwrap()
            .1
            .split_once("</script>")
            .unwrap()
            .0;
        let expected_hash = STANDARD.encode(Sha256::digest(script.as_bytes()));
        assert!(headers.contains(&format!("script-src 'sha256-{}'", expected_hash)));
        assert!(headers.contains(&format!("Content-Length: {}\r\n", body.len())));
        assert!(headers.contains("Cache-Control: no-store"));
        assert!(headers.contains("Referrer-Policy: no-referrer"));
        assert!(script.contains("window.close()"));
        assert!(script.contains("history.replaceState(null, '', \"/callback\")"));
        assert!(!body.contains("authorization-secret"));
        assert!(!body.contains("error="));
    }

    #[tokio::test]
    async fn loopback_callback_accepts_root_path_when_configured() {
        let server = LoopbackServer::bind("/").await.unwrap();
        let redirect_uri = server.redirect_uri().to_string();
        assert!(redirect_uri.starts_with("http://127.0.0.1:"));
        assert!(redirect_uri.ends_with('/'));

        let pending = tokio::spawn(async move { server.receive_callback("expected").await });
        let http = Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();
        let valid = http
            .get(format!("{}?state=expected&code=ms-auth-code", redirect_uri))
            .send()
            .await
            .unwrap();
        assert_eq!(valid.status(), StatusCode::OK);
        let body = valid.text().await.unwrap();
        assert!(body.contains("history.replaceState(null, '', \"/\")"));

        let result = tokio::time::timeout(Duration::from_secs(5), pending)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            result.unwrap(),
            CallbackOutcome::Code("ms-auth-code".into())
        );
    }

    #[tokio::test]
    async fn loopback_callback_sends_close_page_and_ignores_bad_state() {
        let server = LoopbackServer::bind("/callback").await.unwrap();
        let origin = server
            .redirect_uri()
            .strip_suffix("/callback")
            .unwrap()
            .to_string();
        let pending = tokio::spawn(async move { server.receive_callback("expected").await });
        let http = Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();
        let invalid = http
            .get(format!("{}/callback?state=wrong&code=bad", origin))
            .send()
            .await
            .unwrap();
        assert_eq!(invalid.status(), StatusCode::BAD_REQUEST);

        let valid = http
            .get(format!(
                "{}/callback?state=expected&code=authorization-secret",
                origin
            ))
            .send()
            .await
            .unwrap();
        assert_eq!(valid.status(), StatusCode::OK);
        assert_eq!(
            valid.headers().get("content-type").unwrap(),
            "text/html; charset=utf-8"
        );
        let body = valid.text().await.unwrap();
        assert!(body.contains("window.close()"));
        assert!(!body.contains("authorization-secret"));

        let result = tokio::time::timeout(Duration::from_secs(5), pending)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            result.unwrap(),
            CallbackOutcome::Code("authorization-secret".into())
        );
    }

    #[tokio::test]
    async fn run_cancellable_aborts_immediately_when_signalled_before_poll() {
        let (tx, mut rx) = watch::channel(false);
        let _ = tx.send(true);
        let result: Result<(), String> = run_cancellable(&mut rx, async {
            tokio::time::sleep(Duration::from_secs(5)).await;
            Ok(())
        })
        .await;
        assert_eq!(result.unwrap_err(), CANCELLED_ERROR_MESSAGE);
    }
}
