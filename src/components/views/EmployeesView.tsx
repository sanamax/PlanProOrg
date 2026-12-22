import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  Copy,
  MapPin,
  Network,
  Plus,
  Search,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { Employee } from '../../types/models';
import { FULL_NAME, uid } from '../../types/models';

export function EmployeesView() {
  const {
    data,
    openEmployeeCard,
    upsertEmployee,
    goToEmployeeOnPlan,
    goToEmployeeInOrg,
    commitChange,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [officeFilter, setOfficeFilter] = useState('all');
  const [seatFilter, setSeatFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'staffNumber' | 'position'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  const deptById = useMemo(() => new Map(data.departments.map((d) => [d.id, d])), [data.departments]);
  const locById = useMemo(() => new Map(data.locations.map((l) => [l.id, l])), [data.locations]);
  const empById = useMemo(() => new Map(data.employees.map((e) => [e.id, e])), [data.employees]);

  const offices = useMemo(
    () => data.locations.filter((l) => !l.archived && l.level === 'office'),
    [data.locations]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.employees
      .filter((e) => !e.archived)
      .filter((e) => {
        if (genderFilter !== 'all' && e.gender !== genderFilter) return false;
        if (deptFilter !== 'all' && e.departmentId !== deptFilter) return false;
        if (officeFilter !== 'all' && e.locationId !== officeFilter) return false;
        if (seatFilter === 'with' && !e.workplaceCode.trim()) return false;
        if (seatFilter === 'without' && e.workplaceCode.trim()) return false;
        if (seatFilter === 'no-sup' && e.supervisorId) return false;
        if (!q) return true;
        const dept = e.departmentId ? deptById.get(e.departmentId)?.name ?? '' : '';
        const sup = e.supervisorId ? FULL_NAME(empById.get(e.supervisorId)!) : '';
        const rm = e.roomId ? `${locById.get(e.roomId)?.code ?? ''} ${locById.get(e.roomId)?.name ?? ''}` : '';
        return [FULL_NAME(e), e.staffNumber, e.position, dept, sup, rm, e.workplaceCode, e.email]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const av = sortBy === 'name' ? FULL_NAME(a) : sortBy === 'staffNumber' ? a.staffNumber : a.position;
        const bv = sortBy === 'name' ? FULL_NAME(b) : sortBy === 'staffNumber' ? b.staffNumber : b.position;
        return sortAsc ? av.localeCompare(bv, 'ru') : bv.localeCompare(av, 'ru');
      });
  }, [data.employees, query, genderFilter, deptFilter, officeFilter, seatFilter, sortBy, sortAsc, deptById, locById, empById]);

  const handleCreate = () => {
    const num = data.employees.length + 1;
    const now = new Date().toISOString();
    const emp: Employee = {
      id: uid('emp'),
      staffNumber: `ТС-${String(num).padStart(3, '0')}`,
      lastName: 'Новый',
      firstName: 'Сотрудник',
      middleName: '',
      gender: 'unspecified',
      position: 'Специалист',
      status: 'active',
      departmentId: data.departments.find((d) => !d.archived)?.id ?? null,
      supervisorId: null,
      locationId: offices[0]?.id ?? null,
      buildingId: null,
      floorId: null,
      roomId: null,
      workplaceCode: '',
      workPhone: '',
      mobilePhone: '',
      email: '',
      notes: '',
      customFields: {},
      createdAt: now,
      updatedAt: now,
    };
    upsertEmployee(emp);
    openEmployeeCard(emp.id);
  };

  const handleDuplicate = (e: Employee) => {
    const now = new Date().toISOString();
    const copy: Employee = {
      ...e,
      id: uid('emp'),
      staffNumber: `${e.staffNumber}-К`,
      lastName: `${e.lastName} (копия)`,
      workplaceCode: '',
      createdAt: now,
      updatedAt: now,
    };
    upsertEmployee(copy);
    notify('Создана копия карточки сотрудника', 'success');
  };

  const handleBulkArchive = () => {
    if (checkedIds.size === 0) return;
    const now = new Date().toISOString();
    commitChange(
      `Массовое архивирование (${checkedIds.size})`,
      (prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          checkedIds.has(e.id) ? { ...e, archived: true, archivedAt: now } : e
        ),
        planObjects: prev.planObjects.map((o) =>
          o.kind === 'employee_card' && o.employeeId && checkedIds.has(o.employeeId)
            ? { ...o, archived: true, archivedAt: now }
            : o
        ),
      }),
      { category: 'archive', details: `Архивировано сотрудников: ${checkedIds.size}` }
    );
    notify(`В архив отправлено: ${checkedIds.size}`, 'info');
    setCheckedIds(new Set());
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc((v) => !v);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Сотрудники</h1>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Найдено записей: <span className="font-mono tabular-nums text-[#e6eaf0]">{filtered.length}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {checkedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkArchive}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#3b2930] bg-[#22171b] px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-[#2d1c22]"
            >
              <Archive className="h-3.5 w-3.5" />
              В архив ({checkedIds.size})
            </button>
          )}
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563eb]"
          >
            <Plus className="h-4 w-4" />
            Добавить сотрудника
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#252e3f] bg-[#141922] p-2.5 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748b]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ФИО, штатный №, должность, кабинет, email..."
            className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] py-1.5 pl-8 pr-3 text-[#e6eaf0] placeholder-[#64748b] outline-none focus:border-[#3b82f6]"
          />
        </div>
        <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} className="rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#cbd5e1]">
          <option value="all">Пол: все</option>
          <option value="male">Мужской</option>
          <option value="female">Женский</option>
        </select>
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="max-w-[210px] rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#cbd5e1]">
          <option value="all">Подразделение: все</option>
          {data.departments.filter((d) => !d.archived).map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select value={officeFilter} onChange={(e) => setOfficeFilter(e.target.value)} className="max-w-[190px] rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#cbd5e1]">
          <option value="all">Офис: все</option>
          {offices.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
        <select value={seatFilter} onChange={(e) => setSeatFilter(e.target.value)} className="rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#cbd5e1]">
          <option value="all">Статус РМ: все</option>
          <option value="with">Есть рабочее место</option>
          <option value="without">Без рабочего места</option>
          <option value="no-sup">Без руководителя</option>
        </select>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto rounded-xl border border-[#252e3f] bg-[#141922]">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-[#252e3f] bg-[#171d27] text-[#94a3b8]">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && checkedIds.size === filtered.length}
                  onChange={(e) =>
                    setCheckedIds(e.target.checked ? new Set(filtered.map((x) => x.id)) : new Set())
                  }
                  className="accent-[#3b82f6]"
                />
              </th>
              <th className="px-3 py-2.5 font-medium">
                <button type="button" onClick={() => toggleSort('staffNumber')} className="inline-flex items-center gap-1 hover:text-white">
                  Шт. № <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 font-medium">
                <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-white">
                  ФИО <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 font-medium">
                <button type="button" onClick={() => toggleSort('position')} className="inline-flex items-center gap-1 hover:text-white">
                  Должность <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 font-medium">Подразделение</th>
              <th className="px-3 py-2.5 font-medium">Кабинет / РМ</th>
              <th className="px-3 py-2.5 font-medium">Телефон</th>
              <th className="px-3 py-2.5 text-right font-medium">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252e3f]">
            {filtered.map((emp) => {
              const dept = emp.departmentId ? deptById.get(emp.departmentId)?.name : '—';
              const rm = emp.roomId ? locById.get(emp.roomId) : undefined;
              return (
                <tr key={emp.id} className="hover:bg-[#1a212e]/70">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={checkedIds.has(emp.id)}
                      onChange={() =>
                        setCheckedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(emp.id)) next.delete(emp.id);
                          else next.add(emp.id);
                          return next;
                        })
                      }
                      className="accent-[#3b82f6]"
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-[#cbd5e1]">{emp.staffNumber}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => openEmployeeCard(emp.id)}
                      className="text-left font-medium text-[#e6eaf0] hover:text-[#60a5fa]"
                    >
                      {FULL_NAME(emp)}
                    </button>
                    <div className="text-[10.5px] text-[#64748b]">
                      {emp.gender === 'male' ? 'М' : emp.gender === 'female' ? 'Ж' : '—'}
                      {emp.status === 'acting' ? ' · И.О.' : emp.status === 'vacant' ? ' · Вакансия' : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#cbd5e1]">{emp.position}</td>
                  <td className="px-3 py-2.5 text-[#94a3b8]">{dept}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-[#94a3b8]">
                    {rm ? `каб. ${rm.code || rm.name}` : '—'}
                    {emp.workplaceCode ? ` · ${emp.workplaceCode}` : ''}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-[#94a3b8]">
                    {emp.workPhone || emp.mobilePhone || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => goToEmployeeOnPlan(emp.id)}
                        className="rounded p-1 text-[#94a3b8] hover:bg-[#252e3f] hover:text-white"
                        title="Показать на плане"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => goToEmployeeInOrg(emp.id)}
                        className="rounded p-1 text-[#94a3b8] hover:bg-[#252e3f] hover:text-white"
                        title="Показать в оргструктуре"
                      >
                        <Network className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(emp)}
                        className="rounded p-1 text-[#94a3b8] hover:bg-[#252e3f] hover:text-white"
                        title="Дублировать"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-[#64748b]">
                  Сотрудники по выбранным условиям не найдены.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
