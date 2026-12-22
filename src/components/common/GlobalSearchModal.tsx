import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, MapPin, Network, Search, User, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { FULL_NAME, LOCATION_LEVEL_LABELS } from '../../types/models';

export function GlobalSearchModal() {
  const {
    data,
    searchOpen,
    setSearchOpen,
    openEmployeeCard,
    goToEmployeeOnPlan,
    goToEmployeeInOrg,
    goToFloorPlan,
    setActiveSection,
  } = useApp();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  const deptById = useMemo(() => new Map(data.departments.map((d) => [d.id, d])), [data.departments]);
  const locById = useMemo(() => new Map(data.locations.map((l) => [l.id, l])), [data.locations]);
  const empById = useMemo(() => new Map(data.employees.map((e) => [e.id, e])), [data.employees]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const emps = data.employees
      .filter((e) => !e.archived)
      .filter((e) => {
        if (!q) return true;
        const dept = e.departmentId ? deptById.get(e.departmentId)?.name ?? '' : '';
        const sup = e.supervisorId ? FULL_NAME(empById.get(e.supervisorId)!) : '';
        const addr = e.locationId ? locById.get(e.locationId)?.address || locById.get(e.locationId)?.name || '' : '';
        const bld = e.buildingId ? locById.get(e.buildingId)?.name ?? '' : '';
        const flr = e.floorId ? locById.get(e.floorId)?.name ?? '' : '';
        const rm = e.roomId ? `${locById.get(e.roomId)?.code ?? ''} ${locById.get(e.roomId)?.name ?? ''}` : '';
        const hay = [FULL_NAME(e), e.staffNumber, e.position, dept, sup, addr, bld, flr, rm, e.workplaceCode, e.email]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);

    const depts = data.departments
      .filter((d) => !d.archived)
      .filter((d) => !q || d.name.toLowerCase().includes(q) || (d.code ?? '').toLowerCase().includes(q))
      .slice(0, 5);

    const locs = data.locations
      .filter((l) => !l.archived && ['office', 'building', 'floor', 'room'].includes(l.level))
      .filter(
        (l) =>
          !q ||
          l.name.toLowerCase().includes(q) ||
          (l.address ?? '').toLowerCase().includes(q) ||
          (l.code ?? '').toLowerCase().includes(q)
      )
      .slice(0, 6);

    return { emps, depts, locs };
  }, [data, query, deptById, locById, empById]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[10vh]"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#334057] bg-[#141922] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#252e3f] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#64748b]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по ФИО, табельному номеру, должности, подразделению, кабинету, адресу..."
            className="w-full bg-transparent text-sm text-[#e6eaf0] placeholder-[#64748b] outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="rounded-md p-1 text-[#94a3b8] hover:bg-[#1a212e] hover:text-white"
            aria-label="Закрыть поиск"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {results.emps.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-xs font-medium text-[#64748b]">Сотрудники</div>
              <div className="space-y-1">
                {results.emps.map((e) => {
                  const dept = e.departmentId ? deptById.get(e.departmentId)?.name : '';
                  const rm = e.roomId ? locById.get(e.roomId) : undefined;
                  return (
                    <div
                      key={e.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-2 hover:bg-[#1a212e]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          openEmployeeCard(e.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <User className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[#e6eaf0]">
                            {FULL_NAME(e)}
                          </div>
                          <div className="truncate text-xs text-[#94a3b8]">
                            <span className="font-mono tabular-nums">{e.staffNumber}</span> · {e.position}
                            {dept ? ` · ${dept}` : ''}
                            {rm ? ` · каб. ${rm.code || rm.name}` : ''}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            goToEmployeeOnPlan(e.id);
                          }}
                          className="rounded px-2 py-1 text-xs text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white"
                          title="Показать на плане помещения"
                        >
                          На плане
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            goToEmployeeInOrg(e.id);
                          }}
                          className="rounded px-2 py-1 text-xs text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white"
                          title="Показать на дереве оргструктуры"
                        >
                          В дереве
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {results.depts.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-xs font-medium text-[#64748b]">Подразделения</div>
              <div className="space-y-1">
                {results.depts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setActiveSection('orgchart');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#1a212e]"
                  >
                    <Network className="h-4 w-4 shrink-0 text-[#94a3b8]" />
                    <div className="min-w-0">
                      <div className="truncate text-sm text-[#e6eaf0]">{d.name}</div>
                      {d.code && <div className="text-xs font-mono text-[#64748b]">{d.code}</div>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.locs.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-xs font-medium text-[#64748b]">Локации, здания и кабинеты</div>
              <div className="space-y-1">
                {results.locs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      if (l.level === 'floor') goToFloorPlan(l.id);
                      else if (l.level === 'room' && l.parentId) goToFloorPlan(l.parentId);
                      else setActiveSection('locations');
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#1a212e]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {l.level === 'room' ? (
                        <MapPin className="h-4 w-4 shrink-0 text-[#94a3b8]" />
                      ) : (
                        <Building2 className="h-4 w-4 shrink-0 text-[#94a3b8]" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm text-[#e6eaf0]">
                          {l.code ? `${l.code} — ` : ''}
                          {l.name}
                        </div>
                        <div className="text-xs text-[#64748b]">
                          {LOCATION_LEVEL_LABELS[l.level]}
                          {l.address ? ` · ${l.address}` : ''}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.emps.length === 0 && results.depts.length === 0 && results.locs.length === 0 && (
            <div className="py-10 text-center text-sm text-[#64748b]">
              По запросу «{query}» ничего не найдено.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
