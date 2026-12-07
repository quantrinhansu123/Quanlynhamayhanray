import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Save, Settings2, Sliders } from 'lucide-react';
import {
  calculateYardCapacity,
  weldsPerLwr,
  type AppSnapshot,
  type Project,
} from '../types/rail';

interface OverviewAndConfigViewProps {
  snapshot: AppSnapshot;
  activeProject: Project;
  onAssignMachine: (projectId: string, machineId: string) => Promise<void>;
  onSaveConfig: (
    projectId: string,
    payload: Project['config'] & { designRail25mQty: number }
  ) => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

const PROCESS_STAGES = [
  { step: '01', name: 'Bãi chứa ray 25m', managed: true, note: 'Xếp 11 tầng, quản lý ra vào', tab: 'yard25m' },
  { step: '02', name: 'Mài tiếp xúc tự động', managed: false, note: 'Tự động — bỏ qua quản lý', tab: null },
  { step: '03', name: 'Máy hàn cố định FBW', managed: true, note: 'Kẹp nấm & đế ray + Camera AI', tab: 'welding' },
  { step: '04', name: 'Mài thô tự động', managed: false, note: 'Tự động — bỏ qua quản lý', tab: null },
  { step: '05', name: 'Xử lý nhiệt mối hàn', managed: true, note: 'Thường hóa đồng đều tổ chức', tab: 'welding' },
  { step: '06', name: 'Nắn thẳng mối hàn', managed: true, note: 'Hiệu chỉnh độ thẳng đứng/ngang', tab: 'qc' },
  { step: '07', name: 'Mài hoàn thiện tự động', managed: false, note: 'Tự động — bỏ qua quản lý', tab: null },
  { step: '08', name: 'Nghiệm thu & BBNT', managed: true, note: 'Độ thẳng + Siêu âm (iPad) → BBNT', tab: 'qc' },
  { step: '09', name: 'Lưu bãi LWR & Lắp đặt', managed: true, note: '250–500m → Đoàn tàu → Lý trình', tab: 'lwr' },
];

export const OverviewAndConfigView: React.FC<OverviewAndConfigViewProps> = ({
  snapshot,
  activeProject,
  onAssignMachine,
  onSaveConfig,
  onNavigateTab,
}) => {
  const [form, setForm] = useState({
    ...activeProject.config,
    designRail25mQty: activeProject.designRail25mQty,
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm({
      ...activeProject.config,
      designRail25mQty: activeProject.designRail25mQty,
    });
  }, [activeProject]);

  const assignedMachine = snapshot.machines.find(
    (m) => m.id === activeProject.assignedMachineId
  );
  const isPlantModuleActive = assignedMachine?.machineType === 'WeldingPlant';

  const projectYards25 = snapshot.yards25m.filter((y) => y.projectId === activeProject.id);
  const totalStock25m = projectYards25.reduce((s, y) => s + y.currentCount, 0);
  const projectBars = snapshot.lwrBars.filter((b) => b.projectId === activeProject.id);
  const projectWelds = snapshot.welds.filter((w) => w.projectId === activeProject.id);
  const passedWelds = projectWelds.filter(
    (w) => w.straightnessStatus === 'Pass' && w.ultrasonicStatus === 'Pass'
  ).length;
  const installedCount = snapshot.installations.filter(
    (i) => i.projectId === activeProject.id
  ).length;

  const previewCap25 = calculateYardCapacity(form.yard25mBaseCount, form.yard25mTiers);
  const previewCapLwr = calculateYardCapacity(form.yardLwrBaseCount, form.yardLwrTiers);
  const previewWeldsPerLwr = weldsPerLwr(form.lwrLengthM);

  async function handleSubmitConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(activeProject.id, form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI tổng hợp dự án */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Tồn bãi ray 25m</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
            {totalStock25m.toLocaleString('vi-VN')}
            <span className="text-sm font-normal text-slate-500 ml-1">
              / {activeProject.designRail25mQty.toLocaleString('vi-VN')} thanh
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {(totalStock25m * 25).toLocaleString('vi-VN')} m dài · {projectYards25.length} bãi chứa
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Mối hàn FBW cố định</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
            {passedWelds}
            <span className="text-sm font-normal text-slate-500 ml-1">
              / {projectWelds.length} mối đạt
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Chuẩn {activeProject.config.lwrLengthM}m = {weldsPerLwr(activeProject.config.lwrLengthM)} mối / thanh LWR
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Thanh ray dài LWR</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
            {projectBars.length}
            <span className="text-sm font-normal text-slate-500 ml-1">thanh</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {projectBars.filter((b) => b.status === 'StoredInYard').length} lưu bãi ·{' '}
            {projectBars.filter((b) => b.status === 'Dispatched').length} chờ lắp
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Đã lắp đặt ra tuyến</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
            {installedCount}
            <span className="text-sm font-normal text-slate-500 ml-1">thanh LWR</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Tổng {(installedCount * activeProject.config.lwrLengthM).toLocaleString('vi-VN')} m ray đơn
          </p>
        </div>
      </div>

      {/* Mục 2: Quy trình tổng thể 9 công đoạn */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Quy trình công nghệ nhà máy hàn ray cố định (FBW)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Máy hàn cố định kẹp nấm ray và đế ray · Các công đoạn mài tự động được lược bỏ khi nhập liệu quản lý
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            6 công đoạn quản lý · 3 công đoạn mài tự động
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-9 gap-2.5 mt-4">
          {PROCESS_STAGES.map((stage) => {
            const interactive = stage.managed && stage.tab;
            return (
              <button
                key={stage.step}
                type="button"
                disabled={!interactive}
                onClick={() => interactive && stage.tab && onNavigateTab(stage.tab)}
                className={`text-left p-3 rounded-md border transition-colors ${
                  stage.managed
                    ? 'bg-slate-50/70 border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer'
                    : 'bg-slate-50/30 border-dashed border-slate-200 text-slate-400 cursor-default'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className={stage.managed ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                    {stage.step}
                  </span>
                  {stage.managed && <ArrowRight className="w-3.5 h-3.5 text-slate-400" />}
                </div>
                <p
                  className={`text-xs font-semibold mt-1.5 leading-snug ${
                    stage.managed ? 'text-slate-900' : 'text-slate-400 line-through decoration-slate-300'
                  }`}
                >
                  {stage.name}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">{stage.note}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mục 4 & Mục 5: Cơ chế gán máy kích hoạt Module & Cấu hình tham số */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Mục 4: Tích hợp lựa chọn Module theo danh sách Máy hàn */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Settings2 className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Lựa chọn Module theo Máy hàn gán cho Dự án
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-3 leading-relaxed">
              Khi dự án được gán thiết bị thuộc nhóm <strong>“Nhà máy hàn ray”</strong> (máy hàn FBW cố định
              kẹp nấm và đế ray), hệ thống tự động kích hoạt quy trình 6 phân hệ đặc thù (bãi 25m, Camera AI,
              iPad QC, BBNT theo thanh LWR, bãi LWR, lắp đặt lý trình).
            </p>

            <div className="mt-4 space-y-2.5">
              {snapshot.machines.map((machine) => {
                const selected = machine.id === activeProject.assignedMachineId;
                const isPlant = machine.machineType === 'WeldingPlant';
                return (
                  <button
                    key={machine.id}
                    type="button"
                    onClick={() => onAssignMachine(activeProject.id, machine.id)}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{machine.name}</span>
                      <span className="text-xs font-mono text-slate-500 shrink-0">{machine.code}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {machine.clampMechanism}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className={isPlant ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                        {isPlant
                          ? 'Nhóm: Nhà máy hàn ray → Kích hoạt Module ĐSTĐC'
                          : 'Nhóm: Máy hàn di động → Quy trình tiêu chuẩn'}
                      </span>
                      {selected && (
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                          <Check className="w-3.5 h-3.5" /> Đang gán
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
            Trạng thái dự án <strong className="text-slate-900">{activeProject.code}</strong>:{' '}
            <span className={isPlantModuleActive ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
              {isPlantModuleActive
                ? 'Đang chạy Module Nhà máy hàn ray ĐSTĐC'
                : 'Chưa bật Module Nhà máy hàn ray (đang gán máy di động)'}
            </span>
          </div>
        </section>

        {/* Mục 5: Cấu hình tham số bãi chứa, chiều dài thanh LWR & ngưỡng Camera AI */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Thông số thiết kế bãi chứa & thanh LWR
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    yard25mBaseCount: 24,
                    yard25mTiers: 11,
                    yardLwrBaseCount: 18,
                    yardLwrTiers: 11,
                  }))
                }
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap shrink-0"
              >
                Mẫu vận hành (24 / 18)
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    yard25mBaseCount: 103,
                    yard25mTiers: 11,
                    yardLwrBaseCount: 102,
                    yardLwrTiers: 11,
                  }))
                }
                className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors whitespace-nowrap shrink-0"
              >
                Tỉ lệ bản vẽ (103 / 102)
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmitConfig} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Số bãi chứa ray 25m
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={form.yard25mCount}
                  onChange={(e) => setForm({ ...form, yard25mCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lớp đáy bãi 25m (thanh)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={form.yard25mBaseCount}
                  onChange={(e) => setForm({ ...form, yard25mBaseCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tổng tầng xếp 25m
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.min(15, form.yard25mBaseCount)}
                  value={form.yard25mTiers}
                  onChange={(e) => setForm({ ...form, yard25mTiers: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Số bãi chứa ray dài LWR
                </label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={form.yardLwrCount}
                  onChange={(e) => setForm({ ...form, yardLwrCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lớp đáy bãi LWR (thanh)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={form.yardLwrBaseCount}
                  onChange={(e) => setForm({ ...form, yardLwrBaseCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tổng tầng xếp LWR
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.min(15, form.yardLwrBaseCount)}
                  value={form.yardLwrTiers}
                  onChange={(e) => setForm({ ...form, yardLwrTiers: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Chiều dài thanh LWR (L)
                </label>
                <select
                  value={form.lwrLengthM}
                  onChange={(e) => setForm({ ...form, lwrLengthM: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md bg-white focus:outline-none focus:border-blue-600"
                >
                  {[250, 275, 300, 325, 350, 375, 400, 425, 450, 475, 500].map((len) => (
                    <option key={len} value={len}>
                      {len} m ({weldsPerLwr(len)} mối hàn)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Ngưỡng nhiệt Camera AI (°C)
                </label>
                <input
                  type="number"
                  step={10}
                  value={form.thermalThresholdC}
                  onChange={(e) => setForm({ ...form, thermalThresholdC: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Ngưỡng gồ ghề mối hàn (mm)
                </label>
                <input
                  type="number"
                  step={0.1}
                  value={form.roughnessThresholdMm}
                  onChange={(e) =>
                    setForm({ ...form, roughnessThresholdMm: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {/* Bảng kiểm tra công thức trực tiếp */}
            <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
              <div>
                Sức chứa mỗi bãi 25m:{' '}
                <strong className="font-mono text-slate-900">
                  {previewCap25.toLocaleString('vi-VN')} thanh
                </strong>
              </div>
              <div>
                Sức chứa mỗi bãi LWR:{' '}
                <strong className="font-mono text-slate-900">
                  {previewCapLwr.toLocaleString('vi-VN')} thanh
                </strong>
              </div>
              <div>
                Công thức n = L/25 − 1:{' '}
                <strong className="font-mono text-blue-700">
                  {previewWeldsPerLwr} mối / thanh {form.lwrLengthM}m
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-emerald-700 font-medium">
                {savedNotice ? 'Đã lưu cấu hình và đồng bộ sức chứa bãi chứa.' : ''}
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Đang lưu...' : 'Lưu cấu hình nhà máy'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
