import { useMemo, useState } from 'react';
import { AlertTriangle, MapPin, Search } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { FULL_NAME } from '../../types/models';

export function WorkplacesView() {
  const { data, goToFloorPlan, openEmployeeCard } = useApp();
  const [filter, setFilter] = useState<'all' | 'occupied' | 'free' | 'temp' | 'conflict'>('all');
  const [query, setQuery] = useState('');

  const locById = useMemo(() => new Map(data.locations.map((l) => [l.id, l])), [data.locations]);
  const empById = useMemo(() => new Map(data.employees.map((e) => [e.id, e])), [data.employees]);

  const rows = useMemo(() => {
    const seats = data.planObjects.filter(
      (o) => !o.archived && (o.kind === 'employee_card' || o.kind === 'free_workplace' || o.kind === 'temp_workplace')
    );

    const codeCounts = new Map<string, number>();
    seats.forEach((s) => {
      const k = `${s.floorId}::${(s.workplaceCode || s.code || '').trim()}`;
      if (s.kind === 'employee_card' && (s.workplaceCode || s.code)) {
        codeCounts.set(k, (codeCounts.get(k) ?? 0) + 1);
      }
    });

    const q = query.trim().toLowerCase();
    return seats
      .map((s) => {
        const emp = s.employeeId ? empById.get(s.employeeId) : undefined;
        const flr = locById.get(s.floorId);
        const rm = s.roomId ? locById.get(s.roomId) : undefined;
        const code = (s.workplaceCode || s.code || '—').trim();
        const isConflict = s.kind === 'employee_card' && (codeCounts.get(`${s.floorId}::${code}`) ?? 0) > 1;
        const status: 'occupied' | 'free' | 'temp' =
          s.kind === 'employee_card' ? 'occupied' : s.kind === 'free_workplace' ? 'free' : 'temp';
        return { s, emp, flr, rm, code, isConflict, status };
      })
      .filter((r) => {
        if (filter === 'conflict') return r.isConflict;
        if (filter !== 'all' && r.status !== filter) return false;
        if (!q) return true;
        return [r.code, r.emp ? FULL_NAME(r.emp) : '', r.flr?.name ?? '', r.rm?.name ?? '', r.rm?.code ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [data.planObjects, empById, locById, filter, query]);

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Рабочие места</h1>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Контроль занятости, свободных и временных мест, проверка дублирования рассадки.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#141922] border border-[#252e3f] p-1 text-xs">
            {(
              [
                ['all', 'Все'],
                ['occupied', 'Занятые'],
                ['free', 'Свободные'],
                ['temp', 'Временные'],
                ['conflict', 'Конфликты'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  filter === k ? 'bg-[#3b82f6] text-white font-medium' : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748b]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск места..."
              className="h-8 rounded-md border border-[#252e3f] bg-[#141922] pl-8 pr-3 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
            />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-[#252e3f] bg-[#141922]">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="sticky top-0 border-b border-[#252e3f] bg-[#171d27] text-[#94a3b8]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Номер РМ</th>
              <th className="px-4 py-2.5 font-medium">Статус</th>
              <th className="px-4 py-2.5 font-medium">Сотрудник</th>
              <th className="px-4 py-2.5 font-medium">Этаж</th>
              <th className="px-4 py-2.5 font-medium">Кабинет</th>
              <th className="px-4 py-2.5 text-right font-medium">План</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252e3f]">
            {rows.map(({ s, emp, flr, rm, code, isConflict, status }) => (
              <tr key={s.id} className="hover:bg-[#1a212e]/70">
                <td className="px-4 py-2.5 font-mono tabular-nums text-[#e6eaf0]">
                  <span className="inline-flex items-center gap-1.5">
                    {code}
                    {isConflict && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-300" title="Несколько сотрудников на одном номере РМ">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        дубль
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={
                      status === 'occupied'
                        ? 'text-sky-300'
                        : status === 'free'
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }
                  >
                    {status === 'occupied' ? 'Занято' : status === 'free' ? 'Свободно' : 'Временное'}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {emp ? (
                    <button type="button" onClick={() => openEmployeeCard(emp.id)} className="font-medium text-[#e6eaf0] hover:text-[#60a5fa]">
                      {FULL_NAME(emp)}
                    </button>
                  ) : (
                    <span className="text-[#64748b]">—</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-[#94a3b8]">{flr?.name ?? '—'}</td>
                <td className="px-4 py-2.5 text-[#94a3b8]">{rm ? `${rm.code ? `${rm.code} · ` : ''}${rm.name}` : '—'}</td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => goToFloorPlan(s.floorId)}
                    className="inline-flex items-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] px-2.5 py-1 text-xs text-[#cbd5e1] hover:text-white"
                  >
                    <MapPin className="h-3 w-3" />
                    Открыть
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-[#64748b]">
                  Рабочие места по заданному фильтру отсутствуют.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
