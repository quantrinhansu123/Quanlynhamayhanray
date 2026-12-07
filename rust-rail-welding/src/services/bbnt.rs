use crate::domain::models::{CheckStatus, LwrBar, Project, WeldRecord, WeldingMachine};
use chrono::{DateTime, Utc};
use serde::Serialize;

/// Biên bản nghiệm thu (BBNT) cho 1 thanh ray hàn dài LWR
/// Quy tắc PDF Mục 3.4: Mỗi BBNT gồm tổng số mối hàn của 1 thanh LWR (vd: 500m = 19 mối/1 biên bản)
#[derive(Debug, Clone, Serialize)]
pub struct AcceptanceReport {
    pub report_number: String,
    pub generated_at: DateTime<Utc>,
    pub project_code: String,
    pub project_name: String,
    pub route_name: String,
    pub machine_code: String,
    pub machine_name: String,
    pub clamp_mechanism: String,
    pub lwr_identifier: String,
    pub lwr_length_m: u32,
    pub expected_welds: u32,
    pub recorded_welds: usize,
    pub passed_welds: usize,
    pub overall_qualified: bool,
    pub welds: Vec<WeldRecord>,
}

pub fn build_acceptance_report(
    project: &Project,
    machine: &WeldingMachine,
    lwr: &LwrBar,
    welds: Vec<WeldRecord>,
) -> AcceptanceReport {
    let passed_welds = welds
        .iter()
        .filter(|w| {
            w.straightness_status == CheckStatus::Pass
                && w.ultrasonic_status == CheckStatus::Pass
        })
        .count();

    let overall_qualified =
        welds.len() as u32 == lwr.expected_welds && passed_welds as u32 == lwr.expected_welds;

    AcceptanceReport {
        report_number: format!("BBNT-{}", lwr.identifier),
        generated_at: Utc::now(),
        project_code: project.code.clone(),
        project_name: project.name.clone(),
        route_name: project.route_name.clone(),
        machine_code: machine.code.clone(),
        machine_name: machine.name.clone(),
        clamp_mechanism: machine.clamp_mechanism.clone(),
        lwr_identifier: lwr.identifier.clone(),
        lwr_length_m: lwr.length_m,
        expected_welds: lwr.expected_welds,
        recorded_welds: welds.len(),
        passed_welds,
        overall_qualified,
        welds,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::models::{LwrStatus, MachineType, WeldSource};

    #[test]
    fn test_bbnt_requires_all_19_welds_for_500m_lwr() {
        let project = Project {
            id: "p1".into(),
            code: "DSTDC-BN-01".into(),
            name: "Đường sắt tốc độ cao Bắc - Nam".into(),
            route_name: "Đoạn Hà Nội - Vinh".into(),
            assigned_machine_id: Some("m1".into()),
            assigned_machine_type: Some(MachineType::WeldingPlant),
            plant_module_enabled: true,
            design_rail_25m_qty: 2400,
        };
        let machine = WeldingMachine {
            id: "m1".into(),
            code: "NMHR-FBW-01".into(),
            name: "Nhà máy hàn ray cố định K1000".into(),
            machine_type: MachineType::WeldingPlant,
            clamp_mechanism: "Cố định kẹp nấm ray và đế ray".into(),
            manufacturer: "Schlatter / Plasser".into(),
        };
        let lwr = LwrBar {
            id: "lwr-1".into(),
            project_id: "p1".into(),
            identifier: "LWR-500-2026-0001".into(),
            length_m: 500,
            expected_welds: 19,
            completed_welds: 19,
            passed_welds: 19,
            status: LwrStatus::StoredInYard,
            yard_lwr_id: None,
            stack_slot_index: None,
            created_at: Utc::now(),
        };

        let welds: Vec<WeldRecord> = (1..=19)
            .map(|seq| WeldRecord {
                id: format!("w-{seq}"),
                project_id: "p1".into(),
                lwr_bar_id: "lwr-1".into(),
                weld_code: format!("M-0001-{seq:02}"),
                sequence_no: seq,
                source_mode: WeldSource::CameraAi,
                source_yard_25m_id: None,
                clamp_force_kn: 1280.0,
                upset_distance_mm: 14.2,
                weld_current_a: 38200.0,
                weld_duration_s: 110.0,
                thermal_peak_c: Some(965.0),
                surface_roughness_mm: Some(5.1),
                straightness_status: CheckStatus::Pass,
                straightness_dev_mm: Some(0.15),
                ultrasonic_status: CheckStatus::Pass,
                inspector_name: Some("KS. Trần Hải".into()),
                welder_name: "Nguyễn Văn Minh".into(),
                shift_name: "Ca 1".into(),
                welded_at: Utc::now(),
                inspected_at: Some(Utc::now()),
            })
            .collect();

        let report = build_acceptance_report(&project, &machine, &lwr, welds);
        assert!(report.overall_qualified);
        assert_eq!(report.passed_welds, 19);
        assert_eq!(report.report_number, "BBNT-LWR-500-2026-0001");
    }
}
