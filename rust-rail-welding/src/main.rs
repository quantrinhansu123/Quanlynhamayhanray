mod api;
mod config;
mod domain;
mod error;
mod services;

use api::routes::{build_router, AppState};
use config::AppConfig;
use sqlx::sqlite::SqlitePoolOptions;
use tokio::net::TcpListener;
use tower_http::cors::CorsLayer;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    let cfg = AppConfig::from_env();
    tracing::info!("Kết nối cơ sở dữ liệu: {}", cfg.database_url);

    let db = SqlitePoolOptions::new()
        .max_connections(8)
        .connect(&cfg.database_url)
        .await?;

    sqlx::migrate!("./migrations").run(&db).await?;

    let app = build_router(AppState { db }).layer(CorsLayer::permissive());
    let listener = TcpListener::bind(&cfg.bind_addr).await?;
    tracing::info!(
        "Máy chủ Quản Lý Nhà Máy Hàn Ray (Rust/Axum) đang chạy tại http://{}",
        cfg.bind_addr
    );

    axum::serve(listener, app).await?;
    Ok(())
}
