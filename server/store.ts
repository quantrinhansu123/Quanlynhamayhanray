import fs from 'fs';
import path from 'path';
import type {
  AppSnapshot,
  LwrBar,
  WeldRecord,
} from '../src/types/rail.ts';

const DATA_FILE = path.resolve(process.cwd(), '.rail-welding-data.json');

function generateWeldsForBar(
  projectId: string,
  lwrBarId: string,
  lwrCodeShort: string,
  count: number,
  allPassed: boolean,
  sourceYardId: string,
  baseDateIso: string
): WeldRecord[] {
  const baseTime = new Date(baseDateIso).getTime();
  const list: WeldRecord[] = [];
  for (let seq = 1; seq <= count; seq++) {
    const weldedAt = new Date(baseTime + seq * 7 * 60 * 1000).toISOString();
    const isCamera = seq % 3 !== 0;
    const isPending = !allPassed && seq > count - 3;
    const dev = Number((0.08 + ((seq * 7) % 14) * 0.01).toFixed(2));
    list.push({
      id: `w-${lwrBarId}-${String(seq).padStart(2, '0')}`,
      projectId,
      lwrBarId,
      weldCode: `MH-${lwrCodeShort}-${String(seq).padStart(2, '0')}`,
      sequenceNo: seq,
      sourceMode: isCamera ? 'CameraAi' : 'Manual',
      sourceYard25mId: sourceYardId,
      clampForceKn: 1265 + ((seq * 11) % 35),
      upsetDistanceMm: Number((14.1 + ((seq * 3) % 7) * 0.1).toFixed(1)),
      weldCurrentA: 38100 + ((seq * 130) % 900),
      weldDurationS: Number((108 + ((seq * 5) % 9)).toFixed(1)),
      thermalPeakC: isCamera ? Number((940 + ((seq * 17) % 65)).toFixed(1)) : null,
      surfaceRoughnessMm: isCamera ? Number((4.8 + ((seq * 3) % 9) * 0.15).toFixed(2)) : null,
      straightnessStatus: isPending ? 'Pending' : 'Pass',
      straightnessDevMm: isPending ? null : dev,
      ultrasonicStatus: isPending ? 'Pending' : 'Pass',
      inspectorName: isPending ? null : 'KS. Trần Quốc Hải',
      welderName: seq % 2 === 0 ? 'Nguyễn Văn Minh' : 'Lê Hoàng Nam',
      shiftName: seq <= 10 ? 'Ca 1 (06:00–14:00)' : 'Ca 2 (14:00–22:00)',
      weldedAt,
      inspectedAt: isPending ? null : new Date(baseTime + (seq * 7 + 4) * 60 * 1000).toISOString(),
    });
  }
  return list;
}

export function createSeedState(): AppSnapshot {
  const projectId = 'prj-hsr-bn-01';
  const projectUrbanId = 'prj-metro-03';

  const lwrBars: LwrBar[] = [
    {
      id: 'lwr-0001',
      projectId,
      identifier: 'LWR-500-2026-0001',
      lengthM: 500,
      expectedWelds: 19,
      status: 'Installed',
      yardLwrId: null,
      createdAt: '2026-12-02T06:00:00.000Z',
      completedAt: '2026-12-02T11:30:00.000Z',
    },
    {
      id: 'lwr-0002',
      projectId,
      identifier: 'LWR-500-2026-0002',
      lengthM: 500,
      expectedWelds: 19,
      status: 'Installed',
      yardLwrId: null,
      createdAt: '2026-12-03T06:00:00.000Z',
      completedAt: '2026-12-03T11:45:00.000Z',
    },
    {
      id: 'lwr-0003',
      projectId,
      identifier: 'LWR-500-2026-0003',
      lengthM: 500,
      expectedWelds: 19,
      status: 'Dispatched',
      yardLwrId: null,
      createdAt: '2026-12-04T06:15:00.000Z',
      completedAt: '2026-12-04T12:10:00.000Z',
    },
    {
      id: 'lwr-0004',
      projectId,
      identifier: 'LWR-500-2026-0004',
      lengthM: 500,
      expectedWelds: 19,
      status: 'StoredInYard',
      yardLwrId: 'yard-lwr-01',
      createdAt: '2026-12-05T06:30:00.000Z',
      completedAt: '2026-12-05T13:05:00.000Z',
    },
    {
      id: 'lwr-0005',
      projectId,
      identifier: 'LWR-500-2026-0005',
      lengthM: 500,
      expectedWelds: 19,
      status: 'Welding',
      yardLwrId: null,
      createdAt: '2026-12-06T07:00:00.000Z',
      completedAt: null,
    },
  ];

  const welds: WeldRecord[] = [
    ...generateWeldsForBar(projectId, 'lwr-0001', '0001', 19, true, 'yard-25m-01', '2026-12-02T06:10:00.000Z'),
    ...generateWeldsForBar(projectId, 'lwr-0002', '0002', 19, true, 'yard-25m-01', '2026-12-03T06:10:00.000Z'),
    ...generateWeldsForBar(projectId, 'lwr-0003', '0003', 19, true, 'yard-25m-01', '2026-12-04T06:20:00.000Z'),
    ...generateWeldsForBar(projectId, 'lwr-0004', '0004', 19, true, 'yard-25m-01', '2026-12-05T06:40:00.000Z'),
    ...generateWeldsForBar(projectId, 'lwr-0005', '0005', 16, false, 'yard-25m-01', '2026-12-06T07:10:00.000Z'),
  ];

  return {
    personnel: [],
    machines: [
      {
        id: 'mac-plant-k1000',
        code: 'NMHR-FBW-01',
        name: 'Nhà máy hàn ray cố định FBW GAAS-80/580',
        machineType: 'WeldingPlant',
        clampMechanism: 'Cố định — Kẹp nấm ray và đế ray (Head & Foot Clamp)',
        manufacturer: 'Schlatter / Plasser & Theurer',
        specNote: 'Dây chuyền cố định tốc độ cao, tự động mài tiếp xúc, mài thô & mài hoàn thiện',
      },
      {
        id: 'mac-plant-k922',
        code: 'NMHR-FBW-02',
        name: 'Nhà máy hàn ray cố định FBW K1000-HSR',
        machineType: 'WeldingPlant',
        clampMechanism: 'Cố định — Kẹp nấm ray và đế ray (Head & Foot Clamp)',
        manufacturer: 'KZESO / HSR Fixed Line',
        specNote: 'Chuyên dụng ray 60E1 / UIC60 cho đường sắt tốc độ cao 350 km/h',
      },
      {
        id: 'mac-mobile-ams100',
        code: 'FBW-DD-03',
        name: 'Máy hàn ray di động AMS-100',
        machineType: 'MobileFbw',
        clampMechanism: 'Di động — Kẹp bụng ray (Web Clamp)',
        manufacturer: 'Holland / APT',
        specNote: 'Hàn trực tiếp trên tuyến, không sử dụng module Nhà máy hàn ray',
      },
    ],
    projects: [
      {
        id: projectId,
        code: 'DSTDC-BN-01',
        name: 'Đường sắt tốc độ cao Bắc – Nam (Gói thầu Hà Nội – Vinh)',
        routeName: 'Tuyến chính ĐSTĐC Km 0+000 – Km 280+000',
        assignedMachineId: 'mac-plant-k1000',
        designRail25mQty: 1200,
        config: {
          projectId,
          yard25mCount: 3,
          yard25mBaseCount: 24,
          yard25mTiers: 11,
          yardLwrCount: 2,
          yardLwrBaseCount: 18,
          yardLwrTiers: 11,
          lwrLengthM: 500,
          thermalThresholdC: 850,
          roughnessThresholdMm: 4.0,
        },
      },
      {
        id: projectUrbanId,
        code: 'DSDT-HN-03',
        name: 'Đường sắt đô thị Hà Nội — Tuyến số 3 mở rộng',
        routeName: 'Đoạn Ga Hà Nội – Hoàng Mai',
        assignedMachineId: 'mac-mobile-ams100',
        designRail25mQty: 320,
        config: {
          projectId: projectUrbanId,
          yard25mCount: 1,
          yard25mBaseCount: 16,
          yard25mTiers: 8,
          yardLwrCount: 1,
          yardLwrBaseCount: 12,
          yardLwrTiers: 6,
          lwrLengthM: 250,
          thermalThresholdC: 850,
          roughnessThresholdMm: 4.0,
        },
      },
    ],
    yards25m: [
      {
        id: 'yard-25m-01',
        projectId,
        code: 'B25-01',
        name: 'Bãi ray 25m — Khu A (Đang cấp dây chuyền)',
        baseCount: 24,
        tiers: 11,
        currentCount: 146,
        totalReceived: 205,
        totalIssued: 59,
        isActiveFeeder: true,
      },
      {
        id: 'yard-25m-02',
        projectId,
        code: 'B25-02',
        name: 'Bãi ray 25m — Khu B (Dự trữ chính)',
        baseCount: 24,
        tiers: 11,
        currentCount: 192,
        totalReceived: 209,
        totalIssued: 17,
        isActiveFeeder: false,
      },
      {
        id: 'yard-25m-03',
        projectId,
        code: 'B25-03',
        name: 'Bãi ray 25m — Khu C (Tiếp nhận lô mới)',
        baseCount: 24,
        tiers: 11,
        currentCount: 84,
        totalReceived: 84,
        totalIssued: 0,
        isActiveFeeder: false,
      },
    ],
    yard25mMovements: [
      {
        id: 'mov-01',
        yardId: 'yard-25m-01',
        yardCode: 'B25-01',
        movementType: 'Inbound',
        quantity: 60,
        topTierAffected: 11,
        referenceNote: 'Nhập lô ray UIC60 đợt 4 (CO/CQ #VN-2026-412)',
        operatorName: 'Phạm Đức Anh',
        createdAt: '2026-12-05T07:30:00.000Z',
      },
      {
        id: 'mov-02',
        yardId: 'yard-25m-01',
        yardCode: 'B25-01',
        movementType: 'FeedToLine',
        quantity: 20,
        topTierAffected: 9,
        referenceNote: 'Cấp dây chuyền hàn thanh LWR-500-2026-0004 (20 thanh 25m)',
        operatorName: 'Nguyễn Văn Minh',
        createdAt: '2026-12-05T13:10:00.000Z',
      },
      {
        id: 'mov-03',
        yardId: 'yard-25m-03',
        yardCode: 'B25-03',
        movementType: 'Inbound',
        quantity: 84,
        topTierAffected: 4,
        referenceNote: 'Nhập lô ray 60E1 cảng Hải Phòng đợt 5',
        operatorName: 'Phạm Đức Anh',
        createdAt: '2026-12-06T06:20:00.000Z',
      },
    ],
    yardsLwr: [
      {
        id: 'yard-lwr-01',
        projectId,
        code: 'BLWR-01',
        name: 'Bãi ray dài LWR — Giá chứa số 1 (SECTION 3-3)',
        baseCount: 18,
        tiers: 11,
        currentCount: 28,
        totalReceived: 31,
        totalDispatched: 3,
      },
      {
        id: 'yard-lwr-02',
        projectId,
        code: 'BLWR-02',
        name: 'Bãi ray dài LWR — Giá chứa số 2 (Xuất đoàn tàu chở ray)',
        baseCount: 18,
        tiers: 11,
        currentCount: 14,
        totalReceived: 18,
        totalDispatched: 4,
      },
    ],
    lwrBars,
    welds,
    cameraAiLogs: [
      {
        id: 'cam-01',
        projectId,
        lwrBarId: 'lwr-0005',
        thermalPeakC: 968.4,
        baseRailTempC: 33.5,
        surfaceRoughnessMm: 5.35,
        thermalMatched: true,
        roughnessMatched: true,
        accepted: true,
        reason: 'Đạt đồng thời 2 điều kiện (Nhiệt phát ra + Hình ảnh gồ ghề mối hàn) — Đã tự động ghi nhật ký hàn',
        createdWeldCode: 'MH-0005-16',
        timestamp: '2026-12-06T09:02:00.000Z',
      },
      {
        id: 'cam-02',
        projectId,
        lwrBarId: 'lwr-0005',
        thermalPeakC: 912.0,
        baseRailTempC: 34.0,
        surfaceRoughnessMm: 1.8,
        thermalMatched: true,
        roughnessMatched: false,
        accepted: false,
        reason: 'Đạt ngưỡng nhiệt (912°C) nhưng độ gồ ghề (1.8mm < 4.0mm) chưa đạt',
        createdWeldCode: null,
        timestamp: '2026-12-06T08:54:00.000Z',
      },
    ],
    installations: [
      {
        id: 'inst-01',
        projectId,
        lwrBarId: 'lwr-0001',
        lwrIdentifier: 'LWR-500-2026-0001',
        trackLine: 'Tuyến chính 1 (Chiều Bắc → Nam)',
        railSide: 'Left',
        startChainageM: 12000,
        lengthM: 500,
        endChainageM: 12500,
        installedBy: 'Đội lắp ray số 01 — KS. Đỗ Mạnh Hùng',
        installedAt: '2026-12-04T15:20:00.000Z',
      },
      {
        id: 'inst-02',
        projectId,
        lwrBarId: 'lwr-0002',
        lwrIdentifier: 'LWR-500-2026-0002',
        trackLine: 'Tuyến chính 1 (Chiều Bắc → Nam)',
        railSide: 'Right',
        startChainageM: 12000,
        lengthM: 500,
        endChainageM: 12500,
        installedBy: 'Đội lắp ray số 01 — KS. Đỗ Mạnh Hùng',
        installedAt: '2026-12-05T10:15:00.000Z',
      },
    ],
  };
}

let cachedState: AppSnapshot | null = null;

export function getState(): AppSnapshot {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const storedState = JSON.parse(raw) as AppSnapshot;
      cachedState = { ...storedState, personnel: storedState.personnel ?? [] };
      return cachedState;
    }
  } catch {
    // Fall back to fresh seed state
  }
  cachedState = createSeedState();
  saveState(cachedState);
  return cachedState;
}

export function saveState(state: AppSnapshot): void {
  cachedState = state;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function resetState(): AppSnapshot {
  const fresh = createSeedState();
  saveState(fresh);
  return fresh;
}
