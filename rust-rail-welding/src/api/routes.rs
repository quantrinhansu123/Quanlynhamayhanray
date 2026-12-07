use axum::{
    extract::{Path, State},
    routing::{get, patch, post, put},
    Json, Router,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::{
    domain::{
        models::{CheckStatus, MachineType, RailSide, WeldSource},
        stack_math::{
            calculate_yard_capacity, current_top_occupied_tier, has_chainage_overlap,
            welds_per_lwr,
        },
    },
    error::AppError,
    services::camera_ai::{evaluate_dual_condition, CameraAiDecision, CameraAiFrame},
};

#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
}

pub fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .route("/api/projects", get(list_projects))
        .route(
            "/api/projects/{project_id}/assign-machine",
            post(assign_machine),
        )
        .route(
            "/api/projects/{project_id}/plant-config",
            put(update_plant_config),
        )
        .route(
            "/api/yards-25m/{yard_id}/movement",
            post(record_yard_25m_movement),
        )
        .route("/api/welds/manual", post(record_manual_weld))
        .route("/api/welds/camera-ai", post(handle_camera_ai_event))
        .route("/api/welds/{weld_id}/inspection", patch(inspect_weld_ipad))
        .route("/api/installations", post(create_installation))
        .with_state(state)
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok", "service": "rust-rail-welding" }))
}

#[derive(Serialize)]
struct ProjectSummary {
    id: String,
    code: String,
    name: String,
    route_name: String,
    assigned_machine_id: Option<String>,
    assigned_machine_type: Option<MachineType>,
    plant_module_enabled: bool,
    design_rail_25m_qty: i64,
}

async fn list_projects(
    State(state): State<AppState>,
) -> Result<Json<Vec<ProjectSummary>>, AppError> {
    let rows = sqlx::query(
        r#"
        SELECT p.id, p.code, p.name, p.route_name, p.assigned_machine_id,
               p.design_rail_25m_qty, m.machine_type
        FROM projects p
        LEFT JOIN machines m ON m.id = p.assigned_machine_id
        ORDER BY p.created_at DESC
        "#,
    )
    .fetch_all(&state.db)
    .await?;

    let items = rows
        .into_iter()
        .map(|row| {
            let mtype_opt: Option<String> = row.get("machine_type");
            let assigned_machine_type = mtype_opt.as_deref().map(MachineType::from_db);
            let plant_module_enabled =
                matches!(assigned_machine_type, Some(MachineType::WeldingPlant));
            ProjectSummary {
                id: row.get("id"),
                code: row.get("code"),
                name: row.get("name"),
                route_name: row.get("route_name"),
                assigned_machine_id: row.get("assigned_machine_id"),
                assigned_machine_type,
                plant_module_enabled,
                design_rail_25m_qty: row.get("design_rail_25m_qty"),
            }
        })
        .collect();

    Ok(Json(items))
}

#[derive(Deserialize)]
struct AssignMachinePayload {
    machine_id: String,
}

async fn assign_machine(
    State(state): State<AppState>,
    Path(project_id): Path<String>,
    Json(payload): Json<AssignMachinePayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let machine = sqlx::query("SELECT machine_type FROM machines WHERE id = ?")
        .bind(&payload.machine_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Không tìm thấy máy hàn".into()))?;

    let machine_type_str: String = machine.get("machine_type");
    let plant_enabled = machine_type_str == MachineType::WeldingPlant.as_str();

    sqlx::query("UPDATE projects SET assigned_machine_id = ? WHERE id = ?")
        .bind(&payload.machine_id)
        .bind(&project_id)
        .execute(&state.db)
        .await?;

    Ok(Json(serde_json::json!({
        "project_id": project_id,
        "machine_id": payload.machine_id,
        "plant_module_enabled": plant_enabled
    })))
}

#[derive(Deserialize)]
struct UpdatePlantConfigPayload {
    yard_25m_count: u32,
    yard_25m_base_count: u32,
    yard_25m_tiers: u32,
    yard_lwr_count: u32,
    yard_lwr_base_count: u32,
    yard_lwr_tiers: u32,
    lwr_length_m: u32,
    thermal_threshold_c: f64,
    roughness_threshold_mm: f64,
}

async fn update_plant_config(
    State(state): State<AppState>,
    Path(project_id): Path<String>,
    Json(payload): Json<UpdatePlantConfigPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let cap_25m = calculate_yard_capacity(payload.yard_25m_base_count, payload.yard_25m_tiers)?;
    let cap_lwr = calculate_yard_capacity(payload.yard_lwr_base_count, payload.yard_lwr_tiers)?;
    let n_welds = welds_per_lwr(payload.lwr_length_m)?;
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO plant_configs (
            project_id, yard_25m_count, yard_25m_base_count, yard_25m_tiers,
            yard_lwr_count, yard_lwr_base_count, yard_lwr_tiers, lwr_length_m,
            thermal_threshold_c, roughness_threshold_mm, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(project_id) DO UPDATE SET
            yard_25m_count = excluded.yard_25m_count,
            yard_25m_base_count = excluded.yard_25m_base_count,
            yard_25m_tiers = excluded.yard_25m_tiers,
            yard_lwr_count = excluded.yard_lwr_count,
            yard_lwr_base_count = excluded.yard_lwr_base_count,
            yard_lwr_tiers = excluded.yard_lwr_tiers,
            lwr_length_m = excluded.lwr_length_m,
            thermal_threshold_c = excluded.thermal_threshold_c,
            roughness_threshold_mm = excluded.roughness_threshold_mm,
            updated_at = excluded.updated_at
        "#,
    )
    .bind(&project_id)
    .bind(payload.yard_25m_count as i64)
    .bind(payload.yard_25m_base_count as i64)
    .bind(payload.yard_25m_tiers as i64)
    .bind(payload.yard_lwr_count as i64)
    .bind(payload.yard_lwr_base_count as i64)
    .bind(payload.yard_lwr_tiers as i64)
    .bind(payload.lwr_length_m as i64)
    .bind(payload.thermal_threshold_c)
    .bind(payload.roughness_threshold_mm)
    .bind(&now)
    .execute(&state.db)
    .await?;

    Ok(Json(serde_json::json!({
        "project_id": project_id,
        "yard_25m_capacity_each": cap_25m,
        "yard_lwr_capacity_each": cap_lwr,
        "welds_per_lwr": n_welds
    })))
}

#[derive(Deserialize)]
struct YardMovementPayload {
    movement_type: String,
    quantity: u32,
    reference_note: String,
    operator_name: String,
}

async fn record_yard_25m_movement(
    State(state): State<AppState>,
    Path(yard_id): Path<String>,
    Json(payload): Json<YardMovementPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if payload.quantity == 0 {
        return Err(AppError::Validation("Số lượng thanh ray phải > 0".into()));
    }
    let row = sqlx::query(
        "SELECT base_count, tiers, current_count, total_received, total_issued FROM yards_25m WHERE id = ?",
    )
    .bind(&yard_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy bãi chứa ray 25m".into()))?;

    let base_count = row.get::<i64, _>("base_count") as u32;
    let tiers = row.get::<i64, _>("tiers") as u32;
    let current = row.get::<i64, _>("current_count") as u32;
    let capacity = calculate_yard_capacity(base_count, tiers)?;

    let (next_count, add_in, add_out) = match payload.movement_type.as_str() {
        "Inbound" => {
            if current + payload.quantity > capacity {
                return Err(AppError::Conflict(format!(
                    "Vượt sức chứa tối đa của bãi ({capacity} thanh)"
                )));
            }
            (current + payload.quantity, payload.quantity as i64, 0i64)
        }
        "FeedToLine" => {
            if payload.quantity > current {
                return Err(AppError::Conflict(format!(
                    "Bãi chỉ còn {current} thanh ray 25m, không đủ xuất {}",
                    payload.quantity
                )));
            }
            (current - payload.quantity, 0i64, payload.quantity as i64)
        }
        _ => {
            return Err(AppError::Validation(
                "movement_type phải là Inbound hoặc FeedToLine".into(),
            ))
        }
    };

    let top_tier = current_top_occupied_tier(next_count.max(current), base_count, tiers);
    let ledger_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        "UPDATE yards_25m SET current_count = ?, total_received = total_received + ?, total_issued = total_issued + ? WHERE id = ?",
    )
    .bind(next_count as i64)
    .bind(add_in)
    .bind(add_out)
    .bind(&yard_id)
    .execute(&state.db)
    .await?;

    sqlx::query(
        "INSERT INTO yard_25m_ledger (id, yard_id, movement_type, quantity, top_tier_affected, reference_note, operator_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&ledger_id)
    .bind(&yard_id)
    .bind(&payload.movement_type)
    .bind(payload.quantity as i64)
    .bind(top_tier as i64)
    .bind(&payload.reference_note)
    .bind(&payload.operator_name)
    .bind(&now)
    .execute(&state.db)
    .await?;

    Ok(Json(serde_json::json!({
        "yard_id": yard_id,
        "current_count": next_count,
        "top_tier_affected": top_tier
    })))
}

#[derive(Deserialize)]
struct ManualWeldPayload {
    project_id: String,
    lwr_bar_id: String,
    source_yard_25m_id: Option<String>,
    clamp_force_kn: f64,
    upset_distance_mm: f64,
    weld_current_a: f64,
    weld_duration_s: f64,
    welder_name: String,
    shift_name: String,
}

async fn record_manual_weld(
    State(state): State<AppState>,
    Json(payload): Json<ManualWeldPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    insert_weld(
        &state.db,
        &payload.project_id,
        &payload.lwr_bar_id,
        payload.source_yard_25m_id.as_deref(),
        WeldSource::Manual,
        payload.clamp_force_kn,
        payload.upset_distance_mm,
        payload.weld_current_a,
        payload.weld_duration_s,
        None,
        None,
        &payload.welder_name,
        &payload.shift_name,
    )
    .await
    .map(Json)
}

#[derive(Serialize)]
struct CameraAiResponse {
    decision: CameraAiDecision,
    weld: Option<serde_json::Value>,
}

async fn handle_camera_ai_event(
    State(state): State<AppState>,
    Json(frame): Json<CameraAiFrame>,
) -> Result<Json<CameraAiResponse>, AppError> {
    let cfg = sqlx::query(
        "SELECT thermal_threshold_c, roughness_threshold_mm FROM plant_configs WHERE project_id = ?",
    )
    .bind(&frame.project_id)
    .fetch_optional(&state.db)
    .await?;

    let (t_thresh, r_thresh) = match cfg {
        Some(row) => (
            row.get::<f64, _>("thermal_threshold_c"),
            row.get::<f64, _>("roughness_threshold_mm"),
        ),
        None => (850.0, 4.0),
    };

    let decision = evaluate_dual_condition(&frame, t_thresh, r_thresh);
    if !decision.accepted {
        return Ok(Json(CameraAiResponse {
            decision,
            weld: None,
        }));
    }

    let created = insert_weld(
        &state.db,
        &frame.project_id,
        &frame.lwr_bar_id,
        frame.source_yard_25m_id.as_deref(),
        WeldSource::CameraAi,
        frame.clamp_force_kn,
        frame.upset_distance_mm,
        frame.weld_current_a,
        frame.weld_duration_s,
        Some(frame.thermal_peak_c),
        Some(frame.surface_roughness_mm),
        &frame.welder_name,
        &frame.shift_name,
    )
    .await?;

    Ok(Json(CameraAiResponse {
        decision,
        weld: Some(created),
    }))
}

#[allow(clippy::too_many_arguments)]
async fn insert_weld(
    db: &SqlitePool,
    project_id: &str,
    lwr_bar_id: &str,
    source_yard_25m_id: Option<&str>,
    source_mode: WeldSource,
    clamp_force_kn: f64,
    upset_distance_mm: f64,
    weld_current_a: f64,
    weld_duration_s: f64,
    thermal_peak_c: Option<f64>,
    surface_roughness_mm: Option<f64>,
    welder_name: &str,
    shift_name: &str,
) -> Result<serde_json::Value, AppError> {
    let lwr = sqlx::query("SELECT identifier, expected_welds FROM lwr_bars WHERE id = ?")
        .bind(lwr_bar_id)
        .fetch_optional(db)
        .await?
        .ok_or_else(|| AppError::NotFound("Không tìm thấy thanh ray dài LWR".into()))?;

    let identifier: String = lwr.get("identifier");
    let expected_welds = lwr.get::<i64, _>("expected_welds") as u32;

    let count_row = sqlx::query("SELECT COUNT(*) as cnt FROM welds WHERE lwr_bar_id = ?")
        .bind(lwr_bar_id)
        .fetch_one(db)
        .await?;
    let next_seq = count_row.get::<i64, _>("cnt") as u32 + 1;

    if next_seq > expected_welds {
        return Err(AppError::Conflict(format!(
            "Thanh {identifier} đã đủ {expected_welds} mối hàn"
        )));
    }

    let weld_id = Uuid::new_v4().to_string();
    let weld_code = format!("MH-{identifier}-{next_seq:02}");
    let mode_str = match source_mode {
        WeldSource::Manual => "Manual",
        WeldSource::CameraAi => "CameraAi",
    };
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO welds (
            id, project_id, lwr_bar_id, weld_code, sequence_no, source_mode,
            source_yard_25m_id, clamp_force_kn, upset_distance_mm, weld_current_a,
            weld_duration_s, thermal_peak_c, surface_roughness_mm,
            welder_name, shift_name, welded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&weld_id)
    .bind(project_id)
    .bind(lwr_bar_id)
    .bind(&weld_code)
    .bind(next_seq as i64)
    .bind(mode_str)
    .bind(source_yard_25m_id)
    .bind(clamp_force_kn)
    .bind(upset_distance_mm)
    .bind(weld_current_a)
    .bind(weld_duration_s)
    .bind(thermal_peak_c)
    .bind(surface_roughness_mm)
    .bind(welder_name)
    .bind(shift_name)
    .bind(&now)
    .execute(db)
    .await?;

    if next_seq == expected_welds {
        sqlx::query("UPDATE lwr_bars SET status = 'PendingQc' WHERE id = ?")
            .bind(lwr_bar_id)
            .execute(db)
            .await?;
    }

    Ok(serde_json::json!({
        "id": weld_id,
        "weld_code": weld_code,
        "sequence_no": next_seq,
        "expected_welds": expected_welds,
        "source_mode": mode_str
    }))
}

#[derive(Deserialize)]
struct InspectWeldPayload {
    straightness_status: CheckStatus,
    straightness_dev_mm: Option<f64>,
    ultrasonic_status: CheckStatus,
    inspector_name: String,
}

async fn inspect_weld_ipad(
    State(state): State<AppState>,
    Path(weld_id): Path<String>,
    Json(payload): Json<InspectWeldPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let s_str = match payload.straightness_status {
        CheckStatus::Pending => "Pending",
        CheckStatus::Pass => "Pass",
        CheckStatus::Fail => "Fail",
    };
    let u_str = match payload.ultrasonic_status {
        CheckStatus::Pending => "Pending",
        CheckStatus::Pass => "Pass",
        CheckStatus::Fail => "Fail",
    };
    let now = Utc::now().to_rfc3339();

    let result = sqlx::query(
        r#"
        UPDATE welds
        SET straightness_status = ?, straightness_dev_mm = ?,
            ultrasonic_status = ?, inspector_name = ?, inspected_at = ?
        WHERE id = ?
        "#,
    )
    .bind(s_str)
    .bind(payload.straightness_dev_mm)
    .bind(u_str)
    .bind(&payload.inspector_name)
    .bind(&now)
    .bind(&weld_id)
    .execute(&state.db)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Không tìm thấy mối hàn".into()));
    }

    Ok(Json(serde_json::json!({
        "weld_id": weld_id,
        "straightness_status": s_str,
        "ultrasonic_status": u_str,
        "qualified": s_str == "Pass" && u_str == "Pass"
    })))
}

#[derive(Deserialize)]
struct CreateInstallationPayload {
    project_id: String,
    lwr_bar_id: String,
    track_line: String,
    rail_side: RailSide,
    start_chainage_m: f64,
    installed_by: String,
}

async fn create_installation(
    State(state): State<AppState>,
    Json(payload): Json<CreateInstallationPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let lwr = sqlx::query("SELECT length_m, status FROM lwr_bars WHERE id = ?")
        .bind(&payload.lwr_bar_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Không tìm thấy thanh LWR".into()))?;

    let length_m = lwr.get::<i64, _>("length_m") as f64;
    let end_chainage_m = payload.start_chainage_m + length_m;
    let side_str = match payload.rail_side {
        RailSide::Left => "Left",
        RailSide::Right => "Right",
    };

    let existing_rows = sqlx::query(
        "SELECT start_chainage_m, end_chainage_m FROM installations WHERE project_id = ? AND track_line = ? AND rail_side = ?",
    )
    .bind(&payload.project_id)
    .bind(&payload.track_line)
    .bind(side_str)
    .fetch_all(&state.db)
    .await?;

    let segments: Vec<(f64, f64)> = existing_rows
        .into_iter()
        .map(|r| (r.get("start_chainage_m"), r.get("end_chainage_m")))
        .collect();

    if has_chainage_overlap(payload.start_chainage_m, end_chainage_m, &segments) {
        return Err(AppError::Conflict(
            "Lý trình lắp đặt bị chồng lấn với thanh LWR đã lắp trên cùng làn ray".into(),
        ));
    }

    let inst_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO installations (
            id, project_id, lwr_bar_id, track_line, rail_side,
            start_chainage_m, length_m, end_chainage_m, installed_by, installed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&inst_id)
    .bind(&payload.project_id)
    .bind(&payload.lwr_bar_id)
    .bind(&payload.track_line)
    .bind(side_str)
    .bind(payload.start_chainage_m)
    .bind(length_m)
    .bind(end_chainage_m)
    .bind(&payload.installed_by)
    .bind(&now)
    .execute(&state.db)
    .await?;

    sqlx::query("UPDATE lwr_bars SET status = 'Installed' WHERE id = ?")
        .bind(&payload.lwr_bar_id)
        .execute(&state.db)
        .await?;

    Ok(Json(serde_json::json!({
        "id": inst_id,
        "start_chainage_m": payload.start_chainage_m,
        "end_chainage_m": end_chainage_m
    })))
}
