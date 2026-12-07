use serde::{Deserialize, Serialize};

/// Gói tín hiệu thời gian thực gửi từ Camera AI lắp sau máy hàn cố định FBW
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CameraAiFrame {
    pub project_id: String,
    pub lwr_bar_id: String,
    pub source_yard_25m_id: Option<String>,
    /// Nhiệt độ đỉnh phát ra tại vùng mối hàn (°C)
    pub thermal_peak_c: f64,
    /// Nhiệt độ nền của ray cơ bản (°C)
    pub base_rail_temp_c: f64,
    /// Độ nhô / gồ ghề ba-via mối hàn so với mặt cắt ray cơ bản (mm)
    pub surface_roughness_mm: f64,
    pub clamp_force_kn: f64,
    pub upset_distance_mm: f64,
    pub weld_current_a: f64,
    pub weld_duration_s: f64,
    pub welder_name: String,
    pub shift_name: String,
}

/// Kết quả đánh giá 2 điều kiện đồng thời của Camera AI
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CameraAiDecision {
    pub thermal_matched: bool,
    pub roughness_matched: bool,
    pub accepted: bool,
    pub thermal_delta_c: f64,
    pub reason: String,
}

/// Kiểm tra đồng thời 2 điều kiện nhận diện mối hàn:
/// 1. Nhiệt phát ra đạt ngưỡng (>= thermal_threshold_c)
/// 2. Hình ảnh độ gồ ghề mối hàn so với ray cơ bản đạt ngưỡng (>= roughness_threshold_mm)
pub fn evaluate_dual_condition(
    frame: &CameraAiFrame,
    thermal_threshold_c: f64,
    roughness_threshold_mm: f64,
) -> CameraAiDecision {
    let thermal_matched = frame.thermal_peak_c >= thermal_threshold_c;
    let roughness_matched = frame.surface_roughness_mm >= roughness_threshold_mm;
    let accepted = thermal_matched && roughness_matched;
    let thermal_delta_c = (frame.thermal_peak_c - frame.base_rail_temp_c).max(0.0);

    let reason = match (thermal_matched, roughness_matched) {
        (true, true) => "Đạt đồng thời 2 điều kiện (Nhiệt phát ra + Hình ảnh gồ ghề mối hàn) — Tự động ghi nhật ký hàn".into(),
        (true, false) => format!(
            "Đạt ngưỡng nhiệt ({:.1}°C) nhưng độ gồ ghề bề mặt ({:.2}mm < {:.2}mm) chưa đạt — Không tự động tạo mối hàn",
            frame.thermal_peak_c, frame.surface_roughness_mm, roughness_threshold_mm
        ),
        (false, true) => format!(
            "Phát hiện độ gồ ghề ({:.2}mm) nhưng nhiệt phát ra ({:.1}°C < {:.1}°C) chưa đạt — Không tự động tạo mối hàn",
            frame.surface_roughness_mm, frame.thermal_peak_c, thermal_threshold_c
        ),
        (false, false) => "Ray cơ bản đi qua (không có tín hiệu nhiệt và độ gồ ghề mối hàn)".into(),
    };

    CameraAiDecision {
        thermal_matched,
        roughness_matched,
        accepted,
        thermal_delta_c,
        reason,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_frame(temp: f64, roughness: f64) -> CameraAiFrame {
        CameraAiFrame {
            project_id: "prj-1".into(),
            lwr_bar_id: "lwr-1".into(),
            source_yard_25m_id: Some("yard-1".into()),
            thermal_peak_c: temp,
            base_rail_temp_c: 34.0,
            surface_roughness_mm: roughness,
            clamp_force_kn: 1280.0,
            upset_distance_mm: 14.5,
            weld_current_a: 38500.0,
            weld_duration_s: 112.0,
            welder_name: "Nguyễn Văn Minh".into(),
            shift_name: "Ca 1".into(),
        }
    }

    #[test]
    fn test_requires_both_thermal_and_roughness() {
        let both_ok = evaluate_dual_condition(&sample_frame(960.0, 5.4), 850.0, 4.0);
        assert!(both_ok.accepted);

        let only_thermal = evaluate_dual_condition(&sample_frame(960.0, 2.1), 850.0, 4.0);
        assert!(!only_thermal.accepted);

        let only_roughness = evaluate_dual_condition(&sample_frame(410.0, 5.2), 850.0, 4.0);
        assert!(!only_roughness.accepted);
    }
}
