import { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  FileSpreadsheet,
  Map,
  Network,
  Users,
  Armchair,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { FULL_NAME } from '../../types/models';

export function DashboardView() {
  const {
    data,
    setActiveSection,
    goToFloorPlan,
    openEmployeeCard,
  } = useApp();

  const stats = useMemo(() => {
    const activeEmps = data.employees.filter((e) => !e.archived);
    const staffed = activeEmps.filter((e) => e.status !== 'vacant');
    const vacantEmps = activeEmps.filter((e) => e.status === 'vacant');
    const acting = activeEmps.filter((e) => e.status === 'acting');
    const floors = data.locations.filter((l) => !l.archived && l.level === 'floor');
    const rooms = data.locations.filter((l) => !l.archived && l.level === 'room');
    const offices = data.locations.filter((l) => !l.archived && l.level === 'office');
    const depts = data.departments.filter((d) => !d.archived);
    const freeSeats = data.planObjects.filter((o) => !o.archived && o.kind === 'free_workplace').length;
    const placedSeats = data.planObjects.filter((o) => !o.archived && o.kind === 'employee_card').length;
    return {
      staffed: staffed.length,
      vacant: vacantEmps.length,
      acting: acting.length,
      offices: offices.length,
      floors: floors.length,
      rooms: rooms.length,
      depts: depts.length,
      freeSeats,
      placedSeats,
      archivedCount:
        data.employees.filter((e) => e.archived).length +
        data.departments.filter((d) => d.archived).length +
        data.locations.filter((l) => l.archived).length,
    };
  }, [data]);

  const floorsWithStats = useMemo(() => {
    return data.locations
      .filter((l) => !l.archived && l.level === 'floor')
      .map((fl) => {
        const bld = fl.parentId ? data.locations.find((l) => l.id === fl.parentId) : undefined;
        const roomsCount = data.locations.filter((r) => !r.archived && r.level === 'room' && r.parentId === fl.id).length;
        const occupied = data.planObjects.filter((o) => !o.archived && o.floorId === fl.id && o.kind === 'employee_card').length;
        const free = data.planObjects.filter((o) => !o.archived && o.floorId === fl.id && o.kind === 'free_workplace').length;
        const total = occupied + free;
        const pct = total > 0 ? Math.round((occupied / total) * 100) : 0;
        return { fl, bld, roomsCount, occupied, free, total, pct };
      });
  }, [data]);

  const deptBreakdown = useMemo(() => {
    return data.departments
      .filter((d) => !d.archived && d.parentId !== null)
      .slice(0, 7)
      .map((d) => {
        const count = data.employees.filter((e) => !e.archived && e.status !== 'vacant' && e.departmentId === d.id).length;
        const head = d.headEmployeeId ? data.employees.find((e) => e.id === d.headEmployeeId) : undefined;
        return { d, count, head };
      });
  }, [data]);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#e6eaf0]">
              {data.settings.organizationName}
            </h1>
            <p className="mt-1 text-sm text-[#94a3b8]">
              Сводка по офисным пространствам, рабочим местам и организационно-штатной структуре.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('editor')}
              className="inline-flex items-center gap-2 rounded-md bg-[#3b82f6] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2563eb]"
            >
              <Map className="h-4 w-4" />
              Открыть редактор планов
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('import-export')}
              className="inline-flex items-center gap-2 rounded-md border border-[#252e3f] bg-[#1a212e] px-4 py-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#334057] hover:text-white"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Импорт Excel
            </button>
          </div>
        </div>

        {/* KPI Strip (clean, flat, tabular-nums, hairline separated) */}
        <div className="grid grid-cols-2 divide-y divide-[#252e3f] rounded-xl border border-[#252e3f] bg-[#141922] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <KpiCell label="Сотрудников в штате" value={stats.staffed} meta={`И.О.: ${stats.acting} · вакансий: ${stats.vacant}`} />
          <KpiCell label="Офисов и этажей" value={stats.offices} meta={`Этажей: ${stats.floors} · кабинетов: ${stats.rooms}`} />
          <KpiCell label="Подразделений" value={stats.depts} meta={`В архиве: ${stats.archivedCount}`} />
          <KpiCell label="Рабочих мест на планах" value={stats.placedSeats + stats.freeSeats} meta={`Занято: ${stats.placedSeats} · свободно: ${stats.freeSeats}`} />
        </div>

        {/* Two-column content: Floor occupancy + Dept breakdown */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className="lg:col-span-3 rounded-xl border border-[#252e3f] bg-[#141922]">
            <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#e6eaf0]">Планы этажей и занятость</h2>
              <button
                type="button"
                onClick={() => setActiveSection('locations')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
              >
                Все локации
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#252e3f]">
              {floorsWithStats.map(({ fl, bld, roomsCount, occupied, free, pct }) => (
                <div key={fl.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#1a212e]/60">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#e6eaf0]">{fl.name}</div>
                    <div className="mt-0.5 text-xs text-[#64748b]">
                      {bld?.name ?? '—'} · кабинетов: {roomsCount} · занято {occupied} · свободно {free}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="hidden w-24 sm:block">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#252e3f]">
                        <div className="h-full bg-[#3b82f6]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <span className="w-10 text-right font-mono text-xs tabular-nums text-[#cbd5e1]">{pct}%</span>
                    <button
                      type="button"
                      onClick={() => goToFloorPlan(fl.id)}
                      className="rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1 text-xs text-[#cbd5e1] hover:border-[#3b82f6]/50 hover:text-white"
                    >
                      План
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-2 rounded-xl border border-[#252e3f] bg-[#141922]">
            <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#e6eaf0]">Структура подразделений</h2>
              <button
                type="button"
                onClick={() => setActiveSection('orgchart')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
              >
                Дерево
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#252e3f]">
              {deptBreakdown.map(({ d, count, head }) => (
                <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[#1a212e]/60">
                  <div className="min-w-0">
                    <div className="truncate text-sm text-[#e6eaf0]">{d.name}</div>
                    {head && (
                      <button
                        type="button"
                        onClick={() => openEmployeeCard(head.id)}
                        className="truncate text-xs text-[#64748b] hover:text-[#93c5fd]"
                      >
                        {FULL_NAME(head)}
                      </button>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-[#cbd5e1]">{count} чел.</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Quick Navigation Grid + Recent Audit Log */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <QuickTile icon={<Building2 className="h-4 w-4" />} title="Локации" desc="Офисы и этажи" onClick={() => setActiveSection('locations')} />
            <QuickTile icon={<Network className="h-4 w-4" />} title="Оргструктура" desc="Дерево подчинения" onClick={() => setActiveSection('orgchart')} />
            <QuickTile icon={<Users className="h-4 w-4" />} title="Сотрудники" desc="Карточки и фильтры" onClick={() => setActiveSection('employees')} />
            <QuickTile icon={<Armchair className="h-4 w-4" />} title="Рабочие места" desc="Занятость и конфликты" onClick={() => setActiveSection('workplaces')} />
          </div>

          <section className="lg:col-span-2 rounded-xl border border-[#252e3f] bg-[#141922]">
            <div className="border-b border-[#252e3f] px-5 py-3">
              <h2 className="text-sm font-semibold text-[#e6eaf0]">Журнал последних изменений</h2>
            </div>
            <div className="divide-y divide-[#252e3f] max-h-56 overflow-y-auto">
              {data.auditLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="px-5 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#e6eaf0]">{log.action}</span>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#64748b]">
                      {new Date(log.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[#64748b]">{log.details}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function KpiCell({ label, value, meta }: { label: string; value: number; meta: string }) {
  return (
    <div className="px-5 py-4">
      <div className="text-xs text-[#94a3b8]">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#e6eaf0]">{value}</div>
      <div className="mt-1 text-[11px] text-[#64748b]">{meta}</div>
    </div>
  );
}

function QuickTile({
  icon,
  title,
  desc,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start justify-between rounded-xl border border-[#252e3f] bg-[#141922] p-4 text-left transition-colors hover:border-[#3b82f6]/50 hover:bg-[#1a212e]"
    >
      <div className="text-[#60a5fa]">{icon}</div>
      <div className="mt-4">
        <div className="text-sm font-medium text-[#e6eaf0]">{title}</div>
        <div className="mt-0.5 text-[11px] text-[#64748b]">{desc}</div>
      </div>
    </button>
  );
}
