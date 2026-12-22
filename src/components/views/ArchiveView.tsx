import { useMemo, useState } from 'react';
import { RotateCcw, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { ArchiveEntityType } from '../../types/models';
import { FULL_NAME } from '../../types/models';
import { ArchiveConfirmModal } from '../common/ArchiveConfirmModal';

interface ArchiveRow {
  id: string;
  type: ArchiveEntityType;
  typeLabel: string;
  title: string;
  subtitle: string;
  archivedAt: string;
}

export function ArchiveView() {
  const {
    data,
    commitChange,
    deleteEmployeePermanent,
    deleteDepartmentPermanent,
    deleteLocationPermanent,
    notify,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState<'all' | ArchiveEntityType>('all');
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ArchiveRow | null>(null);

  const items = useMemo<ArchiveRow[]>(() => {
    const out: ArchiveRow[] = [];
    data.employees
      .filter((e) => e.archived)
      .forEach((e) =>
        out.push({
          id: e.id,
          type: 'employee',
          typeLabel: 'Сотрудник',
          title: FULL_NAME(e),
          subtitle: `${e.staffNumber} · ${e.position}`,
          archivedAt: e.archivedAt ?? e.updatedAt,
        })
      );
    data.departments
      .filter((d) => d.archived)
      .forEach((d) =>
        out.push({
          id: d.id,
          type: 'department',
          typeLabel: 'Подразделение',
          title: d.name,
          subtitle: d.code ?? d.level,
          archivedAt: d.archivedAt ?? d.createdAt,
        })
      );
    data.locations
      .filter((l) => l.archived)
      .forEach((l) =>
        out.push({
          id: l.id,
          type: 'location',
          typeLabel: 'Локация',
          title: l.name,
          subtitle: l.address ?? l.level,
          archivedAt: l.archivedAt ?? l.createdAt,
        })
      );
    data.planObjects
      .filter((o) => o.archived)
      .forEach((o) =>
        out.push({
          id: o.id,
          type: 'planObject',
          typeLabel: 'Объект плана',
          title: o.label || o.kind,
          subtitle: o.workplaceCode || o.code || '',
          archivedAt: o.archivedAt ?? new Date().toISOString(),
        })
      );

    const q = query.trim().toLowerCase();
    return out
      .filter((x) => (typeFilter === 'all' ? true : x.type === typeFilter))
      .filter((x) => !q || x.title.toLowerCase().includes(q) || x.subtitle.toLowerCase().includes(q))
      .sort((a, b) => b.archivedAt.localeCompare(a.archivedAt));
  }, [data, typeFilter, query]);

  const restoreItem = (row: ArchiveRow) => {
    commitChange(
      `Восстановлено из архива: ${row.title}`,
      (prev) => ({
        ...prev,
        employees:
          row.type === 'employee'
            ? prev.employees.map((e) => (e.id === row.id ? { ...e, archived: false, archivedAt: null } : e))
            : prev.employees,
        departments:
          row.type === 'department'
            ? prev.departments.map((d) => (d.id === row.id ? { ...d, archived: false, archivedAt: null } : d))
            : prev.departments,
        locations:
          row.type === 'location'
            ? prev.locations.map((l) => (l.id === row.id ? { ...l, archived: false, archivedAt: null } : l))
            : prev.locations,
        planObjects:
          row.type === 'planObject'
            ? prev.planObjects.map((o) => (o.id === row.id ? { ...o, archived: false, archivedAt: null } : o))
            : prev.planObjects,
      }),
      { category: 'archive', details: `Восстановление: ${row.title}` }
    );
    notify(`Восстановлено: ${row.title}`, 'success');
  };

  const confirmPermanentDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'employee') deleteEmployeePermanent(deleteTarget.id);
    else if (deleteTarget.type === 'department') deleteDepartmentPermanent(deleteTarget.id);
    else if (deleteTarget.type === 'location') deleteLocationPermanent(deleteTarget.id);
    else {
      commitChange('Удалён объект плана', (prev) => ({
        ...prev,
        planObjects: prev.planObjects.filter((o) => o.id !== deleteTarget.id),
      }));
    }
    notify(`Удалено безвозвратно: ${deleteTarget.title}`, 'info');
    setDeleteTarget(null);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Архив</h1>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Безопасное хранение архивных сотрудников, подразделений, локаций и объектов планов.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#252e3f] bg-[#141922] p-1 text-xs">
            {(
              [
                ['all', 'Все'],
                ['employee', 'Сотрудники'],
                ['department', 'Подразделения'],
                ['location', 'Локации'],
                ['planObject', 'Объекты'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTypeFilter(k)}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  typeFilter === k ? 'bg-[#3b82f6] text-white font-medium' : 'text-[#94a3b8] hover:text-white'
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
              placeholder="Поиск в архиве..."
              className="h-8 rounded-md border border-[#252e3f] bg-[#141922] pl-8 pr-3 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
            />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-[#252e3f] bg-[#141922]">
        {items.length === 0 ? (
          <div className="flex h-full items-center justify-center py-16 text-sm text-[#64748b]">
            Архив пуст. Архивированные записи будут отображаться здесь с возможностью восстановления.
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="sticky top-0 border-b border-[#252e3f] bg-[#171d27] text-[#94a3b8]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Тип</th>
                <th className="px-4 py-2.5 font-medium">Наименование</th>
                <th className="px-4 py-2.5 font-medium">Описание</th>
                <th className="px-4 py-2.5 font-medium">Дата архивирования</th>
                <th className="px-4 py-2.5 text-right font-medium">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252e3f]">
              {items.map((row) => (
                <tr key={`${row.type}-${row.id}`} className="hover:bg-[#1a212e]/70">
                  <td className="px-4 py-2.5 text-[#94a3b8]">{row.typeLabel}</td>
                  <td className="px-4 py-2.5 font-medium text-[#e6eaf0]">{row.title}</td>
                  <td className="px-4 py-2.5 text-[#94a3b8]">{row.subtitle || '—'}</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#64748b]">
                    {new Date(row.archivedAt).toLocaleString('ru-RU')}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => restoreItem(row)}
                        className="inline-flex items-center gap-1 rounded border border-[#334057] bg-[#1a212e] px-2.5 py-1 text-xs text-[#cbd5e1] hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Восстановить
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex items-center gap-1 rounded border border-[#3b2930] bg-[#22171b] px-2.5 py-1 text-xs text-rose-300 hover:bg-[#2d1c22]"
                      >
                        <Trash2 className="h-3 w-3" />
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ArchiveConfirmModal
        open={Boolean(deleteTarget)}
        title="Полное удаление объекта"
        description={`Удалить «${deleteTarget?.title ?? ''}» без возможности восстановления?`}
        confirmLabel="Удалить навсегда"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmPermanentDelete}
      />
    </div>
  );
}
