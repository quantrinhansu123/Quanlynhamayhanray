import React, { useState } from 'react';
import { ArrowDownToLine, Truck } from 'lucide-react';
import {
  calculateYardCapacity,
  type AppSnapshot,
  type LwrBar,
  type LwrStatus,
  type Project,
} from '../types/rail';
import { RailStackCrossSection } from './RailStackCrossSection';
import { AddNewButton } from './AddNewButton';

interface LwrYardViewProps {
  onAddBar: () => void;
  onAddInstallation: () => void;
  snapshot: AppSnapshot;
  activeProject: Project;
  onTransferLwr: (
    lwrId: string,
    payload: { action: 'StoreInYard' | 'Dispatch'; yardLwrId?: string }
  ) => Promise<void>;
}

const STATUS_LABEL: Record<LwrStatus, { text: string; tone: string }> = {
  Welding: { text: 'Đang hàn trên dây chuyền', tone: 'text-blue-700' },
  PendingQc: { text: 'Chờ hoàn tất nghiệm thu', tone: 'text-amber-700' },
  StoredInYard: { text: 'Đang lưu tại bãi LWR', tone: 'text-emerald-700' },
  Dispatched: { text: 'Đã xuất tàu ra tuyến', tone: 'text-slate-900' },
  Installed: { text: 'Đã lắp đặt vào tuyến', tone: 'text-slate-500' },
};

export const LwrYardView: React.FC<LwrYardViewProps> = ({
  onAddBar,
  onAddInstallation,
  snapshot,
  activeProject,
  onTransferLwr,
}) => {
  const yards = snapshot.yardsLwr.filter((y) => y.projectId === activeProject.id);
  const bars = snapshot.lwrBars.filter((b) => b.projectId === activeProject.id);
  const [selectedYardId, setSelectedYardId] = useState<string>(yards[0]?.id ?? '');
  const activeYard = yards.find((y) => y.id === selectedYardId) ?? yards[0];
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [transferForm, setTransferForm] = useState<'StoreInYard' | 'Dispatch' | null>(null);

  function passedWeldCount(barId: string) {
    return snapshot.welds.filter((w) =>
      w.lwrBarId === barId && w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass'
    ).length;
  }

  const readyToStore = bars.filter((bar) =>
    (bar.status === 'Welding' || bar.status === 'PendingQc') && passedWeldCount(bar.id) === bar.expectedWelds
  );
  const storedBars = bars.filter((bar) => bar.status === 'StoredInYard');
  const tables: {
    title: string;
    rows: LwrBar[];
    onAdd?: () => void;
    action?: 'StoreInYard' | 'Dispatch';
    candidates?: LwrBar[];
  }[] = [
    { title: 'Thanh LWR chưa nhập bãi', rows: bars.filter((bar) => bar.status === 'Welding' || bar.status === 'PendingQc'), onAdd: onAddBar },
    { title: 'Thanh LWR đang lưu bãi', rows: storedBars, action: 'StoreInYard', candidates: activeYard ? readyToStore : [] },
    { title: 'Thanh LWR đã xuất tuyến', rows: bars.filter((bar) => bar.status === 'Dispatched'), action: 'Dispatch', candidates: storedBars },
    { title: 'Thanh LWR đã lắp đặt', rows: bars.filter((bar) => bar.status === 'Installed'), onAdd: onAddInstallation },
  ];

  const totalStored = yards.reduce((s, y) => s + y.currentCount, 0);
  const totalReceived = yards.reduce((s, y) => s + y.totalReceived, 0);
  const totalDispatched = yards.reduce((s, y) => s + y.totalDispatched, 0);

  async function handleAction(lwrId: string, action: 'StoreInYard' | 'Dispatch') {
    setErrorMsg(null);
    setBusyId(lwrId);
    try {
      await onTransferLwr(lwrId, {
        action,
        yardLwrId: action === 'StoreInYard' ? activeYard?.id : undefined,
      });
      setTransferForm(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển trạng thái thanh LWR');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Thống kê đầu vào / đầu ra bãi LWR */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Đầu vào bãi LWR (Hàn hoàn thành)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            +{totalReceived} thanh LWR
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Chiều dài chuẩn {activeProject.config.lwrLengthM} m / thanh
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Đầu ra (Vận chuyển ra lắp đặt)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            −{totalDispatched} thanh LWR
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Xuất lên đoàn tàu chở ray chuyên dụng
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Tồn kho ray dài LWR tại bãi</p>
          <p className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {totalStored} thanh LWR
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Tổng {(totalStored * activeProject.config.lwrLengthM).toLocaleString('vi-VN')} m ray dài
          </p>
        </div>
      </div>

      {/* Thẻ từng bãi chứa LWR */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {yards.map((yard) => {
          const cap = calculateYardCapacity(yard.baseCount, yard.tiers);
          const selected = activeYard?.id === yard.id;
          return (
            <div
              key={yard.id}
              onClick={() => setSelectedYardId(yard.id)}
              className={`bg-white border rounded-lg p-4 cursor-pointer transition-colors ${
                selected ? 'border-teal-600 ring-1 ring-teal-600/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {yard.code} · {yard.baseCount} lớp đáy × {yard.tiers} tầng
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{yard.name}</h3>
                </div>
                <span className="text-sm font-mono font-semibold text-teal-700 tabular-nums">
                  {yard.currentCount} / {cap}
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>Đầu vào: +{yard.totalReceived} thanh</span>
                <span>Xuất tuyến: −{yard.totalDispatched} thanh</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sơ đồ mặt cắt SECTION 3-3 */}
      {activeYard && (
        <RailStackCrossSection
          sectionLabel={`SECTION 3-3 / MẶT CẮT 3-3 — ${activeYard.code} (${activeYard.name})`}
          baseCount={activeYard.baseCount}
          tiers={activeYard.tiers}
          currentCount={activeYard.currentCount}
          accentVariant="lwr"
          highlightTopTier
        />
      )}

      {errorMsg && <p role="alert" className="text-xs font-medium text-red-700">{errorMsg}</p>}

      {/* Danh sách định danh từng thanh ray hàn dài LWR */}
      {tables.map(({ title, rows, onAdd, action, candidates }) => (
        <section key={title} className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Bãi nhận đang chọn: <strong className="font-mono text-slate-800">{activeYard?.code ?? 'N/A'}</strong>
              </p>
            </div>
            <AddNewButton
              aria-label={`Thêm mới · ${title}`}
              aria-expanded={action ? transferForm === action : undefined}
              disabled={busyId !== null}
              onClick={onAdd ?? (() => setTransferForm(transferForm === action ? null : action ?? null))}
            />
          </div>

          {action && transferForm === action && (
            candidates?.length ? (
              <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => {
                event.preventDefault();
                const barId = new FormData(event.currentTarget).get('barId');
                if (typeof barId === 'string' && candidates.some((bar) => bar.id === barId)) {
                  void handleAction(barId, action);
                }
              }}>
                <label className="grid gap-1 text-xs font-medium text-slate-700">
                  Thanh LWR
                  <select name="barId" required defaultValue="" className="rounded-md border border-slate-300 px-3 py-2">
                    <option value="" disabled>Chọn thanh LWR</option>
                    {candidates.map((bar) => <option key={bar.id} value={bar.id}>{bar.identifier}</option>)}
                  </select>
                </label>
                <AddNewButton type="submit" disabled={busyId !== null}>
                  {action === 'StoreInYard' ? 'Nhập bãi' : 'Xuất tuyến'}
                </AddNewButton>
              </form>
            ) : (
              <p className="mt-3 text-xs text-slate-600">
                {action === 'StoreInYard' && !activeYard ? 'Hãy cấu hình bãi nhận.' : 'Chưa có thanh LWR đủ điều kiện.'}
              </p>
            )
          )}

          <div className="mt-3 overflow-x-auto">
            <table role="table" className="responsive-table w-full text-left border-collapse">
              <thead role="rowgroup">
                <tr role="row" className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th role="columnheader" className="py-2 pr-3">Số nhận diện LWR</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Chiều dài</th>
                  <th role="columnheader" className="py-2 pr-3 text-right">Mối hàn đạt</th>
                  <th role="columnheader" className="py-2 pr-3">Trạng thái</th>
                  <th role="columnheader" className="py-2 pr-3">Vị trí bãi</th>
                  <th role="columnheader" className="py-2 text-right">Thao tác đầu vào / ra</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-slate-100 text-xs">
                {rows.length === 0 && (
                  <tr role="row"><td colSpan={6} className="py-3 text-slate-500">Chưa có dữ liệu.</td></tr>
                )}
                {rows.map((bar) => {
                  const passed = passedWeldCount(bar.id);
                  const canStore =
                    (bar.status === 'Welding' || bar.status === 'PendingQc') &&
                    passed === bar.expectedWelds;
                  const yardObj = yards.find((y) => y.id === bar.yardLwrId);
                  const st = STATUS_LABEL[bar.status];

                  return (
                    <tr role="row" key={bar.id} className="hover:bg-slate-50">
                      <td role="cell" data-label="M? thanh LWR" className="py-3 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {bar.identifier}
                      </td>
                      <td role="cell" data-label="Chi?u d?i" className="py-3 pr-3 font-mono tabular-nums text-right text-slate-800 whitespace-nowrap">
                        {bar.lengthM} m
                      </td>
                      <td role="cell" data-label="M?i h?n ??t" className="py-3 pr-3 font-mono tabular-nums text-right whitespace-nowrap">
                        <span
                          className={
                            passed === bar.expectedWelds
                              ? 'font-semibold text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {passed} / {bar.expectedWelds}
                        </span>
                      </td>
                      <td role="cell" data-label="Tr?ng th?i" className={`py-3 pr-3 font-medium whitespace-nowrap ${st.tone}`}>
                        {st.text}
                      </td>
                      <td role="cell" data-label="V? tr? b?i" className="py-3 pr-3 font-mono text-slate-600 whitespace-nowrap">
                        {yardObj ? yardObj.code : '—'}
                      </td>
                      <td role="cell" data-label="Thao t?c" data-wide className="py-3 text-right whitespace-nowrap">
                        {canStore && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleAction(bar.id, 'StoreInYard')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded transition-colors"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" /> Thêm vào bãi {activeYard?.code}
                          </button>
                        )}
                        {bar.status === 'StoredInYard' && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleAction(bar.id, 'Dispatch')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors"
                          >
                            <Truck className="w-3.5 h-3.5" /> Xuất vận chuyển ra tuyến
                          </button>
                        )}
                        {!canStore && bar.status !== 'StoredInYard' && (
                          <span className="text-slate-400">
                            {bar.status === 'Dispatched'
                              ? 'Chờ gán lý trình lắp đặt'
                              : bar.status === 'Installed'
                                ? 'Hoàn tất lắp đặt'
                                : 'Cần đủ mối hàn đạt QC'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
};
