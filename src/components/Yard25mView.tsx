import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  calculateYardCapacity,
  getCurrentTopTier,
  type AppSnapshot,
  type Project,
} from '../types/rail';
import { RailStackCrossSection } from './RailStackCrossSection';

interface Yard25mViewProps {
  snapshot: AppSnapshot;
  activeProject: Project;
  onMovement: (
    yardId: string,
    payload: {
      movementType: 'Inbound' | 'FeedToLine';
      quantity: number;
      referenceNote: string;
      operatorName: string;
    }
  ) => Promise<void>;
  onSetFeeder: (yardId: string) => Promise<void>;
}

export const Yard25mView: React.FC<Yard25mViewProps> = ({
  snapshot,
  activeProject,
  onMovement,
  onSetFeeder,
}) => {
  const yards = snapshot.yards25m.filter((y) => y.projectId === activeProject.id);
  const [selectedYardId, setSelectedYardId] = useState<string>(yards[0]?.id ?? '');
  const activeYard = yards.find((y) => y.id === selectedYardId) ?? yards[0];

  const [movementType, setMovementType] = useState<'Inbound' | 'FeedToLine' | null>(null);
  const [quantity, setQuantity] = useState<number>(20);
  const [referenceNote, setReferenceNote] = useState<string>('');
  const [operatorName, setOperatorName] = useState<string>('Phạm Đức Anh');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalReceived = yards.reduce((s, y) => s + y.totalReceived, 0);
  const totalIssued = yards.reduce((s, y) => s + y.totalIssued, 0);
  const totalStock = yards.reduce((s, y) => s + y.currentCount, 0);
  const totalTons = ((totalStock * 25 * 60) / 1000).toFixed(1);

  const yardMovements = snapshot.yard25mMovements.filter((m) =>
    yards.some((y) => y.id === m.yardId)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYard || !movementType || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onMovement(activeYard.id, {
        movementType,
        quantity,
        referenceNote,
        operatorName,
      });
      setReferenceNote('');
      setMovementType(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cập nhật kho bãi');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Thống kê tổng khối lượng ray 25m */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Khối lượng thiết kế</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {activeProject.designRail25mQty.toLocaleString('vi-VN')} thanh
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {(activeProject.designRail25mQty * 25).toLocaleString('vi-VN')} m · Ray 60E1 / UIC60
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Tổng đã nhập bãi</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            +{totalReceived.toLocaleString('vi-VN')} thanh
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Đạt {Math.round((totalReceived / Math.max(1, activeProject.designRail25mQty)) * 100)}% KL thiết kế
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Đã cấp dây chuyền hàn</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            −{totalIssued.toLocaleString('vi-VN')} thanh
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Tương đương {(totalIssued * 25).toLocaleString('vi-VN')} m đã đưa vào hàn
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Tồn bãi hiện tại</p>
          <p className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-1">
            {totalStock.toLocaleString('vi-VN')} thanh
          </p>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Khối lượng thép ≈ {totalTons} tấn (60 kg/m)
          </p>
        </div>
      </div>

      {/* Bộ chọn từng bãi ray 25m */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {yards.map((yard) => {
          const cap = calculateYardCapacity(yard.baseCount, yard.tiers);
          const topTier = getCurrentTopTier(yard.currentCount, yard.baseCount, yard.tiers);
          const selected = activeYard?.id === yard.id;
          const pct = cap > 0 ? Math.round((yard.currentCount / cap) * 100) : 0;

          return (
            <div
              key={yard.id}
              onClick={() => setSelectedYardId(yard.id)}
              className={`bg-white border rounded-lg p-4 cursor-pointer transition-colors ${
                selected ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {yard.code} · Tầng lấy LIFO: {topTier > 0 ? `T${topTier}` : 'Trống'}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{yard.name}</h3>
                </div>
                <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {pct}%
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-3 overflow-hidden">
                <div
                  className="h-full bg-blue-700 rounded-full"
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>
                  Tồn: <strong className="font-mono text-slate-900">{yard.currentCount}</strong>/{cap}
                </span>
                <span>
                  Nhập {yard.totalReceived} · Xuất {yard.totalIssued}
                </span>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                {yard.isActiveFeeder ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Check className="w-3.5 h-3.5" /> Bãi đang cấp dây chuyền
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetFeeder(yard.id);
                    }}
                    className="text-xs font-medium text-blue-700 hover:text-blue-900 transition-colors"
                  >
                    Đặt làm bãi cấp dây chuyền
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mặt cắt trực quan bãi chứa đang chọn */}
      {activeYard && (
        <RailStackCrossSection
          sectionLabel={`SECTION 1-1 / MẶT CẮT 1-1 — ${activeYard.code} (${activeYard.name})`}
          baseCount={activeYard.baseCount}
          tiers={activeYard.tiers}
          currentCount={activeYard.currentCount}
          accentVariant="rail25m"
          highlightTopTier
        />
      )}

      {/* Nhập / Xuất LIFO & Sổ theo dõi */}
      <div className="space-y-6">

        {([
          { type: 'Inbound', title: 'Nhật ký nhập bãi ray 25m', action: 'Thêm phiếu nhập' },
          { type: 'FeedToLine', title: 'Nhật ký cấp ray cho dây chuyền', action: 'Thêm phiếu cấp dây chuyền' },
        ] as const).map(({ type, title, action }) => {
          const rows = yardMovements.filter((movement) => movement.movementType === type);
          const isFormOpen = movementType === type;

          return (
            <section key={type} className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                  <p className="text-xs text-slate-500">{rows.length} phiếu</p>
                </div>
                <button
                  type="button"
                  disabled={!activeYard || submitting}
                  aria-expanded={isFormOpen}
                  onClick={() => {
                    setErrorMsg(null);
                    setReferenceNote('');
                    setMovementType(isFormOpen ? null : type);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isFormOpen ? 'Đóng form' : 'Thêm mới'}</span>
                  {!isFormOpen && <span className="sr-only"> · {action}</span>}
                </button>
              </div>

              {isFormOpen && (
                <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-700">Bãi thực hiện: {activeYard?.code}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Số lượng (thanh 25m)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Người phụ trách
                      </label>
                      <input
                        type="text"
                        value={operatorName}
                        onChange={(e) => setOperatorName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Chứng từ / Ghi chú lô ray
                    </label>
                    <input
                      type="text"
                      placeholder={
                        movementType === 'Inbound'
                          ? 'Ví dụ: Nhập lô CO/CQ đợt 6 — Ray 60E1'
                          : 'Ví dụ: Cấp dây chuyền hàn thanh LWR-500-2026-0006'
                      }
                      value={referenceNote}
                      onChange={(e) => setReferenceNote(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  {errorMsg && <p className="text-xs text-red-700 font-medium">{errorMsg}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !activeYard}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-60"
                  >
                    {submitting
                      ? 'Đang ghi sổ...'
                      : movementType === 'Inbound'
                        ? `Xác nhận nhập +${quantity} thanh vào ${activeYard?.code ?? ''}`
                        : `Xác nhận xuất −${quantity} thanh từ ${activeYard?.code ?? ''} (LIFO)`}
                  </button>
                  <button type="button" disabled={submitting} onClick={() => setMovementType(null)} className="text-xs text-slate-600">Hủy</button>
                </form>
              )}

              <div className="mt-3 overflow-x-auto">
                <table role="table" className="responsive-table w-full text-left border-collapse">
                  <thead role="rowgroup">
                    <tr role="row" className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th role="columnheader" className="py-2 pr-3">Thời gian</th>
                      <th role="columnheader" className="py-2 pr-3">Bãi</th>
                      <th role="columnheader" className="py-2 pr-3">Loại</th>
                      <th role="columnheader" className="py-2 pr-3 text-right">Số thanh</th>
                      <th role="columnheader" className="py-2 pr-3 text-right">Tầng</th>
                      <th role="columnheader" className="py-2">Diễn giải</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-slate-100 text-xs">
                    {rows.length === 0 && (
                      <tr role="row"><td colSpan={6} className="py-3 text-slate-500">Chưa có dữ liệu.</td></tr>
                    )}
                    {rows.map((mov) => (
                      <tr role="row" key={mov.id} className="hover:bg-slate-50">
                        <td role="cell" data-label="Th?i gian" className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(mov.createdAt).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td role="cell" data-label="B?i" className="py-2.5 pr-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {mov.yardCode}
                        </td>
                        <td role="cell" data-label="Lo?i" className="py-2.5 pr-3 whitespace-nowrap">
                          <span
                            className={
                              mov.movementType === 'Inbound'
                                ? 'font-medium text-emerald-700'
                                : 'font-medium text-amber-700'
                            }
                          >
                            {mov.movementType === 'Inbound' ? 'Nhập bãi' : 'Cấp dây chuyền'}
                          </span>
                        </td>
                        <td role="cell" data-label="S? thanh" className="py-2.5 pr-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                          {mov.movementType === 'Inbound' ? `+${mov.quantity}` : `−${mov.quantity}`}
                        </td>
                        <td role="cell" data-label="T?ng" className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-600">
                          T{mov.topTierAffected}
                        </td>
                        <td role="cell" data-label="Di?n gi?i" data-wide className="py-2.5 text-slate-600">{mov.referenceNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
