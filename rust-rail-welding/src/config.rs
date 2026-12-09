use std::env;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub database_url: String,
    pub bind_addr: String,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let database_url = env::var("DATABASE_URL")
            .unwrap_or_else(|_| "sqlite://rail_welding.db?mode=rwc".to_string());
        let bind_addr = match env::var("PORT") {
            Ok(port) => format!("0.0.0.0:{port}"),
            Err(_) => env::var("BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".to_string()),
        };
        Self {
            database_url,
            bind_addr,
        }
    }
}
