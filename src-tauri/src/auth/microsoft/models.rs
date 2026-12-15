use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum MicrosoftAuthMode {
    #[default]
    Pkce,
    DeviceCode,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MicrosoftPkcePayload {
    pub url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DeviceCodeResponse {
    pub user_code: String,
    pub device_code: String,
    pub verification_uri: String,
    pub expires_in: u32,
    pub interval: u32,
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MicrosoftTokenResponse {
    pub access_token: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MinecraftTokenResponse {
    pub access_token: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[allow(non_snake_case)]
pub struct XboxLiveResponse {
    pub Token: String,
    pub DisplayClaims: DisplayClaims,
}

#[derive(Debug, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct XstsErrorResponse {
    pub XErr: Option<u64>,
    pub Message: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[allow(non_snake_case)]
pub struct DisplayClaims {
    pub xui: Vec<Xui>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Xui {
    pub uhs: String,
}
