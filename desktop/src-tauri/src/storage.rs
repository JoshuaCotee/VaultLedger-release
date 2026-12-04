use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};
pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub fn valid_owner(owner: &str) -> bool {
    owner.len() == 36 && uuid::Uuid::parse_str(owner).is_ok()
}
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheRead {
    pub revision: u64,
    pub payload: Option<serde_json::Value>,
}
#[derive(Serialize, Deserialize, zeroize::Zeroize, zeroize::ZeroizeOnDrop)]
#[serde(rename_all = "camelCase")]
pub struct DeviceRecord {
    pub owner: String,
    pub method: String,
    pub secret: String,
    pub salt: String,
    pub pepper: String,
    pub failed: u32,
    pub locked_until: u64,
}
