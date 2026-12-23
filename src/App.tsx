import React, { useState } from 'react';
import {
  Archive,
  Armchair,
  Building2,
  ChevronRight,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  Lock,
  Map,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Network,
  Redo2,
  Search,
  Settings,
  Sun,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './store/AppContext';
import type { NavSection } from './types/models';
import { EmployeeModal } from './components/common/EmployeeModal';
import { GlobalSearchModal } from './components/common/GlobalSearchModal';
import { LockScreen } from './components/common/LockScreen';
import { ToastStack } from './components/common/ToastStack';
import { ArchiveView } from './components/views/ArchiveView';
import { DashboardView } from './components/views/DashboardView';
import { DepartmentsView } from './components/views/DepartmentsView';
import { EmployeesView } from './components/views/EmployeesView';
import { FloorPlanEditor } from './components/views/FloorPlanEditor';
import { ImportExportView } from './components/views/ImportExportView';
import { LocationsView } from './components/views/LocationsView';
import { OrgChartView } from './components/views/OrgChartView';
import { SettingsView } from './components/views/SettingsView';
import { WorkplacesView } from './components/views/WorkplacesView';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Главная панель', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'locations', label: 'Офисы и локации', icon: <Building2 className="h-4 w-4" /> },
  { id: 'editor', label: 'Редактор планов', icon: <Map className="h-4 w-4" /> },
  { id: 'orgchart', label: 'Оргструктура', icon: <Network className="h-4 w-4" /> },
  { id: 'employees', label: 'Сотрудники', icon: <Users className="h-4 w-4" /> },
  { id: 'departments', label: 'Подразделения', icon: <FolderTree className="h-4 w-4" /> },
  { id: 'workplaces', label: 'Рабочие места', icon: <Armchair className="h-4 w-4" /> },
  { id: 'archive', label: 'Архив', icon: <Archive className="h-4 w-4" /> },
  { id: 'import-export', label: 'Импорт и экспорт', icon: <FileSpreadsheet className="h-4 w-4" /> },
  { id: 'settings', label: 'Настройки', icon: <Settings className="h-4 w-4" /> },
];

function PlanProShell() {
  const {
    data,
    activeSection,
    setActiveSection,
    selectedFloorId,
    setSearchOpen,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    historyCount,
    undo,
    redo,
    lockApp,
    isSaving,
    theme,
    toggleTheme,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const currentFloor = data.locations.find((l) => l.id === selectedFloorId);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'locations':
        return <LocationsView />;
      case 'editor':
        return <FloorPlanEditor />;
      case 'orgchart':
        return <OrgChartView />;
      case 'employees':
        return <EmployeesView />;
      case 'departments':
        return <DepartmentsView />;
      case 'workplaces':
        return <WorkplacesView />;
      case 'archive':
        return <ArchiveView />;
      case 'import-export':
        return <ImportExportView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0e1116] text-[#e6eaf0]">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 flex-col border-r border-[#252e3f] bg-[#141922] md:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-[#252e3f] px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#3b82f6] text-xs font-bold text-white">
            ПП
          </div>
          <span className="text-base font-semibold tracking-tight text-white">ПланПро</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav-active={active ? 'true' : undefined}
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1e293b] text-white'
                    : 'text-[#94a3b8] hover:bg-[#1a212e] hover:text-[#e6eaf0]'
                }`}
              >
                <span className={active ? 'text-[#60a5fa]' : 'text-[#64748b]'}>{item.icon}</span>
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#252e3f] px-4 py-3 text-[11px] text-[#64748b]">
          <div className="truncate text-[#94a3b8]">{data.settings.organizationName}</div>
          <div className="mt-0.5 font-mono text-[10px]">
            {isSaving ? 'Сохранение…' : 'Сохранено локально'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden" onClick={() => setMobileNavOpen(false)}>
          <div className="fixed inset-0 bg-black/60" />
          <aside className="relative flex w-64 flex-col bg-[#141922] border-r border-[#252e3f]" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-14 items-center justify-between border-b border-[#252e3f] px-4">
              <span className="text-base font-semibold text-white">ПланПро</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="text-[#94a3b8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-nav-active={activeSection === item.id ? 'true' : undefined}
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm ${
                    activeSection === item.id ? 'bg-[#1e293b] text-white' : 'text-[#94a3b8]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="no-print flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#252e3f] bg-[#141922] px-4">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md p-1.5 text-[#94a3b8] hover:bg-[#1a212e] hover:text-white md:hidden"
              aria-label="Меню"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
              <span className="hidden text-[#64748b] sm:inline whitespace-nowrap">
                {data.settings.organizationName}
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[#475569] sm:inline" />
              <span className="truncate font-medium text-[#e6eaf0] whitespace-nowrap">{currentNav.label}</span>
              {activeSection === 'editor' && currentFloor && (
                <>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[#475569] lg:inline" />
                  <span className="hidden truncate text-[#94a3b8] lg:inline whitespace-nowrap">
                    {currentFloor.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 text-xs text-[#94a3b8] transition-colors hover:border-[#334057] hover:text-white"
              title="Глобальный поиск (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline whitespace-nowrap">Поиск...</span>
              <kbd className="hidden rounded border border-[#252e3f] px-1 font-mono text-[10px] text-[#64748b] lg:inline">
                Ctrl+K
              </kbd>
            </button>

            {/* Undo / Redo */}
            <div className="flex items-center rounded-md border border-[#252e3f] bg-[#1a212e]">
              <button
                type="button"
                disabled={!canUndo}
                onClick={undo}
                title={undoLabel ? `Отменить: ${undoLabel} (Ctrl+Z)` : 'Отменить действие (Ctrl+Z)'}
                className="flex h-8 w-8 items-center justify-center text-[#cbd5e1] transition-colors hover:text-white disabled:cursor-not-allowed disabled:text-[#475569]"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <div className="h-4 w-px bg-[#252e3f]" />
              <button
                type="button"
                disabled={!canRedo}
                onClick={redo}
                title={redoLabel ? `Повторить: ${redoLabel} (Ctrl+Y)` : 'Повторить действие (Ctrl+Y)'}
                className="flex h-8 w-8 items-center justify-center text-[#cbd5e1] transition-colors hover:text-white disabled:cursor-not-allowed disabled:text-[#475569]"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              {historyCount > 0 && (
                <span className="hidden pr-2 font-mono text-[10px] tabular-nums text-[#64748b] xl:inline">
                  {historyCount}/50
                </span>
              )}
            </div>

            {data.settings.passwordHash && (
              <button
                type="button"
                onClick={lockApp}
                title="Заблокировать"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[#252e3f] bg-[#1a212e] text-[#cbd5e1] hover:text-white"
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Включить дневной режим' : 'Включить ночной режим'}
              aria-label={theme === 'dark' ? 'Включить дневной режим' : 'Включить ночной режим'}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#252e3f] bg-[#1a212e] text-[#cbd5e1] transition-colors hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'}
              className="hidden h-8 w-8 items-center justify-center rounded-md border border-[#252e3f] bg-[#1a212e] text-[#cbd5e1] hover:text-white sm:flex"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 min-h-0 overflow-hidden">{renderSection()}</main>
      </div>

      {/* Overlays */}
      <EmployeeModal />
      <GlobalSearchModal />
      <LockScreen />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <PlanProShell />
    </AppProvider>
  );
}
