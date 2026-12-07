# Module Quản Lý Nhà Máy Hàn Ray Cho Đường Sắt Tốc Độ Cao (Rust)

Hệ thống backend viết bằng **Rust (Axum + Tokio + SQLx/SQLite)** triển khai đầy đủ quy trình quản lý nhà máy hàn ray cố định FBW (kẹp nấm ray và đế ray) cho đường sắt tốc độ cao.

## Quy trình công nghệ tổng thể
1. **Bãi chứa ray 25m (`SECTION 1-1`)**: Xếp hình thang cân tối đa 11 tầng (lớp trên = lớp dưới - 1), quản lý nhập theo KL thiết kế và xuất cấp dây chuyền theo nguyên tắc LIFO từ tầng trên cùng.
2. **Dây chuyền hàn FBW cố định**: Mài tiếp xúc tự động *(bỏ qua quản lý)* → Máy hàn ray cố định kẹp nấm & đế ray → Mài thô tự động *(bỏ qua)* → Xử lý nhiệt → Nắn thẳng → Mài hoàn thiện tự động *(bỏ qua)*.
3. **Nhật ký hàn & Camera AI**: Hỗ trợ nhập thủ công và nhập tự động thời gian thực qua Camera AI lắp ngay sau máy hàn với **2 điều kiện đồng thời**:
   - Điều kiện 1: Nhiệt phát ra tại vùng mối hàn vượt ngưỡng (mặc định `>= 850°C`).
   - Điều kiện 2: Độ gồ ghề ba-via mối hàn so với mặt cắt ray cơ bản vượt ngưỡng (mặc định `>= 4.0 mm`).
4. **Nghiệm thu mối hàn (Trạm iPad)**: Đánh giá nhanh **Độ thẳng** và **Siêu âm** cho từng mối hàn.
5. **Xuất BBNT**: Tự động gom toàn bộ `n = L / 25 - 1` mối hàn của 1 thanh ray dài LWR (ví dụ thanh 500m = 19 mối hàn / 1 biên bản).
6. **Bãi chứa ray hàn dài LWR (`SECTION 3-3`)**: Quản lý mã định danh từng thanh LWR (250m–500m), nhập từ dây chuyền và xuất vận chuyển ra tuyến.
7. **Quản lý lắp đặt**: Gán lý trình đầu (`Km`), chiều dài từng thanh và làn ray (Trái/Phải), tự động kiểm tra chống chồng lấn lý trình.
8. **Tích hợp kích hoạt Module theo Máy hàn**: Khi dự án được gán máy thuộc nhóm `"Nhà máy hàn ray"` (`MachineType::WeldingPlant`), hệ thống tự động kích hoạt quy trình nhà máy hàn ray cho dự án đó.

## Cấu trúc thư mục
```text
rust-rail-welding/
├── Cargo.toml
├── migrations/
│   └── 001_init.sql
└── src/
    ├── main.rs
    ├── config.rs
    ├── error.rs
    ├── domain/
    │   ├── mod.rs
    │   ├── models.rs
    │   └── stack_math.rs
    ├── services/
    │   ├── mod.rs
    │   ├── camera_ai.rs
    │   └── bbnt.rs
    └── api/
        ├── mod.rs
        └── routes.rs
```

## Chạy dự án
```bash
# Chạy kiểm thử đơn vị (toán học xếp bãi 11 tầng, công thức n=L/25-1, Camera AI 2 điều kiện, chống trùng lý trình)
cargo test

# Khởi chạy server REST API tại http://0.0.0.0:8080
DATABASE_URL="sqlite://rail_welding.db?mode=rwc" cargo run
```

## Các API chính
- `GET  /api/projects` — Danh sách dự án & trạng thái kích hoạt module Nhà máy hàn ray
- `POST /api/projects/:id/assign-machine` — Gán máy hàn (`WeldingPlant` / `MobileFbw`) vào dự án
- `PUT  /api/projects/:id/plant-config` — Cấu hình số bãi, số thanh lớp đáy, số tầng, chiều dài LWR (`L`)
- `GET  /api/projects/:id/yards-25m` — Trạng thái trực quan & tồn kho từng bãi ray 25m
- `POST /api/yards-25m/:yard_id/movement` — Nhập bãi hoặc xuất cấp ray 25m (LIFO)
- `POST /api/welds/manual` — Ghi nhật ký hàn thủ công
- `POST /api/welds/camera-ai` — Webhook/Stream từ Camera AI (kiểm tra 2 điều kiện Nhiệt + Độ gồ ghề)
- `PATCH /api/welds/:weld_id/inspection` — Nghiệm thu mối hàn trên iPad (Độ thẳng + Siêu âm)
- `GET  /api/lwr/:lwr_id/bbnt` — Xuất Biên bản nghiệm thu tổng hợp `n` mối hàn của 1 thanh LWR
- `POST /api/lwr/:lwr_id/yard-transfer` — Nhập bãi LWR hoặc xuất tàu vận chuyển ra tuyến
- `POST /api/installations` — Gán thanh LWR vào lý trình lắp đặt (có kiểm tra chống chồng lấn)
