use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Phân loại máy hàn: "Nhà máy hàn ray" cố định (kẹp nấm & đế) hoặc máy hàn di động (kẹp bụng ray)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MachineType {
    WeldingPlant,
    MobileFbw,
}

impl MachineType {
    pub fn as_str(&self) -> &'static str {
        match self {
            MachineType::WeldingPlant => "WeldingPlant",
            MachineType::MobileFbw => "MobileFbw",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "WeldingPlant" => MachineType::WeldingPlant,
            _ => MachineType::MobileFbw,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeldingMachine {
    pub id: String,
    pub code: String,
    pub name: String,
    pub machine_type: MachineType,
    pub clamp_mechanism: String,
    pub manufacturer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub code: String,
    pub name: String,
    pub route_name: String,
    pub assigned_machine_id: Option<String>,
    pub assigned_machine_type: Option<MachineType>,
    pub plant_module_enabled: bool,
    pub design_rail_25m_qty: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlantConfig {
    pub project_id: String,
    pub yard_25m_count: u32,
    pub yard_25m_base_count: u32,
    pub yard_25m_tiers: u32,
    pub yard_lwr_count: u32,
    pub yard_lwr_base_count: u32,
    pub yard_lwr_tiers: u32,
    /// Chiều dài thanh LWR chuẩn: 250m - 500m (bội số 25m)
    pub lwr_length_m: u32,
    /// Ngưỡng nhiệt Camera AI (°C)
    pub thermal_threshold_c: f64,
    /// Ngưỡng độ gồ ghề ba-via mối hàn so với ray cơ bản (mm)
    pub roughness_threshold_mm: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Yard25m {
    pub id: String,
    pub project_id: String,
    pub code: String,
    pub name: String,
    pub base_count: u32,
    pub tiers: u32,
    pub capacity: u32,
    pub current_count: u32,
    pub total_received: u32,
    pub total_issued: u32,
    pub is_active_feeder: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum WeldSource {
    Manual,
    CameraAi,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CheckStatus {
    Pending,
    Pass,
    Fail,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LwrStatus {
    Welding,
    PendingQc,
    StoredInYard,
    Dispatched,
    Installed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LwrBar {
    pub id: String,
    pub project_id: String,
    /// Số nhận diện duy nhất của thanh ray hàn dài (vd: LWR-500-2026-0001)
    pub identifier: String,
    pub length_m: u32,
    /// Số mối hàn n = L / 25 - 1
    pub expected_welds: u32,
    pub completed_welds: u32,
    pub passed_welds: u32,
    pub status: LwrStatus,
    pub yard_lwr_id: Option<String>,
    pub stack_slot_index: Option<u32>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeldRecord {
    pub id: String,
    pub project_id: String,
    pub lwr_bar_id: String,
    pub weld_code: String,
    pub sequence_no: u32,
    pub source_mode: WeldSource,
    pub source_yard_25m_id: Option<String>,
    /// Lực kẹp nấm ray và đế ray (kN) — đặc thù máy hàn cố định
    pub clamp_force_kn: f64,
    pub upset_distance_mm: f64,
    pub weld_current_a: f64,
    pub weld_duration_s: f64,
    pub thermal_peak_c: Option<f64>,
    pub surface_roughness_mm: Option<f64>,
    pub straightness_status: CheckStatus,
    pub straightness_dev_mm: Option<f64>,
    pub ultrasonic_status: CheckStatus,
    pub inspector_name: Option<String>,
    pub welder_name: String,
    pub shift_name: String,
    pub welded_at: DateTime<Utc>,
    pub inspected_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RailSide {
    Left,
    Right,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstallationRecord {
    pub id: String,
    pub project_id: String,
    pub lwr_bar_id: String,
    pub lwr_identifier: String,
    pub track_line: String,
    pub rail_side: RailSide,
    pub start_chainage_m: f64,
    pub length_m: f64,
    pub end_chainage_m: f64,
    pub installed_by: String,
    pub installed_at: DateTime<Utc>,
}
