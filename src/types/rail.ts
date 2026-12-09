export type MachineType = 'WeldingPlant' | 'MobileFbw';
export type WeldSource = 'Manual' | 'CameraAi';
export type CheckStatus = 'Pending' | 'Pass' | 'Fail';
export type LwrStatus = 'Welding' | 'PendingQc' | 'StoredInYard' | 'Dispatched' | 'Installed';
export type RailSide = 'Left' | 'Right';

export interface WeldingMachine {
  id: string;
  code: string;
  name: string;
  machineType: MachineType;
  clampMechanism: string;
  manufacturer: string;
  specNote: string;
}

export interface PlantConfig {
  projectId: string;
  yard25mCount: number;
  yard25mBaseCount: number;
  yard25mTiers: number;
  yardLwrCount: number;
  yardLwrBaseCount: number;
  yardLwrTiers: number;
  lwrLengthM: number;
  thermalThresholdC: number;
  roughnessThresholdMm: number;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  routeName: string;
  assignedMachineId: string;
  designRail25mQty: number;
  config: PlantConfig;
}

export interface Yard25m {
  id: string;
  projectId: string;
  code: string;
  name: string;
  baseCount: number;
  tiers: number;
  currentCount: number;
  totalReceived: number;
  totalIssued: number;
  isActiveFeeder: boolean;
}

export interface Yard25mMovement {
  id: string;
  yardId: string;
  yardCode: string;
  movementType: 'Inbound' | 'FeedToLine';
  quantity: number;
  topTierAffected: number;
  referenceNote: string;
  operatorName: string;
  createdAt: string;
}

export interface YardLwr {
  id: string;
  projectId: string;
  code: string;
  name: string;
  baseCount: number;
  tiers: number;
  currentCount: number;
  totalReceived: number;
  totalDispatched: number;
}

export interface LwrBar {
  id: string;
  projectId: string;
  identifier: string;
  lengthM: number;
  expectedWelds: number;
  status: LwrStatus;
  yardLwrId: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface WeldRecord {
  id: string;
  projectId: string;
  lwrBarId: string;
  weldCode: string;
  sequenceNo: number;
  sourceMode: WeldSource;
  sourceYard25mId: string | null;
  clampForceKn: number;
  upsetDistanceMm: number;
  weldCurrentA: number;
  weldDurationS: number;
  thermalPeakC: number | null;
  surfaceRoughnessMm: number | null;
  straightnessStatus: CheckStatus;
  straightnessDevMm: number | null;
  ultrasonicStatus: CheckStatus;
  inspectorName: string | null;
  welderName: string;
  shiftName: string;
  weldedAt: string;
  inspectedAt: string | null;
}

export interface CameraAiLog {
  id: string;
  projectId: string;
  lwrBarId: string;
  thermalPeakC: number;
  baseRailTempC: number;
  surfaceRoughnessMm: number;
  thermalMatched: boolean;
  roughnessMatched: boolean;
  accepted: boolean;
  reason: string;
  createdWeldCode: string | null;
  timestamp: string;
}

export interface InstallationRecord {
  id: string;
  projectId: string;
  lwrBarId: string;
  lwrIdentifier: string;
  trackLine: string;
  railSide: RailSide;
  startChainageM: number;
  lengthM: number;
  endChainageM: number;
  installedBy: string;
  installedAt: string;
}

export interface PersonnelInput {
  employeeCode: string;
  fullName: string;
  role: string;
}

export interface PersonnelRecord extends PersonnelInput {
  id: string;
  projectId: string;
}

export interface AppSnapshot {
  personnel: PersonnelRecord[];
  machines: WeldingMachine[];
  projects: Project[];
  yards25m: Yard25m[];
  yard25mMovements: Yard25mMovement[];
  yardsLwr: YardLwr[];
  lwrBars: LwrBar[];
  welds: WeldRecord[];
  cameraAiLogs: CameraAiLog[];
  installations: InstallationRecord[];
}

export interface RustProjectFile {
  path: string;
  language: string;
  lines: number;
  bytes: number;
  content: string;
}

/** Tổng sức chứa bãi chứa xếp hình thang cân (lớp trên = lớp dưới - 1) */
export function calculateYardCapacity(baseCount: number, tiers: number): number {
  const safeTiers = Math.min(Math.max(1, tiers), Math.max(1, baseCount));
  return Math.floor((safeTiers * (2 * baseCount - safeTiers + 1)) / 2);
}

/** Số thanh ray mỗi tầng (index 0 = tầng 1 dưới cùng) */
export function getTierCapacities(baseCount: number, tiers: number): number[] {
  const safeTiers = Math.min(Math.max(1, tiers), Math.max(1, baseCount));
  return Array.from({ length: safeTiers }, (_, k) => baseCount - k);
}

/** Tầng trên cùng hiện đang có ray (dùng cho quy trình lấy ray LIFO từ trên xuống) */
export function getCurrentTopTier(currentCount: number, baseCount: number, tiers: number): number {
  if (currentCount <= 0) return 0;
  let remaining = currentCount;
  const caps = getTierCapacities(baseCount, tiers);
  for (let i = 0; i < caps.length; i++) {
    if (remaining <= caps[i]) return i + 1;
    remaining -= caps[i];
  }
  return caps.length;
}

/** Công thức Mục 5 PDF: Số mối hàn trên 1 thanh LWR: n = L / 25 - 1 */
export function weldsPerLwr(lengthM: number): number {
  return Math.max(1, Math.floor(lengthM / 25) - 1);
}

/** Định dạng lý trình đường sắt VN: 12500 -> Km 12+500 */
export function formatChainage(meters: number): string {
  const km = Math.floor(meters / 1000);
  const rem = Math.round(meters - km * 1000);
  return `Km ${km}+${String(rem).padStart(3, '0')}`;
}

export function hasChainageOverlap(
  startA: number,
  endA: number,
  existing: Array<{ startChainageM: number; endChainageM: number }>
): boolean {
  return existing.some((seg) => startA < seg.endChainageM && seg.startChainageM < endA);
}

export function evaluateCameraAiDualCondition(
  thermalPeakC: number,
  surfaceRoughnessMm: number,
  thermalThresholdC: number,
  roughnessThresholdMm: number
) {
  const thermalMatched = thermalPeakC >= thermalThresholdC;
  const roughnessMatched = surfaceRoughnessMm >= roughnessThresholdMm;
  const accepted = thermalMatched && roughnessMatched;

  let reason = '';
  if (accepted) {
    reason = 'Đạt đồng thời 2 điều kiện (Nhiệt phát ra + Hình ảnh gồ ghề mối hàn) — Đã tự động ghi nhật ký hàn';
  } else if (thermalMatched && !roughnessMatched) {
    reason = `Đạt ngưỡng nhiệt (${thermalPeakC.toFixed(0)}°C) nhưng độ gồ ghề (${surfaceRoughnessMm.toFixed(1)}mm < ${roughnessThresholdMm.toFixed(1)}mm) chưa đạt`;
  } else if (!thermalMatched && roughnessMatched) {
    reason = `Phát hiện gồ ghề (${surfaceRoughnessMm.toFixed(1)}mm) nhưng nhiệt phát ra (${thermalPeakC.toFixed(0)}°C < ${thermalThresholdC.toFixed(0)}°C) chưa đạt`;
  } else {
    reason = 'Ray cơ bản đi qua — Không có tín hiệu nhiệt và độ gồ ghề mối hàn';
  }

  return { thermalMatched, roughnessMatched, accepted, reason };
}
