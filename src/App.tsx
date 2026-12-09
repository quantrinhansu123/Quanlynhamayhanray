import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Factory,
  LockKeyhole,
  Settings2,
  FileSpreadsheet,
  Flame,
  Layers,
  LayoutDashboard,
  MapPin,
  Menu,
  RotateCcw,
  Tablet,
  TrainTrack,
  Users,
  X,
} from 'lucide-react';
import type { AppSnapshot, CheckStatus, PersonnelInput, Project, RailSide } from './types/rail';
import { OverviewAndConfigView } from './components/OverviewAndConfigView';
import { Yard25mView } from './components/Yard25mView';
import { WeldingLogView } from './components/WeldingLogView';
import { InspectionIpadView } from './components/InspectionIpadView';
import { BbntExportView } from './components/BbntExportView';
import { LwrYardView } from './components/LwrYardView';
import { InstallationView } from './components/InstallationView';
import { PersonnelView } from './components/PersonnelView';
import { ProjectFolderNavigation } from './components/ProjectFolderNavigation';

type NavTab =
  | 'overview'
  | 'settings'
  | 'yard25m'
  | 'welding'
  | 'qc'
  | 'bbnt'
  | 'lwr'
  | 'install'
  | 'personnel';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  group: string;
  plantOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Tổng quan', group: 'Điều hành', icon: LayoutDashboard },
  { id: 'personnel', label: 'Nhân sự', group: 'Điều hành', icon: Users },
  { id: 'yard25m', label: 'Bãi ray 25 m', group: 'Sản xuất', plantOnly: true, icon: Layers },
  { id: 'welding', label: 'Nhật ký hàn ray', group: 'Sản xuất', plantOnly: true, icon: Flame },
  { id: 'qc', label: 'Nghiệm thu mối hàn', group: 'Chất lượng', plantOnly: true, icon: Tablet },
  { id: 'bbnt', label: 'Biên bản nghiệm thu', group: 'Chất lượng', plantOnly: true, icon: FileSpreadsheet },
  { id: 'lwr', label: 'Bãi ray dài LWR', group: 'Vận chuyển và lắp đặt', plantOnly: true, icon: TrainTrack },
  { id: 'install', label: 'Lắp đặt trên tuyến', group: 'Vận chuyển và lắp đặt', plantOnly: true, icon: MapPin },
  { id: 'settings', label: 'Cấu hình dự án', group: 'Quản trị', icon: Settings2 },
];

const NAV_GROUPS = Array.from(new Set(NAV_ITEMS.map((item) => item.group)));

export default function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [entryShortcut, setEntryShortcut] = useState<{ weldBarId?: string; addInstallation?: boolean; addBar?: boolean }>({});
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavigation = useRef<HTMLDialogElement>(null);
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

  useEffect(() => {
    const dialog = mobileNavigation.current;
    if (mobileNavOpen && dialog && !dialog.open) dialog.showModal();
    if (!mobileNavOpen && dialog?.open) dialog.close();
  }, [mobileNavOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileNavOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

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

  const sidebarContent = (projectSelectId: string, mobile = false) => (
    <div className="workspace-sidebar flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Factory className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white">Nhà máy hàn ray</div>
          <div className="text-xs text-slate-400">Đường sắt tốc độ cao</div>
        </div>
        {mobile && (
          <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Đóng menu điều hướng"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mx-3 rounded-xl border border-white/10 bg-white/5 p-3">
        <label htmlFor={projectSelectId} className="mb-1.5 block text-xs font-medium text-slate-400">Dự án hiện tại</label>
        <div className="relative">
          <select
            id={projectSelectId}
            value={activeProject.id}
            onChange={(event) => {
              setActiveProjectId(event.target.value);
              setEntryShortcut({});
              setActiveTab('overview');
              setMobileNavOpen(false);
              if (mobile) window.scrollTo(0, 0);
            }}
            className="w-full appearance-none rounded-lg border border-white/10 bg-slate-900 py-2 pl-3 pr-8 text-sm font-semibold text-white"
          >
            {snapshot.projects.map((project) => (
              <option key={project.id} value={project.id}>{project.code}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
        </div>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300">{activeProject.name}</p>
      </div>

      <nav aria-label="Phân hệ nhà máy" className="flex-1 space-y-4 overflow-y-auto p-3 pt-5">
        {NAV_GROUPS.map((group) => (
          <div key={group}>
            <p className="mb-1.5 px-3 text-xs font-semibold text-slate-400">{group}</p>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map(({ id, label, icon: Icon, plantOnly }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={activeTab === id ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(id);
                    if (id !== activeTab) setEntryShortcut({});
                    setMobileNavOpen(false);
                    if (mobile && id !== activeTab) window.scrollTo(0, 0);
                  }}
                  className="workspace-nav-item"
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">{label}</span>
                  {plantOnly && !isPlantModuleActive && <LockKeyhole className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Chưa kích hoạt" />}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen flex">
      {/* Sidebar desktop 256px */}
      <aside className="no-print hidden lg:block w-[248px] shrink-0 sticky top-0 h-dvh">
        {sidebarContent('project-select')}
      </aside>

      {/* Drawer mobile */}
      <dialog
        id="mobile-navigation"
        ref={mobileNavigation}
        aria-label="Điều hướng nhà máy"
        className="workspace-mobile-nav no-print fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-transparent lg:hidden"
        onClose={() => setMobileNavOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setMobileNavOpen(false);
        }}
      >
        <div className="h-full w-80 max-w-[90vw] shadow-xl">{sidebarContent('mobile-project-select', true)}</div>
      </dialog>

      {/* Vùng nội dung chính */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print workspace-topbar sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-2.5 text-xs font-medium text-slate-500 sm:text-sm">
            <button
              type="button"
              onClick={() => setMobileNavOpen((open) => !open)}
              className="-ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
              <span>Menu</span>
            </button>
            <span className="shrink-0 font-mono">{activeProject.code}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{currentNav?.group}</span>
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-slate-600 sm:flex">
            <span className={`h-2 w-2 rounded-full ${isPlantModuleActive ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
            {isPlantModuleActive ? 'Nhà máy FBW đã kích hoạt' : 'Nhà máy FBW chưa kích hoạt'}
          </div>
        </header>

        <main className="workspace-content mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-7 sm:py-7">
          <ProjectFolderNavigation />
          <div className="no-print mb-6">
            <h1 className="text-[1.65rem] font-bold tracking-tight text-slate-950 sm:text-3xl">{currentNav?.label}</h1>
            <p className="mt-1 text-sm text-slate-500">{activeProject.name}</p>
          </div>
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
                <strong>“Nhà máy hàn ray”</strong> ở mục Cấu hình dự án.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                >
                  Đi tới cấu hình gán máy hàn
                </button>
              </div>
            </div>
          ) : (
            <>
              {(activeTab === 'overview' || activeTab === 'settings') && (
                <OverviewAndConfigView
                  mode={activeTab}
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onAssignMachine={handleAssignMachine}
                  onSaveConfig={handleSaveConfig}
                  onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
                />
              )}
              {activeTab === 'settings' && (
                <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-slate-900">Dữ liệu mẫu</h2>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Khôi phục dữ liệu mẫu
                  </button>
                </section>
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
                  initialManualBarId={entryShortcut.weldBarId}
                  focusCreateBar={entryShortcut.addBar}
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
                <BbntExportView snapshot={snapshot} activeProject={activeProject} onAddWeld={(barId) => {
                  setEntryShortcut({ weldBarId: barId });
                  setActiveTab('welding');
                }} />
              )}
              {activeTab === 'lwr' && (
                <LwrYardView
                  onAddBar={() => {
                    setEntryShortcut({ addBar: true });
                    setActiveTab('welding');
                  }}
                  onAddInstallation={() => {
                    setEntryShortcut({ addInstallation: true });
                    setActiveTab('install');
                  }}
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onTransferLwr={handleTransferLwr}
                />
              )}
              {activeTab === 'install' && (
                <InstallationView
                  initiallyAdding={entryShortcut.addInstallation}
                  snapshot={snapshot}
                  activeProject={activeProject}
                  onCreateInstallation={handleCreateInstallation}
                />
              )}
              {activeTab === 'personnel' && (
                <PersonnelView
                  key={activeProject.id}
                  projectName={activeProject.name}
                  personnel={snapshot.personnel.filter((person) => person.projectId === activeProject.id)}
                  onAdd={async (person: PersonnelInput) => {
                    await apiPost(`/api/projects/${activeProject.id}/personnel`, person);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
