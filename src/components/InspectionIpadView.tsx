import React, { useState } from 'react';
import { Check, CheckCheck, Tablet, X } from 'lucide-react';
import type { AppSnapshot, CheckStatus, Project } from '../types/rail';

interface InspectionIpadViewProps {
  snapshot: AppSnapshot;
  activeProject: Project;
  onInspect: (
    weldId: string,
    payload: {
      straightnessStatus?: CheckStatus;
      straightnessDevMm?: number | null;
      ultrasonicStatus?: CheckStatus;
      inspectorName: string;
    }
  ) => Promise<void>;
}

export const InspectionIpadView: React.FC<InspectionIpadViewProps> = ({
  snapshot,
  activeProject,
  onInspect,
}) => {
  const [filterMode, setFilterMode] = useState<'pending' | 'all' | 'fail'>('pending');
  const [inspectorName, setInspectorName] = useState('KS. Trần Quốc Hải');
  const [defaultDevMm, setDefaultDevMm] = useState(0.14);
  const [busyId, setBusyId] = useState<string | null>(null);

  const projectBarsMap = new Map(
    snapshot.lwrBars
      .filter((b) => b.projectId === activeProject.id)
      .map((b) => [b.id, b])
  );

  const allWelds = snapshot.welds
    .filter((w) => w.projectId === activeProject.id)
    .sort((a, b) => new Date(b.weldedAt).getTime() - new Date(a.weldedAt).getTime());

  const pendingCount = allWelds.filter(
    (w) => w.straightnessStatus === 'Pending' || w.ultrasonicStatus === 'Pending'
  ).length;
  const failCount = allWelds.filter(
    (w) => w.straightnessStatus === 'Fail' || w.ultrasonicStatus === 'Fail'
  ).length;

  const filteredWelds = allWelds.filter((w) => {
    if (filterMode === 'pending') {
      return w.straightnessStatus === 'Pending' || w.ultrasonicStatus === 'Pending';
    }
    if (filterMode === 'fail') {
      return w.straightnessStatus === 'Fail' || w.ultrasonicStatus === 'Fail';
    }
    return true;
  });

  async function handleUpdate(
    weldId: string,
    payload: {
      straightnessStatus?: CheckStatus;
      straightnessDevMm?: number | null;
      ultrasonicStatus?: CheckStatus;
    }
  ) {
    setBusyId(weldId);
    try {
      await onInspect(weldId, { ...payload, inspectorName });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Thanh điều khiển chế độ iPad tại trạm nghiệm thu */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-slate-100 rounded-md text-slate-700 shrink-0">
            <Tablet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Trạm Nghiệm Thu Mối Hàn — Chế Độ Màn Hình iPad
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bố trí nút chạm kích thước lớn tại vị trí sau máy nắn thẳng & siêu âm — bấm Đạt ngay khi hoàn tất mối hàn
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500">
              Kỹ sư nghiệm thu (QC / TVGS)
            </label>
            <input
              type="text"
              value={inspectorName}
              onChange={(e) => setInspectorName(e.target.value)}
              className="mt-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md w-44"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">
              Sai lệch độ thẳng mặc định (mm)
            </label>
            <input
              type="number"
              step={0.01}
              min={0}
              max={0.5}
              value={defaultDevMm}
              onChange={(e) => setDefaultDevMm(Number(e.target.value))}
              className="mt-1 px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md w-28"
            />
          </div>
        </div>
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setFilterMode('pending')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterMode === 'pending'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chờ nghiệm thu ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('fail')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterMode === 'fail'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Không đạt ({failCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả mối hàn ({allWelds.length})
          </button>
        </div>

        <span className="text-xs text-slate-500 tabular-nums">
          Tiêu chuẩn ĐSTĐC: Độ thẳng mặt lăn ≤ +0.30 / −0.10 mm trên thước 1m · Siêu âm không khuyết tật
        </span>
      </div>

      {/* Lưới thẻ chạm iPad lớn (>= 48px touch targets) */}
      {filteredWelds.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            Không có mối hàn nào trong danh sách lọc hiện tại
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Tất cả mối hàn đã được nghiệm thu hoặc bạn có thể chuyển sang tab “Hàn ray & Camera AI” để tạo mối hàn mới.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredWelds.slice(0, 24).map((weld) => {
            const bar = projectBarsMap.get(weld.lwrBarId);
            const bothPass =
              weld.straightnessStatus === 'Pass' && weld.ultrasonicStatus === 'Pass';
            const isBusy = busyId === weld.id;

            return (
              <div
                key={weld.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                      <span>{bar?.identifier ?? weld.lwrBarId}</span>
                      <span>·</span>
                      <span>Mối #{String(weld.sequenceNo).padStart(2, '0')}</span>
                      <span>·</span>
                      <span>{weld.sourceMode === 'CameraAi' ? 'Camera AI' : 'Thủ công'}</span>
                    </div>
                    <h3 className="text-lg font-bold font-mono text-slate-900 mt-1">
                      {weld.weldCode}
                    </h3>
                  </div>

                  <div className="text-right text-xs tabular-nums">
                    <span
                      className={`font-semibold ${
                        bothPass
                          ? 'text-emerald-700'
                          : weld.straightnessStatus === 'Fail' || weld.ultrasonicStatus === 'Fail'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {bothPass
                        ? 'Nghiệm thu đạt'
                        : weld.straightnessStatus === 'Fail' || weld.ultrasonicStatus === 'Fail'
                          ? 'Cần xử lý lại'
                          : 'Đang chờ chấm'}
                    </span>
                    <div className="text-slate-500 font-mono mt-0.5">
                      {new Date(weld.weldedAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                <details>
                  <summary className="cursor-pointer rounded-md bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
                    {bothPass ? 'Cập nhật kết quả nghiệm thu' : 'Thêm kết quả nghiệm thu'}
                  </summary>
                  <div className="mt-3 space-y-3">
                  {/* Hạng mục 1: Độ thẳng */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">1. Độ thẳng mối hàn</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {weld.straightnessDevMm != null
                          ? `Đo thực tế: ${weld.straightnessDevMm.toFixed(2)} mm`
                          : 'Chưa ghi nhận kết quả đo'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdate(weld.id, {
                            straightnessStatus: 'Pass',
                            straightnessDevMm: defaultDevMm,
                          })
                        }
                        className={`min-h-[48px] px-4 text-xs font-semibold rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          weld.straightnessStatus === 'Pass'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-600 hover:text-emerald-700'
                        }`}
                      >
                        <Check className="w-4 h-4" /> Đạt
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdate(weld.id, {
                            straightnessStatus: 'Fail',
                            straightnessDevMm: 0.48,
                          })
                        }
                        className={`min-h-[48px] px-3.5 text-xs font-semibold rounded-md border inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                          weld.straightnessStatus === 'Fail'
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-red-600 hover:text-red-700'
                        }`}
                      >
                        <X className="w-4 h-4" /> Không đạt
                      </button>
                    </div>
                  </div>

                  {/* Hạng mục 2: Siêu âm */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">2. Siêu âm (NDT)</p>
                      <p className="text-xs text-slate-500">
                        Kiểm tra khuyết tật nấm, bụng, đế ray
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdate(weld.id, { ultrasonicStatus: 'Pass' })}
                        className={`min-h-[48px] px-4 text-xs font-semibold rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          weld.ultrasonicStatus === 'Pass'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-600 hover:text-emerald-700'
                        }`}
                      >
                        <Check className="w-4 h-4" /> Đạt
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdate(weld.id, { ultrasonicStatus: 'Fail' })}
                        className={`min-h-[48px] px-3.5 text-xs font-semibold rounded-md border inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                          weld.ultrasonicStatus === 'Fail'
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-red-600 hover:text-red-700'
                        }`}
                      >
                        <X className="w-4 h-4" /> Không đạt
                      </button>
                    </div>
                  </div>
                </div>

                </details>

                {/* Nút chạm nhanh đạt cả 2 hạng mục */}
                {!bothPass && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleUpdate(weld.id, {
                        straightnessStatus: 'Pass',
                        straightnessDevMm: defaultDevMm,
                        ultrasonicStatus: 'Pass',
                      })
                    }
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                  >
                    <CheckCheck className="w-4 h-4" />
                    Xác nhận Đạt cả Độ thẳng & Siêu âm (1 chạm)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
