-- Schema SQLite cho Module Quản Lý Nhà Máy Hàn Ray ĐSTĐC

CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    machine_type TEXT NOT NULL CHECK (machine_type IN ('WeldingPlant', 'MobileFbw')),
    clamp_mechanism TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    route_name TEXT NOT NULL,
    assigned_machine_id TEXT REFERENCES machines(id),
    design_rail_25m_qty INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plant_configs (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    yard_25m_count INTEGER NOT NULL DEFAULT 3,
    yard_25m_base_count INTEGER NOT NULL DEFAULT 20,
    yard_25m_tiers INTEGER NOT NULL DEFAULT 11,
    yard_lwr_count INTEGER NOT NULL DEFAULT 2,
    yard_lwr_base_count INTEGER NOT NULL DEFAULT 18,
    yard_lwr_tiers INTEGER NOT NULL DEFAULT 11,
    lwr_length_m INTEGER NOT NULL DEFAULT 500 CHECK (lwr_length_m BETWEEN 250 AND 500 AND lwr_length_m % 25 = 0),
    thermal_threshold_c REAL NOT NULL DEFAULT 850.0,
    roughness_threshold_mm REAL NOT NULL DEFAULT 4.0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS yards_25m (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    base_count INTEGER NOT NULL,
    tiers INTEGER NOT NULL,
    current_count INTEGER NOT NULL DEFAULT 0,
    total_received INTEGER NOT NULL DEFAULT 0,
    total_issued INTEGER NOT NULL DEFAULT 0,
    is_active_feeder INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS yard_25m_ledger (
    id TEXT PRIMARY KEY,
    yard_id TEXT NOT NULL REFERENCES yards_25m(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('Inbound', 'FeedToLine')),
    quantity INTEGER NOT NULL,
    top_tier_affected INTEGER NOT NULL,
    reference_note TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS yards_lwr (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    base_count INTEGER NOT NULL,
    tiers INTEGER NOT NULL,
    current_count INTEGER NOT NULL DEFAULT 0,
    total_received INTEGER NOT NULL DEFAULT 0,
    total_dispatched INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lwr_bars (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    identifier TEXT NOT NULL UNIQUE,
    length_m INTEGER NOT NULL,
    expected_welds INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Welding', 'PendingQc', 'StoredInYard', 'Dispatched', 'Installed')),
    yard_lwr_id TEXT REFERENCES yards_lwr(id),
    stack_slot_index INTEGER,
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS welds (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    lwr_bar_id TEXT NOT NULL REFERENCES lwr_bars(id) ON DELETE CASCADE,
    weld_code TEXT NOT NULL UNIQUE,
    sequence_no INTEGER NOT NULL,
    source_mode TEXT NOT NULL CHECK (source_mode IN ('Manual', 'CameraAi')),
    source_yard_25m_id TEXT REFERENCES yards_25m(id),
    clamp_force_kn REAL NOT NULL,
    upset_distance_mm REAL NOT NULL,
    weld_current_a REAL NOT NULL,
    weld_duration_s REAL NOT NULL,
    thermal_peak_c REAL,
    surface_roughness_mm REAL,
    straightness_status TEXT NOT NULL DEFAULT 'Pending' CHECK (straightness_status IN ('Pending', 'Pass', 'Fail')),
    straightness_dev_mm REAL,
    ultrasonic_status TEXT NOT NULL DEFAULT 'Pending' CHECK (ultrasonic_status IN ('Pending', 'Pass', 'Fail')),
    inspector_name TEXT,
    welder_name TEXT NOT NULL,
    shift_name TEXT NOT NULL,
    welded_at TEXT NOT NULL,
    inspected_at TEXT
);

CREATE TABLE IF NOT EXISTS installations (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    lwr_bar_id TEXT NOT NULL UNIQUE REFERENCES lwr_bars(id) ON DELETE CASCADE,
    track_line TEXT NOT NULL,
    rail_side TEXT NOT NULL CHECK (rail_side IN ('Left', 'Right')),
    start_chainage_m REAL NOT NULL,
    length_m REAL NOT NULL,
    end_chainage_m REAL NOT NULL,
    installed_by TEXT NOT NULL,
    installed_at TEXT NOT NULL
);
