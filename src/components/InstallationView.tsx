import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  formatChainage,
  type AppSnapshot,
  type Project,
  type RailSide,
} from '../types/rail';

interface InstallationViewProps {
  initiallyAdding?: boolean;
  snapshot: AppSnapshot;
  activeProject: Project;
  onCreateInstallation: (payload: {
    projectId: string;
    lwrBarId: string;
    trackLine: string;
    railSide: RailSide;
    startChainageM: number;
    installedBy: string;
  }) => Promise<void>;
}

export const InstallationView: React.FC<InstallationViewProps> = ({
  initiallyAdding = false,
  snapshot,
  activeProject,
  onCreateInstallation,
}) => {
  const installations = snapshot.installations
    .filter((i) => i.projectId === activeProject.id)
    .sort((a, b) => a.startChainageM - b.startChainageM);

  const installableBars = snapshot.lwrBars.filter(
    (b) =>
      b.projectId === activeProject.id &&
      (b.status === 'Dispatched' || b.status === 'StoredInYard')
  );

  const [lwrBarId, setLwrBarId] = useState<string>(installableBars[0]?.id ?? '');
  const [trackLine, setTrackLine] = useState('Tuyến chính 1 (Chiều Bắc → Nam)');
  const [railSide, setRailSide] = useState<RailSide>('Left');
  const [startChainageM, setStartChainageM] = useState<number>(12500);
  const [installedBy, setInstalledBy] = useState('Đội lắp ray số 01 — KS. Đỗ Mạnh Hùng');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(initiallyAdding);
  const [busy, setBusy] = useState(false);

  const chosenBar = installableBars.find((b) => b.id === lwrBarId) ?? installableBars[0];
  const computedEndM = startChainageM + (chosenBar?.lengthM ?? activeProject.config.lwrLengthM);

  // Tính dải lý trình trực quan cho Tuyến chính
  const minKm = installations.length > 0 ? Math.min(...installations.map((i) => i.startChainageM)) : 12000;
  const maxKm = Math.max(
    minKm + 2000,
    ...installations.map((i) => i.endChainageM + 500)
  );
  const spanM = Math.max(500, maxKm - minKm);

  const leftInstalled = installations.filter((i) => i.railSide === 'Left');
  const rightInstalled = installations.filter((i) => i.railSide === 'Right');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosenBar || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await onCreateInstallation({
        projectId: activeProject.id,
        lwrBarId: chosenBar.id,
        trackLine,
        railSide,
        startChainageM,
        installedBy,
      });
      setStartChainageM(startChainageM + chosenBar.lengthM);
      setAdding(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gán lý trình lắp đặt');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Biểu đồ tuyến trực quan theo lý trình Km */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sơ đồ tuyến lắp đặt ray dài LWR theo lý trình
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Phạm vi hiển thị: {formatChainage(minKm)} → {formatChainage(maxKm)} · Tự động kiểm tra chống chồng lấn lý trình trên cùng làn ray
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            Tổng đã lắp: {installations.reduce((s, i) => s + i.lengthM, 0).toLocaleString('vi-VN')} m ray đơn
          </span>
        </div>

        <div className="mt-5 space-y-4">
          {/* Làn Ray Trái */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Ray Trái (Left Rail)</span>
              <span className="font-mono text-slate-500 tabular-nums">{leftInstalled.length} thanh</span>
            </div>
            <div className="relative h-11 bg-slate-100 border border-slate-200 rounded-md overflow-hidden">
              {leftInstalled.map((seg) => {
                const leftPct = ((seg.startChainageM - minKm) / spanM) * 100;
                const widthPct = (seg.lengthM / spanM) * 100;
                return (
                  <div
                    key={seg.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`${seg.lwrIdentifier}: ${formatChainage(seg.startChainageM)} → ${formatChainage(seg.endChainageM)}`}
                    className="absolute top-1 bottom-1 bg-blue-700 text-white rounded-xs px-2 flex flex-col justify-center overflow-hidden border-r border-white/40"
                  >
                    <span className="text-[11px] font-mono font-semibold truncate">
                      {seg.lwrIdentifier}
                    </span>
                    <span className="text-[10px] font-mono opacity-85 truncate">
                      {formatChainage(seg.startChainageM)}–{formatChainage(seg.endChainageM)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Làn Ray Phải */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Ray Phải (Right Rail)</span>
              <span className="font-mono text-slate-500 tabular-nums">{rightInstalled.length} thanh</span>
            </div>
            <div className="relative h-11 bg-slate-100 border border-slate-200 rounded-md overflow-hidden">
              {rightInstalled.map((seg) => {
                const leftPct = ((seg.startChainageM - minKm) / spanM) * 100;
                const widthPct = (seg.lengthM / spanM) * 100;
                return (
                  <div
                    key={seg.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`${seg.lwrIdentifier}: ${formatChainage(seg.startChainageM)} → ${formatChainage(seg.endChainageM)}`}
                    className="absolute top-1 bottom-1 bg-teal-700 text-white rounded-xs px-2 flex flex-col justify-center overflow-hidden border-r border-white/40"
                  >
                    <span className="text-[11px] font-mono font-semibold truncate">
                      {seg.lwrIdentifier}
                    </span>
                    <span className="text-[10px] font-mono opacity-85 truncate">
                      {formatChainage(seg.startChainageM)}–{formatChainage(seg.endChainageM)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Thước chia lý trình */}
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums pt-1 border-t border-slate-200">
            <span>{formatChainage(minKm)}</span>
            <span>{formatChainage(minKm + spanM * 0.25)}</span>
            <span>{formatChainage(minKm + spanM * 0.5)}</span>
            <span>{formatChainage(minKm + spanM * 0.75)}</span>
            <span>{formatChainage(maxKm)}</span>
          </div>
        </div>
      </section>

      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Danh sách các thanh LWR đã lắp đặt trên tuyến
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {installations.length} thanh
            </span>
            <button type="button" disabled={!chosenBar || busy} aria-expanded={adding}
              onClick={() => { setErrorMsg(null); setAdding(!adding); }}
              className="ml-auto inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
              <Plus className="w-4 h-4" /> {adding ? 'Đóng form' : 'Thêm mới'}
            </button>
          </div>

          {installableBars.length === 0 ? (
            <p className="text-xs text-slate-500 mt-4 leading-relaxed">
              Chưa có thanh LWR nào ở trạng thái lưu bãi hoặc đã xuất tuyến. Vui lòng hoàn tất nghiệm thu và chuyển thanh LWR vào bãi ở phân hệ Bãi ray dài LWR.
            </p>
          ) : adding && (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Chọn thanh LWR (đã xuất tuyến / lưu bãi)
                </label>
                <select
                  value={chosenBar?.id ?? ''}
                  onChange={(e) => setLwrBarId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white"
                >
                  {installableBars.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.identifier} ({b.lengthM}m · {b.status === 'Dispatched' ? 'Đã xuất tuyến' : 'Lưu bãi'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="workspace-form-grid grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tuyến / Nhánh</label>
                  <select
                    value={trackLine}
                    onChange={(e) => setTrackLine(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option>Tuyến chính 1 (Chiều Bắc → Nam)</option>
                    <option>Tuyến chính 2 (Chiều Nam → Bắc)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Làn ray</label>
                  <select
                    value={railSide}
                    onChange={(e) => setRailSide(e.target.value as RailSide)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Left">Ray Trái (Left)</option>
                    <option value="Right">Ray Phải (Right)</option>
                  </select>
                </div>
              </div>

              <div className="workspace-form-grid grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lý trình đầu (mét)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={25}
                    value={startChainageM}
                    onChange={(e) => setStartChainageM(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                  <span className="text-[11px] font-mono text-slate-500 mt-0.5 block">
                    {formatChainage(startChainageM)}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lý trình cuối (tự động)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${formatChainage(computedEndM)} (+${chosenBar?.lengthM ?? 500}m)`}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 bg-slate-50 text-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Đơn vị / Đội lắp đặt
                </label>
                <input
                  type="text"
                  value={installedBy}
                  onChange={(e) => setInstalledBy(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              {errorMsg && <p className="text-xs font-medium text-red-700">{errorMsg}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {busy ? 'Đang ghi nhận...' : 'Ghi nhận lắp đặt vào lý trình'}
              </button>
            </form>
          )}

          <div className="mt-3 overflow-x-auto">
            <table role="table" className="responsive-table w-full text-left border-collapse">
              <thead role="rowgroup">
                <tr role="row" className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th role="columnheader" className="py-2 pr-3">Mã thanh LWR</th>
                  <th role="columnheader" className="py-2 pr-3">Tuyến / Làn</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Lý trình đầu</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Chiều dài</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Lý trình cuối</th>
                  <th role="columnheader" className="py-2">Đơn vị thi công</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-slate-100 text-xs">
                {installations.length === 0 && (
                  <tr role="row"><td colSpan={6} className="py-3 text-slate-500">Chưa có thanh LWR đã lắp đặt.</td></tr>
                )}
                {installations.map((inst) => (
                  <tr role="row" key={inst.id} className="hover:bg-slate-50">
                    <td role="cell" data-label="M? thanh LWR" className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {inst.lwrIdentifier}
                    </td>
                    <td role="cell" data-label="Tuy?n / L?n" className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">
                      {inst.railSide === 'Left' ? 'Ray Trái' : 'Ray Phải'}
                    </td>
                    <td role="cell" data-label="L? tr?nh ??u" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                      {formatChainage(inst.startChainageM)}
                    </td>
                    <td role="cell" data-label="Chi?u d?i" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {inst.lengthM} m
                    </td>
                    <td role="cell" data-label="L? tr?nh cu?i" className="py-2.5 pr-3 font-mono tabular-nums text-right font-semibold text-blue-700 whitespace-nowrap">
                      {formatChainage(inst.endChainageM)}
                    </td>
                    <td role="cell" data-label="??n v? thi c?ng" data-wide className="py-2.5 text-slate-600">{inst.installedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
