import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  Search,
  User,
  Users,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { Department, DepartmentLevel, Employee } from '../../types/models';
import {
  DEPARTMENT_LEVEL_LABELS,
  FULL_NAME,
  SHORT_NAME,
  uid,
} from '../../types/models';
import { exportOrgChartToPdf } from '../../utils/exportPlan';

interface LayoutNode {
  dept: Department;
  x: number;
  y: number;
  width: number;
  height: number;
  children: LayoutNode[];
  head?: Employee;
  actingHead?: Employee;
  members: Employee[];
  totalHeadcount: number;
}

const NODE_W = 244;
const NODE_H = 104;
const GAP_X = 34;
const GAP_Y = 74;

const LEVEL_BORDER: Record<DepartmentLevel, string> = {
  organization: '#3b82f6',
  branch: '#06b6d4',
  directorate: '#6366f1',
  department: '#8b5cf6',
  management: '#10b981',
  division: '#f59e0b',
  group: '#64748b',
};

export function OrgChartView() {
  const {
    data,
    highlightOrgNodeId,
    setHighlightOrgNodeId,
    openEmployeeCard,
    goToEmployeeOnPlan,
    upsertDepartment,
    notify,
    theme,
  } = useApp();
  const isLight = theme === 'light';

  const containerRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 80, y: 40 });
  const [dragging, setDragging] = useState<{ sx: number; sy: number; px: number; py: number } | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [addingParentId, setAddingParentId] = useState<string | null>(null);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptLevel, setNewDeptLevel] = useState<DepartmentLevel>('division');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const activeDepts = useMemo(() => data.departments.filter((d) => !d.archived), [data.departments]);
  const activeEmps = useMemo(() => data.employees.filter((e) => !e.archived), [data.employees]);
  const empById = useMemo(() => new Map(activeEmps.map((e) => [e.id, e])), [activeEmps]);
  const locById = useMemo(() => new Map(data.locations.map((l) => [l.id, l])), [data.locations]);

  // Compute total headcount recursively
  const countMap = useMemo(() => {
    const direct = new Map<string, number>();
    activeEmps.forEach((e) => {
      if (e.departmentId && e.status !== 'vacant') {
        direct.set(e.departmentId, (direct.get(e.departmentId) ?? 0) + 1);
      }
    });
    const cache = new Map<string, number>();
    const calc = (id: string): number => {
      if (cache.has(id)) return cache.get(id)!;
      const kids = activeDepts.filter((d) => d.parentId === id);
      const sum = (direct.get(id) ?? 0) + kids.reduce((s, k) => s + calc(k.id), 0);
      cache.set(id, sum);
      return sum;
    };
    activeDepts.forEach((d) => calc(d.id));
    return cache;
  }, [activeDepts, activeEmps]);

  // Build hierarchical layout
  const { roots, flatNodes, edges, bounds } = useMemo(() => {
    const buildNode = (dept: Department): LayoutNode => {
      const childDepts = collapsed.has(dept.id)
        ? []
        : activeDepts.filter((d) => d.parentId === dept.id);
      const members = activeEmps.filter((e) => e.departmentId === dept.id);
      return {
        dept,
        x: 0,
        y: 0,
        width: NODE_W,
        height: NODE_H,
        children: childDepts.map(buildNode),
        head: dept.headEmployeeId ? empById.get(dept.headEmployeeId) : undefined,
        actingHead: dept.actingHeadEmployeeId ? empById.get(dept.actingHeadEmployeeId) : undefined,
        members,
        totalHeadcount: countMap.get(dept.id) ?? 0,
      };
    };

    const rootDepts = activeDepts.filter((d) => !d.parentId || !activeDepts.some((p) => p.id === d.parentId));
    const rootLayouts = rootDepts.map(buildNode);

    const measureWidth = (node: LayoutNode): number => {
      if (node.children.length === 0) return NODE_W;
      const total = node.children.reduce((s, c) => s + measureWidth(c), 0) + GAP_X * (node.children.length - 1);
      return Math.max(NODE_W, total);
    };

    const place = (node: LayoutNode, left: number, depth: number) => {
      const w = measureWidth(node);
      node.x = left + w / 2 - NODE_W / 2;
      node.y = depth * (NODE_H + GAP_Y);
      let cursor = left;
      const childrenTotal =
        node.children.reduce((s, c) => s + measureWidth(c), 0) +
        GAP_X * Math.max(0, node.children.length - 1);
      if (childrenTotal < w) cursor += (w - childrenTotal) / 2;
      for (const ch of node.children) {
        const cw = measureWidth(ch);
        place(ch, cursor, depth + 1);
        cursor += cw + GAP_X;
      }
    };

    let offset = 0;
    for (const r of rootLayouts) {
      const w = measureWidth(r);
      place(r, offset, 0);
      offset += w + GAP_X * 2;
    }

    const flat: LayoutNode[] = [];
    const edgeList: { x1: number; y1: number; x2: number; y2: number; color: string }[] = [];
    const collect = (n: LayoutNode) => {
      flat.push(n);
      for (const ch of n.children) {
        edgeList.push({
          x1: n.x + NODE_W / 2,
          y1: n.y + NODE_H,
          x2: ch.x + NODE_W / 2,
          y2: ch.y,
          color: '#334057',
        });
        collect(ch);
      }
    };
    rootLayouts.forEach(collect);

    const maxX = flat.reduce((m, n) => Math.max(m, n.x + NODE_W), 800);
    const maxY = flat.reduce((m, n) => Math.max(m, n.y + NODE_H), 400);
    return { roots: rootLayouts, flatNodes: flat, edges: edgeList, bounds: { w: maxX, h: maxY } };
  }, [activeDepts, activeEmps, collapsed, empById, countMap]);

  const fitTree = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || flatNodes.length === 0) return;
    const z = Math.max(0.3, Math.min(1.15, Math.min((rect.width - 80) / bounds.w, (rect.height - 80) / bounds.h)));
    setZoom(z);
    setPan({ x: (rect.width - bounds.w * z) / 2, y: 36 });
  };

  useEffect(() => {
    const t = window.setTimeout(fitTree, 60);
    return () => window.clearTimeout(t);
  }, []);

  // Auto-focus when jumped from search or employee card
  useEffect(() => {
    if (!highlightOrgNodeId) return;
    const emp = empById.get(highlightOrgNodeId);
    if (emp) {
      setSelectedEmpId(emp.id);
      setSelectedDeptId(emp.departmentId);
      setCollapsed(new Set()); // expand all so target is visible
      window.setTimeout(() => {
        const node = flatNodes.find((n) => n.dept.id === emp.departmentId);
        const rect = containerRef.current?.getBoundingClientRect();
        if (node && rect) {
          setZoom(1);
          setPan({ x: rect.width / 2 - (node.x + NODE_W / 2), y: rect.height / 2 - (node.y + NODE_H / 2) });
        }
      }, 100);
      window.setTimeout(() => setHighlightOrgNodeId(null), 2600);
    }
  }, [highlightOrgNodeId, empById, flatNodes, setHighlightOrgNodeId]);

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const q = search.trim().toLowerCase();
  const isNodeMatched = (n: LayoutNode): boolean => {
    if (!q) return false;
    if (n.dept.name.toLowerCase().includes(q) || (n.dept.code ?? '').toLowerCase().includes(q)) return true;
    return n.members.some((m) => FULL_NAME(m).toLowerCase().includes(q) || m.position.toLowerCase().includes(q));
  };

  const selectedDept = selectedDeptId ? activeDepts.find((d) => d.id === selectedDeptId) : roots[0]?.dept;
  const selectedEmp = selectedEmpId ? empById.get(selectedEmpId) : undefined;
  const selectedDeptMembers = selectedDept ? activeEmps.filter((e) => e.departmentId === selectedDept.id) : [];

  const handleCreateDept = () => {
    if (!newDeptName.trim() || !addingParentId) return;
    const dept: Department = {
      id: uid('dept'),
      parentId: addingParentId,
      name: newDeptName.trim(),
      level: newDeptLevel,
      headEmployeeId: null,
      code: `D-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: new Date().toISOString(),
    };
    upsertDepartment(dept);
    setNewDeptName('');
    setAddingParentId(null);
    setSelectedDeptId(dept.id);
    notify(`Создано подразделение «${dept.name}»`, 'success');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0e1116]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252e3f] bg-[#141922] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748b]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти подразделение или сотрудника..."
              className="h-8 w-64 rounded-md border border-[#252e3f] bg-[#0e1116] pl-8 pr-3 text-xs text-[#e6eaf0] placeholder-[#64748b] outline-none focus:border-[#3b82f6]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(new Set())}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 text-xs text-[#cbd5e1] hover:text-white"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            Развернуть всё
          </button>
          <button
            type="button"
            onClick={() => {
              const allIds = activeDepts.filter((d) => activeDepts.some((c) => c.parentId === d.id)).map((d) => d.id);
              setCollapsed(new Set(allIds));
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 text-xs text-[#cbd5e1] hover:text-white"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            Свернуть всё
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-md border border-[#252e3f] bg-[#0e1116]">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.25, z / 1.15))} className="px-2 py-1 text-[#94a3b8] hover:text-white">
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-mono text-[11px] tabular-nums text-[#cbd5e1]">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(2, z * 1.15))} className="px-2 py-1 text-[#94a3b8] hover:text-white">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={fitTree}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 text-xs text-[#cbd5e1] hover:text-white"
            title="Показать всю структуру"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Вся схема
          </button>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={() => {
              setIsExportingPdf(true);
              void exportOrgChartToPdf(data)
                .then((res) =>
                  notify(
                    res.method === 'native' && res.path
                      ? `PDF оргструктуры сохранён: ${res.path}`
                      : `PDF оргструктуры скачан (${res.filename})`,
                    'success'
                  )
                )
                .catch((err) =>
                  notify(err instanceof Error ? err.message : 'Ошибка экспорта оргструктуры в PDF', 'error')
                )
                .finally(() => setIsExportingPdf(false));
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#3b82f6] px-3 text-xs font-medium text-white hover:bg-[#2563eb] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {isExportingPdf ? 'Экспорт…' : 'PDF'}
          </button>
        </div>
      </div>

      {/* Canvas + Right Inspector */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={containerRef}
          className="relative flex-1 overflow-hidden bg-[#0e1116]"
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.25, Math.min(2, z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))));
          }}
          onPointerDown={(e) => {
            if (e.button === 0 || e.button === 1) {
              setDragging({ sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y });
            }
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            setPan({ x: dragging.px + (e.clientX - dragging.sx), y: dragging.py + (e.clientY - dragging.sy) });
          }}
          onPointerUp={() => setDragging(null)}
          onPointerLeave={() => setDragging(null)}
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            {/* Orthogonal SVG Connectors */}
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width={bounds.w + 200}
              height={bounds.h + 200}
            >
              {edges.map((ed, i) => {
                const midY = (ed.y1 + ed.y2) / 2;
                return (
                  <path
                    key={i}
                    d={`M ${ed.x1} ${ed.y1} L ${ed.x1} ${midY} L ${ed.x2} ${midY} L ${ed.x2} ${ed.y2}`}
                    fill="none"
                    stroke={isLight ? '#94a3b8' : ed.color}
                    strokeWidth={1.6}
                  />
                );
              })}
            </svg>

            {/* Tree Nodes */}
            {flatNodes.map((n) => {
              const hasKids = activeDepts.some((d) => d.parentId === n.dept.id);
              const isCollapsed = collapsed.has(n.dept.id);
              const isSelected = selectedDept?.id === n.dept.id;
              const matched = isNodeMatched(n);
              const levelColor = LEVEL_BORDER[n.dept.level];

              return (
                <div
                  key={n.dept.id}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    setSelectedDeptId(n.dept.id);
                    setSelectedEmpId(null);
                  }}
                  style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
                  className={`absolute flex cursor-pointer flex-col justify-between rounded-lg border bg-[#141922] p-3 transition-colors ${
                    matched
                      ? 'border-amber-400 bg-[#1f2120]'
                      : isSelected
                      ? 'border-[#3b82f6] bg-[#182235]'
                      : 'border-[#252e3f] hover:border-[#3b4963]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-medium" style={{ color: levelColor }}>
                        {DEPARTMENT_LEVEL_LABELS[n.dept.level]}
                      </span>
                      <span className="font-mono tabular-nums text-[#64748b]">{n.dept.code || ''}</span>
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#e6eaf0]" title={n.dept.name}>
                      {n.dept.name}
                    </div>
                    <div className="mt-1 truncate text-[11px] text-[#94a3b8]">
                      {n.head
                        ? `Рук.: ${SHORT_NAME(n.head)}`
                        : n.actingHead
                        ? `И.О.: ${SHORT_NAME(n.actingHead)}`
                        : 'Руководитель не назначен'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#64748b]">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Users className="h-3 w-3" />
                      {n.totalHeadcount}
                      {(n.dept.vacantCount ?? 0) > 0 && (
                        <span className="ml-1 text-amber-300">+{n.dept.vacantCount} вак.</span>
                      )}
                    </span>
                    {hasKids && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCollapse(n.dept.id);
                        }}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white"
                      >
                        {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        {isCollapsed ? 'Раскрыть' : 'Скрыть'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Inspector: Department or Selected Employee */}
        <aside className="hidden w-80 shrink-0 flex-col overflow-hidden border-l border-[#252e3f] bg-[#141922] lg:flex">
          {selectedDept ? (
            <div className="flex h-full flex-col overflow-y-auto p-4 space-y-4 text-xs">
              <div>
                <div className="text-[11px] font-medium" style={{ color: LEVEL_BORDER[selectedDept.level] }}>
                  {DEPARTMENT_LEVEL_LABELS[selectedDept.level]}
                </div>
                <h3 className="mt-1 text-base font-semibold text-[#e6eaf0]">{selectedDept.name}</h3>
                {selectedDept.description && (
                  <p className="mt-1 text-[#94a3b8] leading-relaxed">{selectedDept.description}</p>
                )}
                <div className="mt-2 flex items-center gap-2 text-[#64748b]">
                  <span className="font-mono tabular-nums">Сотрудников: {countMap.get(selectedDept.id) ?? 0}</span>
                  {(selectedDept.vacantCount ?? 0) > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-amber-300">Вакансий: {selectedDept.vacantCount}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAddingParentId(selectedDept.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить вложенное подразделение
              </button>

              {addingParentId === selectedDept.id && (
                <div className="space-y-2 rounded-lg border border-[#334057] bg-[#0e1116] p-3">
                  <input
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Название подразделения"
                    className="w-full rounded border border-[#252e3f] bg-[#141922] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                  />
                  <select
                    value={newDeptLevel}
                    onChange={(e) => setNewDeptLevel(e.target.value as DepartmentLevel)}
                    className="w-full rounded border border-[#252e3f] bg-[#141922] px-2.5 py-1.5 text-xs text-[#e6eaf0]"
                  >
                    {(Object.keys(DEPARTMENT_LEVEL_LABELS) as DepartmentLevel[]).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {DEPARTMENT_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>
                  <div className="flex justify-end gap-1.5">
                    <button type="button" onClick={() => setAddingParentId(null)} className="px-2 py-1 text-[#94a3b8] hover:text-white">
                      Отмена
                    </button>
                    <button type="button" onClick={handleCreateDept} className="rounded bg-[#3b82f6] px-2.5 py-1 font-medium text-white">
                      Создать
                    </button>
                  </div>
                </div>
              )}

              {/* Selected employee mini card */}
              {selectedEmp && (
                <div className="space-y-2 border-t border-[#252e3f] pt-3">
                  <div className="text-[11px] font-medium text-[#64748b]">Выбранный сотрудник</div>
                  <div className="text-sm font-semibold text-[#e6eaf0]">{FULL_NAME(selectedEmp)}</div>
                  <div className="text-[#94a3b8]">{selectedEmp.position}</div>
                  {selectedEmp.supervisorId && (
                    <div className="text-[#94a3b8]">
                      Руководитель:{' '}
                      <span className="text-[#e6eaf0]">
                        {empById.get(selectedEmp.supervisorId)
                          ? FULL_NAME(empById.get(selectedEmp.supervisorId)!)
                          : '—'}
                      </span>
                    </div>
                  )}
                  <div className="text-[#94a3b8]">
                    Локация:{' '}
                    <span className="text-[#e6eaf0]">
                      {selectedEmp.roomId ? `каб. ${locById.get(selectedEmp.roomId)?.code ?? locById.get(selectedEmp.roomId)?.name}` : 'Не указана'}
                    </span>
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openEmployeeCard(selectedEmp.id)}
                      className="flex-1 rounded bg-[#3b82f6] py-1.5 font-medium text-white hover:bg-[#2563eb]"
                    >
                      Карточка
                    </button>
                    <button
                      type="button"
                      onClick={() => goToEmployeeOnPlan(selectedEmp.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#334057] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white"
                    >
                      <MapPin className="h-3 w-3" />
                      На плане
                    </button>
                  </div>
                </div>
              )}

              {/* Members List */}
              <div className="space-y-2 border-t border-[#252e3f] pt-3">
                <div className="text-[11px] font-medium text-[#64748b]">
                  Состав подразделения ({selectedDeptMembers.length})
                </div>
                {selectedDeptMembers.length === 0 ? (
                  <p className="text-[#64748b]">Прямых сотрудников в узле нет.</p>
                ) : (
                  <div className="divide-y divide-[#252e3f] rounded-lg border border-[#252e3f]">
                    {selectedDeptMembers.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => setSelectedEmpId(m.id)}
                        className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#1a212e] ${
                          selectedEmpId === m.id ? 'bg-[#1a2538]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#e6eaf0]">
                            {FULL_NAME(m)}
                            {m.status === 'acting' && <span className="ml-1 text-[10px] text-sky-300">(И.О.)</span>}
                            {m.status === 'vacant' && <span className="ml-1 text-[10px] text-amber-300">(Вакансия)</span>}
                          </div>
                          <div className="truncate text-[10.5px] text-[#94a3b8]">{m.position}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEmployeeCard(m.id);
                          }}
                          className="shrink-0 rounded p-1 text-[#94a3b8] hover:bg-[#252e3f] hover:text-white"
                          title="Открыть полную карточку"
                        >
                          <User className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 text-xs text-[#64748b]">Выберите подразделение на дереве.</div>
          )}
        </aside>
      </div>
    </div>
  );
}
