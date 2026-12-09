import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { AppSnapshot, Project } from '../types/rail';
import { AddNewButton } from './AddNewButton';

interface BbntExportViewProps {
  onAddWeld: (barId: string) => void;
  snapshot: AppSnapshot;
  activeProject: Project;
}

export const BbntExportView: React.FC<BbntExportViewProps> = ({
  onAddWeld,
  snapshot,
  activeProject,
}) => {
  const projectBars = snapshot.lwrBars.filter((b) => b.projectId === activeProject.id);
  const [selectedBarId, setSelectedBarId] = useState<string>(
    projectBars.find((b) => b.status === 'StoredInYard')?.id ?? projectBars[0]?.id ?? ''
  );

  const selectedBar = projectBars.find((b) => b.id === selectedBarId) ?? projectBars[0];
  const machine = snapshot.machines.find((m) => m.id === activeProject.assignedMachineId);

  const barWelds = snapshot.welds
    .filter((w) => w.lwrBarId === selectedBar?.id)
    .sort((a, b) => a.sequenceNo - b.sequenceNo);

  const passedCount = barWelds.filter(
    (w) => w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass'
  ).length;

  const isFullyQualified =
    selectedBar != null &&
    barWelds.length === selectedBar.expectedWelds &&
    passedCount === selectedBar.expectedWelds;

  function handleExportCsv() {
    if (!selectedBar) return;
    const headers = [
      'STT',
      'MaMoiHan',
      'MaThanhLWR',
      'NguonNhap',
      'LucKep_kN',
      'DongHan_A',
      'Chon_mm',
      'DoThang_Status',
      'SaiLech_mm',
      'SieuAm_Status',
      'ThoHan',
      'KySuQC',
      'ThoiGianHan',
    ];
    const rows = barWelds.map((w) => [
      w.sequenceNo,
      w.weldCode,
      selectedBar.identifier,
      w.sourceMode,
      w.clampForceKn,
      w.weldCurrentA,
      w.upsetDistanceMm,
      w.straightnessStatus,
      w.straightnessDevMm ?? '',
      w.ultrasonicStatus,
      `"${w.welderName}"`,
      `"${w.inspectorName ?? ''}"`,
      w.weldedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BBNT-${selectedBar.identifier}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Thanh chọn thanh LWR & thao tác xuất BBNT */}
      <div className="no-print bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="max-w-full">
            <label className="block text-[11px] font-medium text-slate-500">
              Chọn thanh ray hàn dài LWR để xuất BBNT (1 biên bản / 1 thanh LWR)
            </label>
            <select
              value={selectedBar?.id ?? ''}
              onChange={(e) => setSelectedBarId(e.target.value)}
              className="mt-1 max-w-full px-3 py-1.5 text-sm font-mono font-semibold border border-slate-300 rounded-md bg-white"
            >
              {projectBars.map((bar) => {
                const ws = snapshot.welds.filter((w) => w.lwrBarId === bar.id);
                const ok = ws.filter(
                  (w) => w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass'
                ).length;
                return (
                  <option key={bar.id} value={bar.id}>
                    {bar.identifier} ({bar.lengthM}m · {ok}/{bar.expectedWelds} mối đạt)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!selectedBar}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Xuất CSV ({barWelds.length} mối)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!selectedBar}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" /> In / Xuất PDF BBNT
          </button>
        </div>
      </div>

      {/* Bản xem trước Biên bản nghiệm thu chuẩn */}
      {selectedBar && (
        <article className="print-only-sheet bg-white border border-slate-200 rounded-lg p-4 sm:p-8 max-w-5xl mx-auto text-slate-900">
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-center pb-5 border-b border-slate-300">
            <div className="text-left">
              <p className="text-xs font-semibold text-slate-700">
                DỰ ÁN: {activeProject.name.toUpperCase()}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Tuyến: {activeProject.routeName}
              </p>
              <p className="text-xs font-mono text-slate-600 mt-1">
                Số hiệu BBNT: <strong>BBNT-{selectedBar.identifier}</strong>
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
              <p className="text-xs font-semibold underline underline-offset-4 mt-0.5">
                Độc lập – Tự do – Hạnh phúc
              </p>
              <p className="text-xs text-slate-500 mt-1.5 italic">
                Ngày xuất biên bản: {new Date().toLocaleDateString('vi-VN')}
              </p>
            </div>
          </div>

          <div className="text-center my-6">
            <h2 className="text-lg font-bold tracking-tight">
              BIÊN BẢN NGHIỆM THU MỐI HÀN THANH RAY HÀN DÀI (LWR)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Áp dụng cho dây chuyền Nhà máy hàn ray cố định FBW — Đường sắt tốc độ cao
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs bg-slate-50 border border-slate-200 rounded-md p-4 mb-6">
            <div>
              Mã nhận diện thanh LWR:{' '}
              <strong className="font-mono text-slate-900">{selectedBar.identifier}</strong>
            </div>
            <div>
              Chiều dài thanh LWR:{' '}
              <strong className="font-mono tabular-nums">
                {selectedBar.lengthM} m ({selectedBar.lengthM / 25} thanh ray 25m)
              </strong>
            </div>
            <div>
              Thiết bị hàn cố định:{' '}
              <strong>
                {machine?.name ?? 'Nhà máy hàn ray FBW'} ({machine?.code})
              </strong>
            </div>
            <div>
              Cơ cấu kẹp: <strong>{machine?.clampMechanism ?? 'Kẹp nấm ray và đế ray'}</strong>
            </div>
            <div>
              Tổng số mối hàn theo thiết kế:{' '}
              <strong className="font-mono tabular-nums">
                {selectedBar.expectedWelds} mối hàn / 1 biên bản
              </strong>
            </div>
            <div>
              Kết quả nghiệm thu tổng hợp:{' '}
              <strong className={isFullyQualified ? 'text-emerald-700' : 'text-amber-700'}>
                {isFullyQualified
                  ? `ĐẠT YÊU CẦU (${passedCount}/${selectedBar.expectedWelds} mối đạt)`
                  : `CHƯA HOÀN TẤT (${passedCount}/${selectedBar.expectedWelds} mối đạt)`}
              </strong>
            </div>
          </div>

          <div className="no-print mb-3 flex justify-end">
            <AddNewButton
              aria-label="Thêm mới mối hàn cho biên bản"
              disabled={barWelds.length >= selectedBar.expectedWelds}
              onClick={() => onAddWeld(selectedBar.id)}
            />
          </div>
          <div className="overflow-x-auto">
            <table role="table" className="responsive-table w-full text-left border-collapse border border-slate-300 text-xs">
              <thead role="rowgroup">
                <tr role="row" className="bg-slate-100 text-slate-700">
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-center">STT</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2">Mã mối hàn</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2">Nguồn ghi</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-right">Lực kẹp (kN)</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-right">Dòng hàn (A)</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-right">Chồn (mm)</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-center">Độ thẳng</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-center">Siêu âm NDT</th>
                  <th role="columnheader" className="border border-slate-300 px-2.5 py-2 text-center">Kết luận</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {barWelds.map((w) => {
                  const ok = w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass';
                  return (
                    <tr role="row" key={w.id}>
                      <td role="cell" data-label="STT" className="border border-slate-300 px-2.5 py-1.5 text-center font-mono tabular-nums">
                        {w.sequenceNo}
                      </td>
                      <td role="cell" data-label="M? m?i h?n" className="border border-slate-300 px-2.5 py-1.5 font-mono font-semibold">
                        {w.weldCode}
                      </td>
                      <td role="cell" data-label="Ngu?n ghi" className="border border-slate-300 px-2.5 py-1.5">
                        {w.sourceMode === 'CameraAi' ? 'Camera AI' : 'Thủ công'}
                      </td>
                      <td role="cell" data-label="L?c k?p (kN)" className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                        {w.clampForceKn}
                      </td>
                      <td role="cell" data-label="D?ng h?n (A)" className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                        {w.weldCurrentA.toLocaleString('vi-VN')}
                      </td>
                      <td role="cell" data-label="Ch?n (mm)" className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                        {w.upsetDistanceMm.toFixed(1)}
                      </td>
                      <td role="cell" data-label="?? th?ng" className="border border-slate-300 px-2.5 py-1.5 text-center font-mono tabular-nums">
                        {w.straightnessStatus === 'Pass'
                          ? `Đạt (${w.straightnessDevMm ?? 0.14}mm)`
                          : w.straightnessStatus === 'Fail'
                            ? 'Không đạt'
                            : 'Chờ'}
                      </td>
                      <td role="cell" data-label="Si?u ?m NDT" className="border border-slate-300 px-2.5 py-1.5 text-center">
                        {w.ultrasonicStatus === 'Pass'
                          ? 'Đạt'
                          : w.ultrasonicStatus === 'Fail'
                            ? 'Không đạt'
                            : 'Chờ'}
                      </td>
                      <td role="cell" data-label="K?t lu?n"
                        className={`border border-slate-300 px-2.5 py-1.5 text-center font-semibold ${
                          ok ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {ok ? 'ĐẠT' : 'CHƯA ĐẠT'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Khung ký xác nhận */}
          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 mt-8 pt-4 text-center text-xs">
            <div>
              <p className="font-semibold">ĐẠI DIỆN NHÀ MÁY HÀN RAY</p>
              <p className="text-slate-500 mt-0.5">(Ký, ghi rõ họ tên)</p>
              <div className="h-16" />
              <p className="font-medium">Nguyễn Văn Minh</p>
            </div>
            <div>
              <p className="font-semibold">KỸ SƯ QC / SIÊU ÂM NDT</p>
              <p className="text-slate-500 mt-0.5">(Ký, ghi rõ họ tên)</p>
              <div className="h-16" />
              <p className="font-medium">KS. Trần Quốc Hải</p>
            </div>
            <div>
              <p className="font-semibold">TƯ VẤN GIÁM SÁT</p>
              <p className="text-slate-500 mt-0.5">(Ký, đóng dấu xác nhận)</p>
              <div className="h-16" />
              <p className="font-medium text-slate-400">....................................</p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
