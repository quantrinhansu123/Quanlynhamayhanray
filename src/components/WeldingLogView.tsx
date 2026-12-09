import React, { useEffect, useRef, useState } from 'react';
import { Camera, Pause, Play, Plus, Radio, Wrench } from 'lucide-react';
import {
  evaluateCameraAiDualCondition,
  weldsPerLwr,
  type AppSnapshot,
  type Project,
} from '../types/rail';
import { AddNewButton } from './AddNewButton';

interface WeldingLogViewProps {
  snapshot: AppSnapshot;
  activeProject: Project;
  initialManualBarId?: string;
  focusCreateBar?: boolean;
  onCreateLwr: (projectId: string, lengthM: number) => Promise<void>;
  onRecordManualWeld: (payload: {
    projectId: string;
    lwrBarId: string;
    sourceYard25mId: string | null;
    autoDeduct25m: boolean;
    clampForceKn: number;
    upsetDistanceMm: number;
    weldCurrentA: number;
    weldDurationS: number;
    welderName: string;
    shiftName: string;
  }) => Promise<void>;
  onCameraAiTrigger: (payload: {
    projectId: string;
    lwrBarId: string;
    sourceYard25mId: string | null;
    thermalPeakC: number;
    baseRailTempC: number;
    surfaceRoughnessMm: number;
    welderName: string;
    shiftName: string;
  }) => Promise<{ accepted: boolean; reason: string; weldCode?: string | null; error?: string | null }>;
}

export const WeldingLogView: React.FC<WeldingLogViewProps> = ({
  snapshot,
  activeProject,
  initialManualBarId,
  focusCreateBar,
  onCreateLwr,
  onRecordManualWeld,
  onCameraAiTrigger,
}) => {
  const projectBars = snapshot.lwrBars.filter((b) => b.projectId === activeProject.id);
  const weldingBars = projectBars.filter((b) => b.status === 'Welding' || b.status === 'PendingQc');
  const [selectedBarId, setSelectedBarId] = useState<string>(
    initialManualBarId ?? weldingBars[0]?.id ?? projectBars[projectBars.length - 1]?.id ?? ''
  );

  const yards25 = snapshot.yards25m.filter((y) => y.projectId === activeProject.id);
  const activeFeeder = yards25.find((y) => y.isActiveFeeder) ?? yards25[0] ?? null;

  const [inputMode, setInputMode] = useState<'camera' | 'manual'>(initialManualBarId ? 'manual' : 'camera');
  const inputPanel = useRef<HTMLElement>(null);
  const createBarButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = focusCreateBar ? createBarButton.current : initialManualBarId ? inputPanel.current : null;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }, [focusCreateBar, initialManualBarId]);
  const [newBarLength, setNewBarLength] = useState<number>(activeProject.config.lwrLengthM);

  // Manual form
  const [clampForceKn, setClampForceKn] = useState(1285);
  const [upsetDistanceMm, setUpsetDistanceMm] = useState(14.4);
  const [weldCurrentA, setWeldCurrentA] = useState(38450);
  const [weldDurationS, setWeldDurationS] = useState(112);
  const [welderName, setWelderName] = useState('Nguyễn Văn Minh');
  const [shiftName, setShiftName] = useState('Ca 1 (06:00–14:00)');
  const [autoDeduct25m, setAutoDeduct25m] = useState(true);

  // Camera AI dual-condition simulator
  const [thermalPeakC, setThermalPeakC] = useState(968);
  const [surfaceRoughnessMm, setSurfaceRoughnessMm] = useState(5.4);
  const [isStreaming, setIsStreaming] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const activeBar = projectBars.find((b) => b.id === selectedBarId) ?? projectBars[0];
  const barWelds = snapshot.welds
    .filter((w) => w.lwrBarId === activeBar?.id)
    .sort((a, b) => b.sequenceNo - a.sequenceNo);
  const barIsFull = !!activeBar && barWelds.length >= activeBar.expectedWelds;

  const previewEval = evaluateCameraAiDualCondition(
    thermalPeakC,
    surfaceRoughnessMm,
    activeProject.config.thermalThresholdC,
    activeProject.config.roughnessThresholdMm
  );

  // Chế độ giám sát thời gian thực Camera AI (mỗi 4.5 giây kiểm tra 1 khung hình mô phỏng)
  useEffect(() => {
    if (!isStreaming || !activeBar) return;
    const timer = setInterval(async () => {
      if (barWelds.length >= activeBar.expectedWelds) {
        setIsStreaming(false);
        setFeedback({
          ok: true,
          text: `Thanh ${activeBar.identifier} đã hàn đủ ${activeBar.expectedWelds}/${activeBar.expectedWelds} mối. Tự động tạm dừng Camera AI.`,
        });
        return;
      }
      const nextTemp = Number((935 + Math.random() * 55).toFixed(1));
      const nextRough = Number((4.6 + Math.random() * 1.4).toFixed(2));
      setThermalPeakC(nextTemp);
      setSurfaceRoughnessMm(nextRough);
      const res = await onCameraAiTrigger({
        projectId: activeProject.id,
        lwrBarId: activeBar.id,
        sourceYard25mId: activeFeeder?.id ?? null,
        thermalPeakC: nextTemp,
        baseRailTempC: 34,
        surfaceRoughnessMm: nextRough,
        welderName: 'Camera AI Tự động',
        shiftName,
      });
      setFeedback({
        ok: res.accepted && !res.error,
        text: res.error ? res.error : res.reason,
      });
    }, 4500);

    return () => clearInterval(timer);
  }, [isStreaming, activeBar, barWelds.length, activeProject.id, activeFeeder?.id, shiftName, onCameraAiTrigger]);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBar || barIsFull) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onRecordManualWeld({
        projectId: activeProject.id,
        lwrBarId: activeBar.id,
        sourceYard25mId: activeFeeder?.id ?? null,
        autoDeduct25m,
        clampForceKn,
        upsetDistanceMm,
        weldCurrentA,
        weldDurationS,
        welderName,
        shiftName,
      });
      setFeedback({ ok: true, text: 'Đã ghi nhận mối hàn thủ công vào nhật ký dây chuyền.' });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể ghi nhận mối hàn',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCameraEvaluateNow(overrideTemp?: number, overrideRough?: number) {
    if (!activeBar) return;
    const t = overrideTemp ?? thermalPeakC;
    const r = overrideRough ?? surfaceRoughnessMm;
    if (overrideTemp !== undefined) setThermalPeakC(overrideTemp);
    if (overrideRough !== undefined) setSurfaceRoughnessMm(overrideRough);

    setBusy(true);
    setFeedback(null);
    try {
      const res = await onCameraAiTrigger({
        projectId: activeProject.id,
        lwrBarId: activeBar.id,
        sourceYard25mId: activeFeeder?.id ?? null,
        thermalPeakC: t,
        baseRailTempC: 34,
        surfaceRoughnessMm: r,
        welderName: 'Camera AI Tự động',
        shiftName,
      });
      setFeedback({
        ok: res.accepted && !res.error,
        text: res.error ? res.error : res.reason,
      });
    } finally {
      setBusy(false);
    }
  }

  const projectCamLogs = snapshot.cameraAiLogs.filter((l) => l.projectId === activeProject.id);

  // Vẽ đường cong biên dạng nhiệt & bề mặt gồ ghề trên SVG
  const thermalPeakY = Math.max(14, 110 - (thermalPeakC / 1150) * 96);
  const thermalThreshY = Math.max(14, 110 - (activeProject.config.thermalThresholdC / 1150) * 96);
  const roughPeakY = Math.max(18, 100 - (surfaceRoughnessMm / 8) * 78);
  const roughThreshY = Math.max(18, 100 - (activeProject.config.roughnessThresholdMm / 8) * 78);

  return (
    <div className="space-y-6">
      {/* Thanh chọn thanh LWR đang hàn & tạo thanh mới */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="max-w-full">
            <label className="block text-[11px] font-medium text-slate-500">
              Thanh LWR đang hàn trên dây chuyền
            </label>
            <select
              value={activeBar?.id ?? ''}
              onChange={(e) => setSelectedBarId(e.target.value)}
              className="mt-1 max-w-full px-3 py-1.5 text-sm font-mono font-semibold border border-slate-300 rounded-md bg-white focus:outline-none focus:border-blue-600"
            >
              {projectBars.map((bar) => {
                const cnt = snapshot.welds.filter((w) => w.lwrBarId === bar.id).length;
                return (
                  <option key={bar.id} value={bar.id}>
                    {bar.identifier} ({bar.lengthM}m · {cnt}/{bar.expectedWelds} mối)
                  </option>
                );
              })}
            </select>
          </div>

          {activeBar && (
            <div className="pl-3 border-l border-slate-200 text-xs text-slate-600 tabular-nums">
              <div>
                Tiến độ thanh:{' '}
                <strong className="font-mono text-slate-900">
                  {barWelds.length} / {activeBar.expectedWelds} mối hàn
                </strong>
              </div>
              <div className="text-slate-500 mt-0.5">
                Bãi cấp 25m đang chọn:{' '}
                <strong className="font-mono text-slate-800">
                  {activeFeeder ? `${activeFeeder.code} (còn ${activeFeeder.currentCount} thanh)` : 'Chưa chọn'}
                </strong>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={newBarLength}
            onChange={(e) => setNewBarLength(Number(e.target.value))}
            className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
          >
            {[250, 300, 350, 400, 450, 500].map((len) => (
              <option key={len} value={len}>
                {len}m ({weldsPerLwr(len)} mối)
              </option>
            ))}
          </select>
          <button
            type="button"
            ref={createBarButton}
            onClick={() => onCreateLwr(activeProject.id, newBarLength)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm thanh LWR
          </button>
        </div>
      </div>

      {/* Bộ chọn chế độ nhập: Camera AI thời gian thực vs Nhập thủ công */}
      <div className="space-y-6">
        <section ref={inputPanel} tabIndex={-1} className="scroll-mt-20 bg-white border border-slate-200 rounded-lg p-5" aria-label="Ghi nhận mối hàn">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setInputMode('camera')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'camera'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" /> Camera AI
              </button>
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" /> Nhập thủ công
              </button>
            </div>

            {inputMode === 'camera' && (
              <button
                type="button"
                onClick={() => setIsStreaming((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isStreaming
                    ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {isStreaming ? (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Dừng luồng Camera AI
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" /> Bật giám sát tự động
                  </>
                )}
              </button>
            )}
          </div>

          {inputMode === 'camera' ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Vị trí lắp đặt: <strong>Ngay sau máy hàn ray cố định FBW</strong> (bỏ qua công đoạn mài tự động)
                </span>
                {isStreaming && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-emerald-700 font-semibold">
                    <Radio className="w-3.5 h-3.5" /> Đang nhận khung hình trực tiếp
                  </span>
                )}
              </div>

              {/* 2 biểu đồ cảm biến đồng thời: Nhiệt phát ra & Hình ảnh gồ ghề mối hàn */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Điều kiện 1: Cảm biến nhiệt */}
                <div className="bg-slate-950 text-slate-100 rounded-md p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">Điều kiện 1: Nhiệt phát ra (IR)</span>
                    <span
                      className={`font-mono font-semibold ${
                        previewEval.thermalMatched ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {previewEval.thermalMatched ? 'ĐẠT NGƯỠNG' : 'CHƯA ĐẠT'}
                    </span>
                  </div>
                  <svg viewBox="0 0 280 120" className="w-full h-28 mt-2">
                    <line
                      x1="0"
                      y1={thermalThreshY}
                      x2="280"
                      y2={thermalThreshY}
                      stroke="#f59e0b"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <text
                      x="276"
                      y={thermalThreshY - 4}
                      textAnchor="end"
                      fill="#fbbf24"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Ngưỡng {activeProject.config.thermalThresholdC}°C
                    </text>
                    <path
                      d={`M 0 106 L 85 106 Q 115 106 140 ${thermalPeakY} Q 165 106 195 106 L 280 106`}
                      fill="none"
                      stroke={previewEval.thermalMatched ? '#ef4444' : '#38bdf8'}
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="140"
                      cy={thermalPeakY}
                      r="4"
                      fill={previewEval.thermalMatched ? '#f97316' : '#38bdf8'}
                    />
                  </svg>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums mt-1">
                    <span className="text-slate-400">Ray cơ bản: 34°C</span>
                    <span className="text-white font-semibold">Đỉnh: {thermalPeakC.toFixed(1)}°C</span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={1100}
                    step={5}
                    value={thermalPeakC}
                    onChange={(e) => setThermalPeakC(Number(e.target.value))}
                    className="w-full mt-2 accent-orange-500"
                  />
                </div>

                {/* Điều kiện 2: Hình ảnh gồ ghề mối hàn so với ray cơ bản */}
                <div className="bg-slate-950 text-slate-100 rounded-md p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">Điều kiện 2: Độ gồ ghề mối hàn</span>
                    <span
                      className={`font-mono font-semibold ${
                        previewEval.roughnessMatched ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {previewEval.roughnessMatched ? 'ĐẠT NGƯỠNG' : 'CHƯA ĐẠT'}
                    </span>
                  </div>
                  <svg viewBox="0 0 280 120" className="w-full h-28 mt-2">
                    <line
                      x1="0"
                      y1={roughThreshY}
                      x2="280"
                      y2={roughThreshY}
                      stroke="#f59e0b"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <text
                      x="276"
                      y={roughThreshY - 4}
                      textAnchor="end"
                      fill="#fbbf24"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Ngưỡng Δh ≥ {activeProject.config.roughnessThresholdMm}mm
                    </text>
                    {/* Biên dạng ray cơ bản phẳng + gờ ba-via chồn tại mối hàn */}
                    <path
                      d={`M 0 100 L 116 100 L 126 ${roughPeakY + 12} L 135 ${roughPeakY} L 145 ${roughPeakY + 4} L 154 ${roughPeakY + 14} L 164 100 L 280 100`}
                      fill="none"
                      stroke={previewEval.roughnessMatched ? '#22c55e' : '#94a3b8'}
                      strokeWidth="2.5"
                    />
                  </svg>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums mt-1">
                    <span className="text-slate-400">Ray cơ bản: 0.0mm</span>
                    <span className="text-white font-semibold">
                      Độ nhô Δh: {surfaceRoughnessMm.toFixed(2)}mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={7.5}
                    step={0.1}
                    value={surfaceRoughnessMm}
                    onChange={(e) => setSurfaceRoughnessMm(Number(e.target.value))}
                    className="w-full mt-2 accent-emerald-500"
                  />
                </div>
              </div>

              {/* Các kịch bản kiểm thử nhanh 2 điều kiện */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCameraEvaluateNow(968, 5.4)}
                  className="px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Kích hoạt mối hàn đạt 2/2 điều kiện
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCameraEvaluateNow(920, 1.8)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Thử chỉ đạt Nhiệt (1/2)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCameraEvaluateNow(240, 5.1)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Thử chỉ đạt Gồ ghề (1/2)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCameraEvaluateNow()}
                  className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Đánh giá thông số đang kéo
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="mt-4 space-y-3.5">
              <div className="workspace-form-grid grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lực kẹp nấm-đế (kN)
                  </label>
                  <input
                    type="number"
                    value={clampForceKn}
                    onChange={(e) => setClampForceKn(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Hành trình chồn (mm)
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={upsetDistanceMm}
                    onChange={(e) => setUpsetDistanceMm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Dòng hàn (A)
                  </label>
                  <input
                    type="number"
                    step={100}
                    value={weldCurrentA}
                    onChange={(e) => setWeldCurrentA(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Thời gian hàn (s)
                  </label>
                  <input
                    type="number"
                    value={weldDurationS}
                    onChange={(e) => setWeldDurationS(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Thợ vận hành máy hàn
                  </label>
                  <input
                    type="text"
                    value={welderName}
                    onChange={(e) => setWelderName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ca làm việc</label>
                  <select
                    value={shiftName}
                    onChange={(e) => setShiftName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option>Ca 1 (06:00–14:00)</option>
                    <option>Ca 2 (14:00–22:00)</option>
                    <option>Ca 3 (22:00–06:00)</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDeduct25m}
                  onChange={(e) => setAutoDeduct25m(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Tự động trừ ray 25m từ bãi đang cấp ({activeFeeder?.code ?? 'N/A'}) theo nguyên tắc LIFO
              </label>

              <button
                type="submit"
                disabled={busy || !activeBar || barIsFull}
                className="w-full py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-60"
              >
                {busy
                  ? 'Đang lưu mối hàn...'
                  : barIsFull
                    ? `Thanh ${activeBar.identifier} đã đủ mối hàn`
                    : `Thêm mối hàn #${barWelds.length + 1} cho ${activeBar?.identifier ?? ''}`}
              </button>
            </form>
          )}

          {feedback && (
            <div
              className={`mt-4 px-3.5 py-2.5 rounded-md border text-xs font-medium ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </section>

        {/* Lịch sử nhận diện Camera AI */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-baseline justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Sự kiện cảm biến Camera AI
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {projectCamLogs.length} khung hình
            </span>
          </div>
          <div className="mt-3 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {projectCamLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-md border border-slate-200 bg-slate-50/60 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                  <span className={log.accepted ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                    {log.accepted ? `ĐÃ GHI ${log.createdWeldCode ?? ''}` : 'BỎ QUA (CHƯA ĐỦ 2 ĐK)'}
                  </span>
                  <span className="text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
                <div className="mt-1 font-mono text-slate-700 tabular-nums">
                  Nhiệt: {log.thermalPeakC.toFixed(1)}°C ({log.thermalMatched ? 'Đạt' : 'Chưa đạt'}) ·
                  Gồ ghề: {log.surfaceRoughnessMm.toFixed(2)}mm ({log.roughnessMatched ? 'Đạt' : 'Chưa đạt'})
                </div>
                <p className="mt-1 text-slate-500 leading-snug">{log.reason}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bảng nhật ký các mối hàn của thanh LWR đang chọn */}
      {[
        { mode: 'camera', title: 'Mối hàn từ Camera AI', rows: barWelds.filter((w) => w.sourceMode === 'CameraAi') },
        { mode: 'manual', title: 'Mối hàn nhập thủ công', rows: barWelds.filter((w) => w.sourceMode === 'Manual') },
      ].map(({ mode, title, rows }) => (
        <section key={title} className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {title} · {activeBar?.identifier}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {rows.length} mối hàn
              </p>
            </div>
            <AddNewButton
              aria-label={`Thêm mới · ${title}`}
              disabled={busy || !activeBar}
              onClick={() => {
                setInputMode(mode === 'camera' ? 'camera' : 'manual');
                setFeedback(null);
                inputPanel.current?.focus({ preventScroll: true });
                inputPanel.current?.scrollIntoView({ block: 'start' });
              }}
            />
          </div>

          <div className="mt-3 overflow-x-auto">
            <table role="table" className="responsive-table w-full text-left border-collapse">
              <thead role="rowgroup">
                <tr role="row" className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th role="columnheader" className="py-2 pr-3">STT</th>
                  <th role="columnheader" className="py-2 pr-3">Mã mối hàn</th>
                  <th role="columnheader" className="py-2 pr-3">Nguồn nhập</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Lực kẹp (kN)</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Dòng hàn (A)</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Chồn (mm)</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Nhiệt / Gồ ghề</th>
                  <th role="columnheader" className="py-2 pr-3">Độ thẳng</th>
                  <th role="columnheader" className="py-2">Siêu âm</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-slate-100 text-xs">
                {rows.length === 0 && (
                  <tr role="row"><td colSpan={9} className="py-3 text-slate-500">Chưa có dữ liệu.</td></tr>
                )}
                {rows.map((w) => (
                  <tr role="row" key={w.id} className="hover:bg-slate-50">
                    <td role="cell" data-label="STT" className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {String(w.sequenceNo).padStart(2, '0')}
                    </td>
                    <td role="cell" data-label="M? m?i h?n" className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {w.weldCode}
                    </td>
                    <td role="cell" data-label="Ngu?n nh?p" className="py-2.5 pr-3 whitespace-nowrap text-slate-700">
                      {w.sourceMode === 'CameraAi' ? 'Camera AI (Tự động)' : 'Nhập thủ công'}
                    </td>
                    <td role="cell" data-label="L?c k?p (kN)" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-800">
                      {w.clampForceKn}
                    </td>
                    <td role="cell" data-label="D?ng h?n (A)" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-800">
                      {w.weldCurrentA.toLocaleString('vi-VN')}
                    </td>
                    <td role="cell" data-label="Ch?n (mm)" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-800">
                      {w.upsetDistanceMm.toFixed(1)}
                    </td>
                    <td role="cell" data-label="Nhi?t / G? gh?" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {w.thermalPeakC != null && w.surfaceRoughnessMm != null
                        ? `${w.thermalPeakC}°C / ${w.surfaceRoughnessMm}mm`
                        : '—'}
                    </td>
                    <td role="cell" data-label="?? th?ng" className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={
                          w.straightnessStatus === 'Pass'
                            ? 'font-medium text-emerald-700'
                            : w.straightnessStatus === 'Fail'
                              ? 'font-medium text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {w.straightnessStatus === 'Pass'
                          ? `Đạt (${w.straightnessDevMm ?? 0.15}mm)`
                          : w.straightnessStatus === 'Fail'
                            ? 'Không đạt'
                            : 'Chờ nghiệm thu'}
                      </span>
                    </td>
                    <td role="cell" data-label="Si?u ?m" className="py-2.5 whitespace-nowrap">
                      <span
                        className={
                          w.ultrasonicStatus === 'Pass'
                            ? 'font-medium text-emerald-700'
                            : w.ultrasonicStatus === 'Fail'
                              ? 'font-medium text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {w.ultrasonicStatus === 'Pass'
                          ? 'Đạt (NDT)'
                          : w.ultrasonicStatus === 'Fail'
                            ? 'Không đạt'
                            : 'Chờ siêu âm'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
};
