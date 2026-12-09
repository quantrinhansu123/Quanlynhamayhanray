import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  calculateYardCapacity,
  evaluateCameraAiDualCondition,
  getCurrentTopTier,
  hasChainageOverlap,
  weldsPerLwr,
} from './src/types/rail.ts';
import type {
  CheckStatus,
  RailSide,
  RustProjectFile,
  WeldRecord,
} from './src/types/rail.ts';
import { getState, resetState, saveState } from './server/store.ts';
import { buildZipArchive } from './server/zipBuilder.ts';
import { PROJECT_FOLDERS } from './src/projectFolders.ts';

const RUST_PROJECT_DIR = path.resolve(process.cwd(), 'rust-rail-welding');

function collectRustFiles(dir: string, baseDir: string): RustProjectFile[] {
  const results: RustProjectFile[] = [];
  if (!fs.existsSync(dir)) return results;

  const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results.push(...collectRustFiles(fullPath, baseDir));
    } else {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const content = fs.readFileSync(fullPath, 'utf8');
      const ext = path.extname(item.name).toLowerCase();
      const language =
        ext === '.rs'
          ? 'rust'
          : ext === '.toml'
            ? 'toml'
            : ext === '.sql'
              ? 'sql'
              : ext === '.md'
                ? 'markdown'
                : 'text';
      results.push({
        path: relPath,
        language,
        lines: content.split('\n').length,
        bytes: Buffer.byteLength(content, 'utf8'),
        content,
      });
    }
  }
  return results;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/project-folder', async (req, res) => {
    const parts = typeof req.query.folder === 'string' ? req.query.folder.split('/') : [];
    if (!PROJECT_FOLDERS.some((name) => name === parts[0]) ||
        parts.some((part) => !part || part.startsWith('.') || /[\\:\x00]/.test(part))) {
      res.sendStatus(404);
      return;
    }

    try {
      let directory = process.cwd();
      for (const part of parts) {
        directory = path.join(directory, part);
        if (!(await fs.promises.lstat(directory)).isDirectory()) {
          res.sendStatus(404);
          return;
        }
      }

      const entries = await fs.promises.readdir(directory, { withFileTypes: true });
      res.json(entries
        .filter((entry) => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isFile()))
        .map((entry) => ({ name: entry.name, isDirectory: entry.isDirectory() }))
        .sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name)));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      res.sendStatus(code === 'ENOENT' || code === 'ENOTDIR' ? 404 : 500);
    }
  });

  // 1. Lấy toàn bộ trạng thái hệ thống
  app.get('/api/state', (_req, res) => {
    res.json(getState());
  });

  app.post('/api/projects/:projectId/personnel', (req, res) => {
    const state = getState();
    const projectId = req.params.projectId;
    if (!state.projects.some((project) => project.id === projectId)) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const { employeeCode, fullName, role } = req.body ?? {};
    if (
      typeof employeeCode !== 'string' || !employeeCode.trim() || employeeCode.trim().length > 30 ||
      typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 120 ||
      typeof role !== 'string' || !role.trim() || role.trim().length > 100
    ) {
      res.status(400).json({ error: 'Vui lòng nhập mã nhân sự, họ tên và chức vụ hợp lệ.' });
      return;
    }

    const code = employeeCode.trim().toUpperCase();
    if (state.personnel.some((person) => person.projectId === projectId && person.employeeCode === code)) {
      res.status(409).json({ error: 'Mã nhân sự đã tồn tại trong dự án.' });
      return;
    }

    const person = {
      id: uid('staff'),
      projectId,
      employeeCode: code,
      fullName: fullName.trim(),
      role: role.trim(),
    };
    const updatedState = { ...state, personnel: [...state.personnel, person] };
    saveState(updatedState);
    res.status(201).json({ person, state: updatedState });
  });

  // Reset dữ liệu mẫu
  app.post('/api/state/reset', (_req, res) => {
    res.json(resetState());
  });

  // 2. Gán máy hàn cho dự án (Mục 4 PDF: Gán "Nhà máy hàn ray" -> tự động kích hoạt module)
  app.post('/api/projects/:projectId/assign-machine', (req, res) => {
    const state = getState();
    const project = state.projects.find((p) => p.id === req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án' });
      return;
    }
    const { machineId } = req.body as { machineId?: string };
    const machine = state.machines.find((m) => m.id === machineId);
    if (!machine) {
      res.status(404).json({ error: 'Không tìm thấy máy hàn' });
      return;
    }
    project.assignedMachineId = machine.id;
    saveState(state);
    res.json({
      project,
      plantModuleEnabled: machine.machineType === 'WeldingPlant',
      state,
    });
  });

  // 3. Cập nhật cấu hình thông số Nhà máy hàn ray (Mục 5 PDF)
  app.put('/api/projects/:projectId/config', (req, res) => {
    const state = getState();
    const project = state.projects.find((p) => p.id === req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án' });
      return;
    }
    const body = req.body as Partial<typeof project.config> & { designRail25mQty?: number };
    const lwrLengthM = Number(body.lwrLengthM ?? project.config.lwrLengthM);
    if (lwrLengthM < 250 || lwrLengthM > 500 || lwrLengthM % 25 !== 0) {
      res.status(400).json({ error: 'Chiều dài LWR phải từ 250m đến 500m và chia hết cho 25m' });
      return;
    }
    const yard25mBaseCount = Math.max(5, Math.min(120, Number(body.yard25mBaseCount ?? project.config.yard25mBaseCount)));
    const yard25mTiers = Math.max(1, Math.min(yard25mBaseCount, Number(body.yard25mTiers ?? project.config.yard25mTiers)));
    const yard25mCount = Math.max(1, Math.min(8, Number(body.yard25mCount ?? project.config.yard25mCount)));

    const yardLwrBaseCount = Math.max(5, Math.min(120, Number(body.yardLwrBaseCount ?? project.config.yardLwrBaseCount)));
    const yardLwrTiers = Math.max(1, Math.min(yardLwrBaseCount, Number(body.yardLwrTiers ?? project.config.yardLwrTiers)));
    const yardLwrCount = Math.max(1, Math.min(6, Number(body.yardLwrCount ?? project.config.yardLwrCount)));

    project.config = {
      ...project.config,
      yard25mCount,
      yard25mBaseCount,
      yard25mTiers,
      yardLwrCount,
      yardLwrBaseCount,
      yardLwrTiers,
      lwrLengthM,
      thermalThresholdC: Number(body.thermalThresholdC ?? project.config.thermalThresholdC),
      roughnessThresholdMm: Number(body.roughnessThresholdMm ?? project.config.roughnessThresholdMm),
    };
    if (typeof body.designRail25mQty === 'number' && body.designRail25mQty > 0) {
      project.designRail25mQty = Math.round(body.designRail25mQty);
    }

    // Đồng bộ cấu hình bãi 25m của dự án
    const existing25 = state.yards25m.filter((y) => y.projectId === project.id);
    for (const y of existing25) {
      y.baseCount = yard25mBaseCount;
      y.tiers = yard25mTiers;
      const cap = calculateYardCapacity(yard25mBaseCount, yard25mTiers);
      if (y.currentCount > cap) y.currentCount = cap;
    }
    while (state.yards25m.filter((y) => y.projectId === project.id).length < yard25mCount) {
      const idx = state.yards25m.filter((y) => y.projectId === project.id).length + 1;
      state.yards25m.push({
        id: uid('yard-25m'),
        projectId: project.id,
        code: `B25-${String(idx).padStart(2, '0')}`,
        name: `Bãi ray 25m — Khu ${String.fromCharCode(64 + idx)}`,
        baseCount: yard25mBaseCount,
        tiers: yard25mTiers,
        currentCount: 0,
        totalReceived: 0,
        totalIssued: 0,
        isActiveFeeder: idx === 1,
      });
    }
    // Nếu giảm số bãi, chỉ xóa bãi cuối nếu trống hoặc cắt về đúng số lượng
    const project25Ids = state.yards25m.filter((y) => y.projectId === project.id).map((y) => y.id);
    if (project25Ids.length > yard25mCount) {
      const toRemove = new Set(project25Ids.slice(yard25mCount));
      state.yards25m = state.yards25m.filter((y) => !toRemove.has(y.id));
    }

    // Đồng bộ bãi LWR
    const existingLwr = state.yardsLwr.filter((y) => y.projectId === project.id);
    for (const y of existingLwr) {
      y.baseCount = yardLwrBaseCount;
      y.tiers = yardLwrTiers;
      const cap = calculateYardCapacity(yardLwrBaseCount, yardLwrTiers);
      if (y.currentCount > cap) y.currentCount = cap;
    }
    while (state.yardsLwr.filter((y) => y.projectId === project.id).length < yardLwrCount) {
      const idx = state.yardsLwr.filter((y) => y.projectId === project.id).length + 1;
      state.yardsLwr.push({
        id: uid('yard-lwr'),
        projectId: project.id,
        code: `BLWR-${String(idx).padStart(2, '0')}`,
        name: `Bãi ray dài LWR — Giá chứa số ${idx}`,
        baseCount: yardLwrBaseCount,
        tiers: yardLwrTiers,
        currentCount: 0,
        totalReceived: 0,
        totalDispatched: 0,
      });
    }
    const projectLwrIds = state.yardsLwr.filter((y) => y.projectId === project.id).map((y) => y.id);
    if (projectLwrIds.length > yardLwrCount) {
      const toRemove = new Set(projectLwrIds.slice(yardLwrCount));
      state.yardsLwr = state.yardsLwr.filter((y) => !toRemove.has(y.id));
    }

    saveState(state);
    res.json({ state });
  });

  // 4. Đặt bãi ray 25m đang cấp dây chuyền
  app.post('/api/yards-25m/:yardId/set-feeder', (req, res) => {
    const state = getState();
    const target = state.yards25m.find((y) => y.id === req.params.yardId);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy bãi ray 25m' });
      return;
    }
    for (const y of state.yards25m) {
      if (y.projectId === target.projectId) {
        y.isActiveFeeder = y.id === target.id;
      }
    }
    saveState(state);
    res.json({ state });
  });

  // 5. Nhập / Xuất bãi ray 25m (LIFO theo tầng trên cùng)
  app.post('/api/yards-25m/:yardId/movement', (req, res) => {
    const state = getState();
    const yard = state.yards25m.find((y) => y.id === req.params.yardId);
    if (!yard) {
      res.status(404).json({ error: 'Không tìm thấy bãi ray 25m' });
      return;
    }
    const { movementType, quantity, referenceNote, operatorName } = req.body as {
      movementType: 'Inbound' | 'FeedToLine';
      quantity: number;
      referenceNote: string;
      operatorName: string;
    };
    const qty = Math.round(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Số lượng thanh ray phải lớn hơn 0' });
      return;
    }
    const capacity = calculateYardCapacity(yard.baseCount, yard.tiers);
    let topTier = 1;
    if (movementType === 'Inbound') {
      if (yard.currentCount + qty > capacity) {
        res.status(409).json({
          error: `Vượt sức chứa bãi ${yard.code} (còn trống ${capacity - yard.currentCount} thanh / tổng ${capacity})`,
        });
        return;
      }
      yard.currentCount += qty;
      yard.totalReceived += qty;
      topTier = getCurrentTopTier(yard.currentCount, yard.baseCount, yard.tiers);
    } else {
      if (qty > yard.currentCount) {
        res.status(409).json({
          error: `Bãi ${yard.code} chỉ còn ${yard.currentCount} thanh ray 25m, không đủ cấp ${qty} thanh`,
        });
        return;
      }
      topTier = getCurrentTopTier(yard.currentCount, yard.baseCount, yard.tiers);
      yard.currentCount -= qty;
      yard.totalIssued += qty;
    }

    state.yard25mMovements.unshift({
      id: uid('mov'),
      yardId: yard.id,
      yardCode: yard.code,
      movementType,
      quantity: qty,
      topTierAffected: topTier,
      referenceNote: referenceNote?.trim() || (movementType === 'Inbound' ? 'Nhập bãi ray 25m' : 'Cấp dây chuyền hàn FBW'),
      operatorName: operatorName?.trim() || 'Vận hành bãi',
      createdAt: new Date().toISOString(),
    });

    saveState(state);
    res.json({ state });
  });

  // 6. Tạo thanh LWR mới trên dây chuyền
  app.post('/api/lwr', (req, res) => {
    const state = getState();
    const { projectId, lengthM, customIdentifier } = req.body as {
      projectId: string;
      lengthM?: number;
      customIdentifier?: string;
    };
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án' });
      return;
    }
    const len = Number(lengthM ?? project.config.lwrLengthM);
    if (len < 250 || len > 500 || len % 25 !== 0) {
      res.status(400).json({ error: 'Chiều dài LWR phải từ 250m–500m (bội số 25m)' });
      return;
    }
    const existingCount = state.lwrBars.filter((b) => b.projectId === projectId).length + 1;
    const identifier =
      customIdentifier?.trim() ||
      `LWR-${len}-2026-${String(existingCount).padStart(4, '0')}`;

    if (state.lwrBars.some((b) => b.identifier === identifier)) {
      res.status(409).json({ error: `Số nhận diện ${identifier} đã tồn tại` });
      return;
    }

    const newBar = {
      id: uid('lwr'),
      projectId,
      identifier,
      lengthM: len,
      expectedWelds: weldsPerLwr(len),
      status: 'Welding' as const,
      yardLwrId: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    state.lwrBars.push(newBar);
    saveState(state);
    res.json({ lwrBar: newBar, state });
  });

  // Helper tạo mối hàn (dùng chung cho Thủ công & Camera AI)
  function createWeldInternal(params: {
    projectId: string;
    lwrBarId: string;
    sourceMode: 'Manual' | 'CameraAi';
    sourceYard25mId: string | null;
    autoDeduct25m: boolean;
    clampForceKn: number;
    upsetDistanceMm: number;
    weldCurrentA: number;
    weldDurationS: number;
    thermalPeakC: number | null;
    surfaceRoughnessMm: number | null;
    welderName: string;
    shiftName: string;
  }): { error?: string; status?: number; weld?: WeldRecord } {
    const state = getState();
    const lwr = state.lwrBars.find((b) => b.id === params.lwrBarId);
    if (!lwr) return { error: 'Không tìm thấy thanh LWR', status: 404 };

    const barWelds = state.welds.filter((w) => w.lwrBarId === lwr.id);
    const nextSeq = barWelds.length + 1;
    if (nextSeq > lwr.expectedWelds) {
      return {
        error: `Thanh ${lwr.identifier} đã đủ ${lwr.expectedWelds} mối hàn`,
        status: 409,
      };
    }

    // Tự động trừ ray 25m từ bãi đang cấp nếu bật
    if (params.autoDeduct25m && params.sourceYard25mId) {
      const yard = state.yards25m.find((y) => y.id === params.sourceYard25mId);
      if (yard) {
        // Mối hàn đầu tiên của 1 thanh LWR tiêu thụ 2 thanh ray 25m; các mối sau tiêu thụ thêm 1 thanh 25m
        const needed = nextSeq === 1 ? 2 : 1;
        if (yard.currentCount >= needed) {
          const topTier = getCurrentTopTier(yard.currentCount, yard.baseCount, yard.tiers);
          yard.currentCount -= needed;
          yard.totalIssued += needed;
          state.yard25mMovements.unshift({
            id: uid('mov'),
            yardId: yard.id,
            yardCode: yard.code,
            movementType: 'FeedToLine',
            quantity: needed,
            topTierAffected: topTier,
            referenceNote: `Tự động cấp cho mối #${nextSeq} thanh ${lwr.identifier}`,
            operatorName: params.welderName,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    const shortId = lwr.identifier.split('-').pop() || lwr.identifier;
    const weld: WeldRecord = {
      id: uid('w'),
      projectId: params.projectId,
      lwrBarId: lwr.id,
      weldCode: `MH-${shortId}-${String(nextSeq).padStart(2, '0')}`,
      sequenceNo: nextSeq,
      sourceMode: params.sourceMode,
      sourceYard25mId: params.sourceYard25mId,
      clampForceKn: params.clampForceKn,
      upsetDistanceMm: params.upsetDistanceMm,
      weldCurrentA: params.weldCurrentA,
      weldDurationS: params.weldDurationS,
      thermalPeakC: params.thermalPeakC,
      surfaceRoughnessMm: params.surfaceRoughnessMm,
      straightnessStatus: 'Pending',
      straightnessDevMm: null,
      ultrasonicStatus: 'Pending',
      inspectorName: null,
      welderName: params.welderName,
      shiftName: params.shiftName,
      weldedAt: new Date().toISOString(),
      inspectedAt: null,
    };

    state.welds.unshift(weld);
    if (nextSeq === lwr.expectedWelds) {
      lwr.status = 'PendingQc';
    }
    saveState(state);
    return { weld };
  }

  // 7. Ghi nhật ký hàn thủ công
  app.post('/api/welds/manual', (req, res) => {
    const body = req.body as {
      projectId: string;
      lwrBarId: string;
      sourceYard25mId?: string | null;
      autoDeduct25m?: boolean;
      clampForceKn: number;
      upsetDistanceMm: number;
      weldCurrentA: number;
      weldDurationS: number;
      welderName: string;
      shiftName: string;
    };
    const result = createWeldInternal({
      projectId: body.projectId,
      lwrBarId: body.lwrBarId,
      sourceMode: 'Manual',
      sourceYard25mId: body.sourceYard25mId ?? null,
      autoDeduct25m: body.autoDeduct25m !== false,
      clampForceKn: Number(body.clampForceKn) || 1280,
      upsetDistanceMm: Number(body.upsetDistanceMm) || 14.5,
      weldCurrentA: Number(body.weldCurrentA) || 38400,
      weldDurationS: Number(body.weldDurationS) || 110,
      thermalPeakC: null,
      surfaceRoughnessMm: null,
      welderName: body.welderName?.trim() || 'Nguyễn Văn Minh',
      shiftName: body.shiftName?.trim() || 'Ca 1 (06:00–14:00)',
    });

    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.json({ weld: result.weld, state: getState() });
  });

  // 8. Nhận diện tự động theo thời gian thực qua Camera AI (2 điều kiện: Nhiệt + Gồ ghề)
  app.post('/api/welds/camera-ai', (req, res) => {
    const state = getState();
    const body = req.body as {
      projectId: string;
      lwrBarId: string;
      sourceYard25mId?: string | null;
      thermalPeakC: number;
      baseRailTempC?: number;
      surfaceRoughnessMm: number;
      clampForceKn?: number;
      upsetDistanceMm?: number;
      weldCurrentA?: number;
      weldDurationS?: number;
      welderName?: string;
      shiftName?: string;
    };
    const project = state.projects.find((p) => p.id === body.projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án' });
      return;
    }

    const decision = evaluateCameraAiDualCondition(
      Number(body.thermalPeakC),
      Number(body.surfaceRoughnessMm),
      project.config.thermalThresholdC,
      project.config.roughnessThresholdMm
    );

    let createdWeld: WeldRecord | undefined;
    let errorMsg: string | undefined;

    if (decision.accepted) {
      const created = createWeldInternal({
        projectId: body.projectId,
        lwrBarId: body.lwrBarId,
        sourceMode: 'CameraAi',
        sourceYard25mId: body.sourceYard25mId ?? null,
        autoDeduct25m: true,
        clampForceKn: Number(body.clampForceKn) || 1285,
        upsetDistanceMm: Number(body.upsetDistanceMm) || 14.4,
        weldCurrentA: Number(body.weldCurrentA) || 38550,
        weldDurationS: Number(body.weldDurationS) || 111,
        thermalPeakC: Number(body.thermalPeakC),
        surfaceRoughnessMm: Number(body.surfaceRoughnessMm),
        welderName: body.welderName?.trim() || 'Camera AI Tự động',
        shiftName: body.shiftName?.trim() || 'Ca 1 (06:00–14:00)',
      });
      if (created.error) {
        errorMsg = created.error;
      } else {
        createdWeld = created.weld;
      }
    }

    state.cameraAiLogs.unshift({
      id: uid('cam'),
      projectId: body.projectId,
      lwrBarId: body.lwrBarId,
      thermalPeakC: Number(body.thermalPeakC),
      baseRailTempC: Number(body.baseRailTempC ?? 34),
      surfaceRoughnessMm: Number(body.surfaceRoughnessMm),
      thermalMatched: decision.thermalMatched,
      roughnessMatched: decision.roughnessMatched,
      accepted: decision.accepted && !errorMsg,
      reason: errorMsg ? `${decision.reason} — Lỗi: ${errorMsg}` : decision.reason,
      createdWeldCode: createdWeld?.weldCode ?? null,
      timestamp: new Date().toISOString(),
    });
    if (state.cameraAiLogs.length > 40) {
      state.cameraAiLogs = state.cameraAiLogs.slice(0, 40);
    }
    saveState(state);

    res.json({
      decision,
      weld: createdWeld ?? null,
      error: errorMsg ?? null,
      state,
    });
  });

  // 9. Nghiệm thu mối hàn trên màn hình iPad (Độ thẳng + Siêu âm)
  app.patch('/api/welds/:weldId/inspection', (req, res) => {
    const state = getState();
    const weld = state.welds.find((w) => w.id === req.params.weldId);
    if (!weld) {
      res.status(404).json({ error: 'Không tìm thấy mối hàn' });
      return;
    }
    const { straightnessStatus, straightnessDevMm, ultrasonicStatus, inspectorName } = req.body as {
      straightnessStatus?: CheckStatus;
      straightnessDevMm?: number | null;
      ultrasonicStatus?: CheckStatus;
      inspectorName?: string;
    };

    if (straightnessStatus) weld.straightnessStatus = straightnessStatus;
    if (straightnessDevMm !== undefined) weld.straightnessDevMm = straightnessDevMm;
    if (ultrasonicStatus) weld.ultrasonicStatus = ultrasonicStatus;
    weld.inspectorName = inspectorName?.trim() || weld.inspectorName || 'KS. Trần Quốc Hải';
    weld.inspectedAt = new Date().toISOString();

    saveState(state);
    res.json({ weld, state });
  });

  // 10. Chuyển thanh LWR vào bãi chứa / Xuất tàu ra tuyến
  app.post('/api/lwr/:lwrId/transfer', (req, res) => {
    const state = getState();
    const bar = state.lwrBars.find((b) => b.id === req.params.lwrId);
    if (!bar) {
      res.status(404).json({ error: 'Không tìm thấy thanh LWR' });
      return;
    }
    const { action, yardLwrId } = req.body as {
      action: 'StoreInYard' | 'Dispatch';
      yardLwrId?: string;
    };

    if (action === 'StoreInYard') {
      const barWelds = state.welds.filter((w) => w.lwrBarId === bar.id);
      const passedCount = barWelds.filter(
        (w) => w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass'
      ).length;
      if (passedCount < bar.expectedWelds) {
        res.status(409).json({
          error: `Thanh ${bar.identifier} mới đạt ${passedCount}/${bar.expectedWelds} mối hàn. Cần hoàn tất nghiệm thu trước khi nhập bãi LWR.`,
        });
        return;
      }
      const yard = state.yardsLwr.find((y) => y.id === yardLwrId);
      if (!yard) {
        res.status(404).json({ error: 'Không tìm thấy bãi chứa ray dài LWR' });
        return;
      }
      const cap = calculateYardCapacity(yard.baseCount, yard.tiers);
      if (yard.currentCount >= cap) {
        res.status(409).json({ error: `Bãi ${yard.code} đã đầy sức chứa (${cap} thanh)` });
        return;
      }
      yard.currentCount += 1;
      yard.totalReceived += 1;
      bar.status = 'StoredInYard';
      bar.yardLwrId = yard.id;
      bar.completedAt = bar.completedAt || new Date().toISOString();
    } else if (action === 'Dispatch') {
      if (bar.status !== 'StoredInYard') {
        res.status(409).json({ error: 'Chỉ có thể xuất tuyến các thanh LWR đang lưu tại bãi' });
        return;
      }
      if (bar.yardLwrId) {
        const yard = state.yardsLwr.find((y) => y.id === bar.yardLwrId);
        if (yard && yard.currentCount > 0) {
          yard.currentCount -= 1;
          yard.totalDispatched += 1;
        }
      }
      bar.status = 'Dispatched';
      bar.yardLwrId = null;
    }

    saveState(state);
    res.json({ bar, state });
  });

  // 11. Quản lý lắp đặt: đặt lý trình đầu + chiều dài từng thanh LWR
  app.post('/api/installations', (req, res) => {
    const state = getState();
    const { projectId, lwrBarId, trackLine, railSide, startChainageM, installedBy } = req.body as {
      projectId: string;
      lwrBarId: string;
      trackLine: string;
      railSide: RailSide;
      startChainageM: number;
      installedBy: string;
    };

    const bar = state.lwrBars.find((b) => b.id === lwrBarId);
    if (!bar) {
      res.status(404).json({ error: 'Không tìm thấy thanh LWR' });
      return;
    }
    if (bar.status !== 'Dispatched' && bar.status !== 'StoredInYard') {
      res.status(409).json({ error: 'Thanh LWR chưa sẵn sàng để lắp đặt ra tuyến' });
      return;
    }

    const startM = Number(startChainageM);
    if (!Number.isFinite(startM) || startM < 0) {
      res.status(400).json({ error: 'Lý trình đầu không hợp lệ' });
      return;
    }
    const endM = startM + bar.lengthM;
    const sameTrack = state.installations.filter(
      (i) => i.projectId === projectId && i.trackLine === trackLine && i.railSide === railSide
    );
    if (hasChainageOverlap(startM, endM, sameTrack)) {
      res.status(409).json({
        error: 'Lý trình bị chồng lấn với một thanh LWR khác đã lắp trên cùng làn ray!',
      });
      return;
    }

    // Nếu thanh vẫn đang trong bãi thì tự động xuất bãi
    if (bar.status === 'StoredInYard' && bar.yardLwrId) {
      const yard = state.yardsLwr.find((y) => y.id === bar.yardLwrId);
      if (yard && yard.currentCount > 0) {
        yard.currentCount -= 1;
        yard.totalDispatched += 1;
      }
      bar.yardLwrId = null;
    }

    const record = {
      id: uid('inst'),
      projectId,
      lwrBarId: bar.id,
      lwrIdentifier: bar.identifier,
      trackLine: trackLine.trim() || 'Tuyến chính 1 (Chiều Bắc → Nam)',
      railSide,
      startChainageM: startM,
      lengthM: bar.lengthM,
      endChainageM: endM,
      installedBy: installedBy?.trim() || 'Đội lắp ray số 01',
      installedAt: new Date().toISOString(),
    };

    state.installations.push(record);
    bar.status = 'Installed';
    saveState(state);
    res.json({ installation: record, state });
  });

  // 12. API đọc mã nguồn dự án Rust thật trên đĩa
  app.get('/api/rust-project/files', (_req, res) => {
    const files = collectRustFiles(RUST_PROJECT_DIR, RUST_PROJECT_DIR);
    res.json({
      projectName: 'rust-rail-welding',
      fileCount: files.length,
      totalLines: files.reduce((acc, f) => acc + f.lines, 0),
      files,
    });
  });

  // 13. API tải toàn bộ dự án Rust dạng ZIP chuẩn
  app.get('/api/rust-project/download-zip', (_req, res) => {
    const files = collectRustFiles(RUST_PROJECT_DIR, RUST_PROJECT_DIR);
    const zipBuffer = buildZipArchive(
      files.map((f) => ({
        path: `rust-rail-welding/${f.path}`,
        data: Buffer.from(f.content, 'utf8'),
      }))
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="rust-rail-welding.zip"');
    res.send(zipBuffer);
  });

  // Vite Dev Middleware hoặc Static Dist
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
