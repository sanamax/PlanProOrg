import { useMemo, useState } from 'react';
import { Archive, Edit3, Network, Plus, Save, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { Department, DepartmentLevel } from '../../types/models';
import { DEPARTMENT_LEVEL_LABELS, FULL_NAME, uid } from '../../types/models';

export function DepartmentsView() {
  const { data, upsertDepartment, commitChange, setActiveSection, notify } = useApp();
  const [editing, setEditing] = useState<Department | null>(null);

  const activeDepts = useMemo(() => data.departments.filter((d) => !d.archived), [data.departments]);
  const empById = useMemo(() => new Map(data.employees.map((e) => [e.id, e])), [data.employees]);
  const deptById = useMemo(() => new Map(activeDepts.map((d) => [d.id, d])), [activeDepts]);

  const handleCreate = () => {
    setEditing({
      id: uid('dept'),
      parentId: activeDepts[0]?.id ?? null,
      name: 'Новое подразделение',
      level: 'division',
      headEmployeeId: null,
      code: `D-${Math.floor(100 + Math.random() * 899)}`,
      vacantCount: 0,
      createdAt: new Date().toISOString(),
    });
  };

  const handleArchive = (d: Department) => {
    commitChange(
      `Архивировано подразделение: ${d.name}`,
      (prev) => ({
        ...prev,
        departments: prev.departments.map((x) =>
          x.id === d.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
        ),
      }),
      { category: 'archive', details: d.name }
    );
    notify(`Подразделение «${d.name}» в архиве`, 'info');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Подразделения</h1>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Всего активных подразделений: <span className="font-mono tabular-nums text-[#e6eaf0]">{activeDepts.length}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('orgchart')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-2 text-xs font-medium text-[#cbd5e1] hover:text-white"
          >
            <Network className="h-4 w-4" />
            Открыть дерево
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563eb]"
          >
            <Plus className="h-4 w-4" />
            Создать подразделение
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-[#252e3f] bg-[#141922]">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="sticky top-0 border-b border-[#252e3f] bg-[#171d27] text-[#94a3b8]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Код</th>
              <th className="px-4 py-2.5 font-medium">Наименование</th>
              <th className="px-4 py-2.5 font-medium">Уровень</th>
              <th className="px-4 py-2.5 font-medium">Вышестоящее</th>
              <th className="px-4 py-2.5 font-medium">Руководитель</th>
              <th className="px-4 py-2.5 text-right font-medium">Сотр.</th>
              <th className="px-4 py-2.5 text-right font-medium">Вакансий</th>
              <th className="px-4 py-2.5 text-right font-medium">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252e3f]">
            {activeDepts.map((d) => {
              const head = d.headEmployeeId ? empById.get(d.headEmployeeId) : undefined;
              const parent = d.parentId ? deptById.get(d.parentId) : undefined;
              const cnt = data.employees.filter((e) => !e.archived && e.status !== 'vacant' && e.departmentId === d.id).length;
              return (
                <tr key={d.id} className="hover:bg-[#1a212e]/70">
                  <td className="px-4 py-2.5 font-mono text-[#94a3b8]">{d.code || '—'}</td>
                  <td className="px-4 py-2.5 font-medium text-[#e6eaf0]">{d.name}</td>
                  <td className="px-4 py-2.5 text-[#94a3b8]">{DEPARTMENT_LEVEL_LABELS[d.level]}</td>
                  <td className="px-4 py-2.5 text-[#94a3b8]">{parent?.name ?? '—'}</td>
                  <td className="px-4 py-2.5 text-[#cbd5e1]">{head ? FULL_NAME(head) : '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#e6eaf0]">{cnt}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-300">{d.vacantCount ?? 0}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setEditing({ ...d })} className="rounded p-1 text-[#94a3b8] hover:bg-[#252e3f] hover:text-white" title="Редактировать">
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      {d.parentId !== null && (
                        <button type="button" onClick={() => handleArchive(d)} className="rounded p-1 text-rose-300 hover:bg-rose-500/15" title="В архив">
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-md rounded-xl border border-[#334057] bg-[#141922] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#e6eaf0]">Карточка подразделения</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#94a3b8] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block text-[#94a3b8]">Наименование *</label>
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#94a3b8]">Уровень</label>
                  <select value={editing.level} onChange={(e) => setEditing({ ...editing, level: e.target.value as DepartmentLevel })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]">
                    {(Object.keys(DEPARTMENT_LEVEL_LABELS) as DepartmentLevel[]).map((l) => (
                      <option key={l} value={l}>{DEPARTMENT_LEVEL_LABELS[l]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#94a3b8]">Код</label>
                  <input value={editing.code ?? ''} onChange={(e) => setEditing({ ...editing, code: e.target.value })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Вышестоящее подразделение</label>
                <select value={editing.parentId ?? ''} onChange={(e) => setEditing({ ...editing, parentId: e.target.value || null })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]">
                  <option value="">— корень —</option>
                  {activeDepts.filter((x) => x.id !== editing.id).map((x) => (
                    <option key={x.id} value={x.id}>{x.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Руководитель</label>
                <select value={editing.headEmployeeId ?? ''} onChange={(e) => setEditing({ ...editing, headEmployeeId: e.target.value || null })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]">
                  <option value="">— не назначен —</option>
                  {data.employees.filter((e) => !e.archived).map((e) => (
                    <option key={e.id} value={e.id}>{FULL_NAME(e)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Количество вакансий</label>
                <input type="number" min={0} value={editing.vacantCount ?? 0} onChange={(e) => setEditing({ ...editing, vacantCount: Math.max(0, Number(e.target.value)) })} className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 font-mono text-[#e6eaf0]" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#252e3f] px-5 py-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-[#252e3f] bg-[#1a212e] px-3.5 py-1.5 text-xs text-[#cbd5e1]">Отмена</button>
              <button
                type="button"
                onClick={() => {
                  if (!editing.name.trim()) return;
                  upsertDepartment(editing);
                  setEditing(null);
                  notify('Подразделение сохранено', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
              >
                <Save className="h-3.5 w-3.5" />
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
