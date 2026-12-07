import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Code2,
  Download,
  FileSpreadsheet,
  Flame,
  Layers,
  LayoutDashboard,
  MapPin,
  Menu,
  RotateCcw,
  Tablet,
  TrainTrack,
  X,
} from 'lucide-react';
import type { AppSnapshot, CheckStatus, Project, RailSide } from './types/rail';
import { OverviewAndConfigView } from './components/OverviewAndConfigView';
import { Yard25mView } from './components/Yard25mView';
import { WeldingLogView } from './components/WeldingLogView';
import { InspectionIpadView } from './components/InspectionIpadView';
import { BbntExportView } from './components/BbntExportView';
import { LwrYardView } from './components/LwrYardView';
import { InstallationView } from './components/InstallationView';
import { RustProjectExplorer } from './components/RustProjectExplorer';

type NavTab =
  | 'overview'
  | 'yard25m'
  | 'welding'
  | 'qc'
  | 'bbnt'
  | 'lwr'
  | 'install'
  | 'rust';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  plantOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Tổng quan & Cấu hình', icon: LayoutDashboard },
  { id: 'yard25m', label: '1. Bãi ray 25m (11 tầng)', plantOnly: true, icon: Layers },
  { id: 'welding', label: '2. Hàn ray & Camera AI', plantOnly: true, icon: Flame },
  { id: 'qc', label: '3. Nghiệm thu (iPad)', plantOnly: true, icon: Tablet },
  { id: 'bbnt', label: '4. Xuất BBNT thanh LWR', plantOnly: true, icon: FileSpreadsheet },
  { id: 'lwr', label: '5. Bãi ray hàn dài LWR', plantOnly: true, icon: TrainTrack },
  { id: 'install', label: '6. Quản lý lắp đặt', plantOnly: true, icon: MapPin },
  { id: 'rust', label: 'Mã nguồn Dự án Rust', icon: Code2 },
];

export default function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Không thể tải dữ liệu từ máy chủ');
      const data = (await res.json()) as AppSnapshot;
      setSnapshot(data);
      setActiveProjectId((prev) => prev || data.projects[0]?.id || '');
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Lỗi kết nối');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const activeProject =
    snapshot?.projects.find((p) => p.id === activeProjectId) ?? snapshot?.projects[0];
  const assignedMachine = snapshot?.machines.find(
    (m) => m.id === activeProject?.assignedMachineId
  );
  const isPlantModuleActive = assignedMachine?.machineType === 'WeldingPlant';

  async function apiPost<T>(url: string, body?: unknown, method: 'POST' | 'PUT' | 'PATCH' = 'POST'): Promise<T> {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Yêu cầu thất bại');
    }
    if (data.state) {
      setSnapshot(data.state as AppSnapshot);
    }
    return data as T;
  }

  async function handleAssignMachine(projectId: string, machineId: string) {
    await apiPost(`/api/projects/${projectId}/assign-machine`, { machineId });
  }

  async function handleSaveConfig(
    projectId: string,
    payload: Project['config'] & { designRail25mQty: number }
  ) {
    await apiPost(`/api/projects/${projectId}/config`, payload, 'PUT');
  }

  async function handleYard25mMovement(
    yardId: string,
    payload: {
      movementType: 'Inbound' | 'FeedToLine';
      quantity: number;
      referenceNote: string;
      operatorName: string;
    }
  ) {
    await apiPost(`/api/yards-25m/${yardId}/movement`, payload);
  }

  async function handleSetFeeder(yardId: string) {
    await apiPost(`/api/yards-25m/${yardId}/set-feeder`);
  }

  async function handleCreateLwr(projectId: string, lengthM: number) {
    await apiPost('/api/lwr', { projectId, lengthM });
  }

  async function handleRecordManualWeld(payload: {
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
  }) {
    await apiPost('/api/welds/manual', payload);
  }

  const handleCameraAiTrigger = useCallback(
    async (payload: {
      projectId: string;
      lwrBarId: string;
      sourceYard25mId: string | null;
      thermalPeakC: number;
      baseRailTempC: number;
      surfaceRoughnessMm: number;
      welderName: string;
      shiftName: string;
    }) => {
      const data = await apiPost<{
        decision: { accepted: boolean; reason: string };
        weld?: { weldCode: string } | null;
        error?: string | null;
      }>('/api/welds/camera-ai', payload);
      return {
        accepted: data.decision.accepted,
        reason: data.decision.reason,
        weldCode: data.weld?.weldCode ?? null,
        error: data.error ?? null,
      };
    },
    []
  );

  async function handleInspect(
    weldId: string,
    payload: {
      straightnessStatus?: CheckStatus;
      straightnessDevMm?: number | null;
      ultrasonicStatus?: CheckStatus;
      inspectorName: string;
    }
  ) {
    await apiPost(`/api/welds/${weldId}/inspection`, payload, 'PATCH');
  }

  async function handleTransferLwr(
    lwrId: string,
    payload: { action: 'StoreInYard' | 'Dispatch'; yardLwrId?: string }
  ) {
    await apiPost(`/api/lwr/${lwrId}/transfer`, payload);
  }

  async function handleCreateInstallation(payload: {
    projectId: string;
    lwrBarId: string;
    trackLine: string;
    railSide: RailSide;
    startChainageM: number;
    installedBy: string;
  }) {
    await apiPost('/api/installations', payload);
  }

  async function handleResetDemo() {
    const res = await fetch('/api/state/reset', { method: 'POST' });
    if (res.ok) {
      const fresh = (await res.json()) as AppSnapshot;
      setSnapshot(fresh);
      setActiveProjectId(fresh.projects[0]?.id || '');
    }
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 w-full max-w-md space-y-3">
          <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-3 w-3/4 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !snapshot || !activeProject) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-md text-center space-y-3">
          <p className="text-sm font-semibold text-red-700">{loadError || 'Không có dữ liệu hệ thống'}</p>
          <button
            type="button"
            onClick={loadState}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-4 border-b border-slate-200">
        <div className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Nhà Máy Hàn Ray ĐSTĐC
        </div>
        <div className="text-[11px] text-slate-500 mt-0.5">
          FBW cố định · Dự án Rust
        </div>
      </div>

      {/* Bộ chọn Dự án */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <label className="block text-[11px] font-medium text-slate-500 mb-1">
          Dự án đang thao tác
        </label>
        <select
          value={activeProject.id}
          onChange={(e) => {
            setActiveProjectId(e.target.value);
            setActiveTab('overview');
          }}
          className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
        >
          {snapshot.projects.map((p) => {
            const m = snapshot.machines.find((mac) => mac.id === p.assignedMachineId);
            const tag = m?.machineType === 'WeldingPlant' ? '[Nhà máy hàn ray]' : '[Di động]';
            return (
              <option key={p.id} value={p.id}>
                {p.code} {tag}
              </option>
            );
          })}
        </select>
        <p className="text-[11px] text-slate-500 mt-1.5 leading-snug line-clamp-2">
          {activeProject.name}
        </p>
      </div>

      {/* Menu điều hướng */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const locked = item.plantOnly && !isPlantModuleActive;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs rounded-md transition-colors text-left ${
                active
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : locked
                    ? 'text-slate-400 hover:bg-slate-50'
                    : 'text-slate-700 hover:bg-slate-100 font-medium'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {locked && <span className="text-[10px] font-mono text-slate-400 shrink-0">Khóa</span>}
            </button>
          );
        })}
      </nav>

      {/* Khôi phục dữ liệu mẫu */}
      <div className="p-3 border-t border-slate-200">
        <button
          type="button"
          onClick={handleResetDemo}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Khôi phục dữ liệu mẫu
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar desktop 256px */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Drawer mobile */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Vùng nội dung chính */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb bên trái — 1 hành động chính bên phải */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Mở menu điều hướng"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 font-mono whitespace-nowrap shrink-0">
                {activeProject.code}
              </span>
              <span className="text-slate-300">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {currentNav?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/api/rust-project/download-zip"
              download="rust-rail-welding.zip"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Tải dự án Rust (.zip)
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {/* Nếu dự án đang gán máy di động và người dùng mở phân hệ Nhà máy hàn ray */}
          {currentNav?.plantOnly && !isPlantModuleActive ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-2xl mx-auto text-center space-y-4">
              <div className="inline-flex p-3 rounded-full bg-amber-50 text-amber-700">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Module Nhà máy hàn ray chưa được kích hoạt cho dự án {activeProject.code}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Theo quy tắc Mục 4, dự án hiện đang được gán thiết bị{' '}
                <strong>{assignedMachine?.name}</strong> (máy hàn di động kẹp bụng ray). Để chạy theo
                quy trình 6 phân hệ Nhà máy hàn ray cố định FBW, hãy gán máy thuộc danh sách{' '}
                <strong>“Nhà máy hàn ray”</strong> ở mục Tổng quan & Cấu hình.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                >
                  Đi tới cấu hình gán máy hàn
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewAndConfigView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onAssignMachine={handleAssignMachine}
                  onSaveConfig={handleSaveConfig}
                  onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
                />
              )}
              {activeTab === 'yard25m' && (
                <Yard25mView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onMovement={handleYard25mMovement}
                  onSetFeeder={handleSetFeeder}
                />
              )}
              {activeTab === 'welding' && (
                <WeldingLogView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onCreateLwr={handleCreateLwr}
                  onRecordManualWeld={handleRecordManualWeld}
                  onCameraAiTrigger={handleCameraAiTrigger}
                />
              )}
              {activeTab === 'qc' && (
                <InspectionIpadView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onInspect={handleInspect}
                />
              )}
              {activeTab === 'bbnt' && (
                <BbntExportView snapshot={snapshot} activeProject={activeProject} />
              )}
              {activeTab === 'lwr' && (
                <LwrYardView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onTransferLwr={handleTransferLwr}
                />
              )}
              {activeTab === 'install' && (
                <InstallationView
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onCreateInstallation={handleCreateInstallation}
                />
              )}
              {activeTab === 'rust' && <RustProjectExplorer />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
