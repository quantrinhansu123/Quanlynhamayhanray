use crate::error::AppError;
use serde::{Deserialize, Serialize};

/// Tọa độ của một thanh ray trong mặt cắt hình thang (lớp trên = lớp dưới - 1)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct StackSlot {
    /// Tầng xếp (1-indexed, tầng 1 là lớp dưới cùng)
    pub tier: u32,
    /// Vị trí trong tầng (0-indexed từ trái sang phải)
    pub position_in_tier: u32,
    /// Tổng số thanh tối đa của tầng này
    pub tier_capacity: u32,
}

/// Tính tổng sức chứa của 1 bãi chứa ray xếp hình thang cân (lớp trên = lớp dưới - 1)
/// Công thức: sum_{k=0..tiers-1} (base_count - k) = tiers * (2 * base_count - tiers + 1) / 2
pub fn calculate_yard_capacity(base_count: u32, tiers: u32) -> Result<u32, AppError> {
    if base_count == 0 || tiers == 0 {
        return Err(AppError::Validation(
            "Số thanh lớp đáy và số tầng xếp phải lớn hơn 0".into(),
        ));
    }
    if tiers > base_count {
        return Err(AppError::Validation(format!(
            "Số tầng ({tiers}) không thể lớn hơn số thanh lớp dưới cùng ({base_count})"
        )));
    }
    Ok(tiers * (2 * base_count - tiers + 1) / 2)
}

/// Tính số thanh ray trên từng tầng (tầng 1..=tiers)
pub fn tier_capacities(base_count: u32, tiers: u32) -> Result<Vec<u32>, AppError> {
    calculate_yard_capacity(base_count, tiers)?;
    Ok((0..tiers).map(|k| base_count - k).collect())
}

/// Xác định tầng trên cùng đang có ray (phục vụ quy trình cẩu trục lấy ray LIFO từ trên xuống)
pub fn current_top_occupied_tier(current_count: u32, base_count: u32, tiers: u32) -> u32 {
    if current_count == 0 {
        return 0;
    }
    let mut remaining = current_count;
    for k in 0..tiers {
        let cap = base_count.saturating_sub(k);
        if remaining <= cap {
            return k + 1;
        }
        remaining -= cap;
    }
    tiers
}

/// Tính tọa độ (tầng, vị trí) cho thanh ray thứ `slot_index` (0-indexed, xếp từ dưới lên)
pub fn slot_from_index(
    slot_index: u32,
    base_count: u32,
    tiers: u32,
) -> Result<StackSlot, AppError> {
    let total_cap = calculate_yard_capacity(base_count, tiers)?;
    if slot_index >= total_cap {
        return Err(AppError::Validation(format!(
            "Vị trí {slot_index} vượt quá sức chứa bãi ({total_cap})"
        )));
    }
    let mut offset = slot_index;
    for k in 0..tiers {
        let cap = base_count - k;
        if offset < cap {
            return Ok(StackSlot {
                tier: k + 1,
                position_in_tier: offset,
                tier_capacity: cap,
            });
        }
        offset -= cap;
    }
    unreachable!("slot_index đã được kiểm tra nhỏ hơn total_cap")
}

/// Công thức mục 5: Số mối hàn trên 1 thanh ray dài LWR: n = L / 25 - 1
/// Chiều dài thanh LWR hợp lệ: 250m..=500m, chia hết cho 25m
pub fn welds_per_lwr(length_m: u32) -> Result<u32, AppError> {
    if !(250..=500).contains(&length_m) || length_m % 25 != 0 {
        return Err(AppError::Validation(format!(
            "Chiều dài thanh LWR ({length_m}m) phải nằm trong [250m..500m] và là bội số của 25m"
        )));
    }
    Ok(length_m / 25 - 1)
}

/// Số thanh ray 25m cần thiết để hàn thành 1 thanh LWR dài L mét
pub fn rails_25m_per_lwr(length_m: u32) -> Result<u32, AppError> {
    Ok(welds_per_lwr(length_m)? + 1)
}

/// Kiểm tra xung đột lý trình trên cùng một tuyến và cùng làn ray (Trái/Phải)
pub fn has_chainage_overlap(
    start_a: f64,
    end_a: f64,
    existing_segments: &[(f64, f64)],
) -> bool {
    existing_segments
        .iter()
        .any(|&(start_b, end_b)| start_a < end_b && start_b < end_a)
}

/// Định dạng lý trình chuẩn đường sắt Việt Nam (vd: 12500.0 -> "Km 12+500.0")
pub fn format_chainage(meters: f64) -> String {
    let km = (meters / 1000.0).floor() as i64;
    let rem = meters - (km as f64 * 1000.0);
    format!("Km {km}+{rem:05.1}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_section_1_1_capacity_103_base_11_tiers() {
        // Đúng theo bản vẽ SECTION 1-1: 103 thanh lớp dưới, 11 tầng => 103+102+...+93 = 1078
        assert_eq!(calculate_yard_capacity(103, 11).unwrap(), 1078);
    }

    #[test]
    fn test_welds_per_lwr_formula() {
        assert_eq!(welds_per_lwr(500).unwrap(), 19);
        assert_eq!(welds_per_lwr(250).unwrap(), 9);
        assert_eq!(welds_per_lwr(300).unwrap(), 11);
        assert_eq!(rails_25m_per_lwr(500).unwrap(), 20);
        assert!(welds_per_lwr(510).is_err());
        assert!(welds_per_lwr(200).is_err());
    }

    #[test]
    fn test_lifo_top_tier_tracking() {
        // Base 20, 11 tầng: tầng 1 = 20, tầng 2 = 19 (tổng 39)
        assert_eq!(current_top_occupied_tier(0, 20, 11), 0);
        assert_eq!(current_top_occupied_tier(20, 20, 11), 1);
        assert_eq!(current_top_occupied_tier(21, 20, 11), 2);
        assert_eq!(current_top_occupied_tier(39, 20, 11), 2);
        assert_eq!(current_top_occupied_tier(40, 20, 11), 3);
    }

    #[test]
    fn test_chainage_overlap_detection() {
        let installed = vec![(12000.0, 12500.0), (12500.0, 13000.0)];
        // Liền kề 13000..13500 không trùng
        assert!(!has_chainage_overlap(13000.0, 13500.0, &installed));
        // Cắt ngang 12400..12900 bị trùng
        assert!(has_chainage_overlap(12400.0, 12900.0, &installed));
    }
}
