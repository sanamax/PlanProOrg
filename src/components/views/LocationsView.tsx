import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Building2,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Image as ImageIcon,
  Layers,
  Map as MapIcon,
  MapPin,
  Plus,
  Save,
  X,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { LocationLevel, LocationNode, RoomCategory } from '../../types/models';
import {
  FULL_NAME,
  LOCATION_LEVEL_LABELS,
  ROOM_CATEGORY_LABELS,
  uid,
} from '../../types/models';
import { ArchiveConfirmModal } from '../common/ArchiveConfirmModal';

const NEXT_LEVEL: Record<LocationLevel, LocationLevel> = {
  organization: 'region',
  region: 'city',
  city: 'address',
  address: 'office',
  office: 'building',
  building: 'floor',
  floor: 'room',
  room: 'room',
};

export function LocationsView() {
  const { data, upsertLocation, goToFloorPlan, commitChange, notify } = useApp();
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(data.locations.filter((l) => !l.archived && l.level !== 'room').map((l) => l.id))
  );
  const [selectedId, setSelectedId] = useState<string>('loc_off_hq');
  const [editing, setEditing] = useState<LocationNode | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<LocationNode | null>(null);
  const bgRef = useRef<HTMLInputElement>(null);

  const activeLocs = useMemo(() => data.locations.filter((l) => !l.archived), [data.locations]);
  const selected = activeLocs.find((l) => l.id === selectedId) ?? activeLocs[0];
  const empById = useMemo(() => new Map(data.employees.map((e) => [e.id, e])), [data.employees]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const countDescendants = (rootId: string) => {
    const ids = new Set<string>([rootId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const l of activeLocs) {
        if (l.parentId && ids.has(l.parentId) && !ids.has(l.id)) {
          ids.add(l.id);
          changed = true;
        }
      }
    }
    const rooms = activeLocs.filter((l) => ids.has(l.id) && l.level === 'room').length;
    const employees = data.employees.filter(
      (e) =>
        !e.archived &&
        e.status !== 'vacant' &&
        ((e.locationId && ids.has(e.locationId)) ||
          (e.buildingId && ids.has(e.buildingId)) ||
          (e.floorId && ids.has(e.floorId)) ||
          (e.roomId && ids.has(e.roomId)))
    ).length;
    return { ids, rooms, employees };
  };

  const handleAddChild = (parent: LocationNode) => {
    const lvl = NEXT_LEVEL[parent.level];
    const node: LocationNode = {
      id: uid('loc'),
      parentId: parent.id,
      level: lvl,
      name: `Новый объект (${LOCATION_LEVEL_LABELS[lvl]})`,
      region: parent.region,
      city: parent.city,
      address: parent.address,
      floorNumber: lvl === 'floor' ? 1 : undefined,
      roomCategory: lvl === 'room' ? 'office' : undefined,
      createdAt: new Date().toISOString(),
    };
    setEditing(node);
    setExpanded((prev) => new Set(prev).add(parent.id));
  };

  const handleDuplicate = (node: LocationNode) => {
    const copy: LocationNode = {
      ...node,
      id: uid('loc'),
      name: `${node.name} (копия)`,
      createdAt: new Date().toISOString(),
    };
    upsertLocation(copy);
    setSelectedId(copy.id);
    notify('Локация продублирована', 'success');
  };

  const handleArchiveConfirm = (archiveRelated: boolean) => {
    if (!archiveTarget) return;
    const { ids } = countDescendants(archiveTarget.id);
    const now = new Date().toISOString();
    commitChange(
      `Архивирована локация: ${archiveTarget.name}`,
      (prev) => ({
        ...prev,
        locations: prev.locations.map((l) =>
          l.id === archiveTarget.id || (archiveRelated && ids.has(l.id))
            ? { ...l, archived: true, archivedAt: now }
            : l
        ),
        employees: archiveRelated
          ? prev.employees.map((e) =>
              (e.roomId && ids.has(e.roomId)) || (e.floorId && ids.has(e.floorId))
                ? { ...e, roomId: null, floorId: null, workplaceCode: '' }
                : e
            )
          : prev.employees,
      }),
      { category: 'archive', details: archiveTarget.name }
    );
    notify(`Локация «${archiveTarget.name}» перемещена в архив`, 'info');
    setArchiveTarget(null);
  };

  const handleUploadFloorBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected || selected.level !== 'floor') return;
    const reader = new FileReader();
    reader.onload = () => {
      upsertLocation({ ...selected, backgroundImage: String(reader.result), backgroundOpacity: 0.35 });
      notify('Схема этажа загружена', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const renderTree = (parentId: string | null, depth: number) => {
    const nodes = activeLocs.filter((l) => l.parentId === parentId);
    return nodes.map((node) => {
      const children = activeLocs.filter((l) => l.parentId === node.id);
      const isExp = expanded.has(node.id);
      const isSel = selected?.id === node.id;
      return (
        <div key={node.id}>
          <div
            onClick={() => setSelectedId(node.id)}
            style={{ paddingLeft: 10 + depth * 16 }}
            className={`flex cursor-pointer items-center justify-between gap-2 rounded-md py-1.5 pr-2 text-xs transition-colors ${
              isSel ? 'bg-[#1a2538] text-white' : 'text-[#cbd5e1] hover:bg-[#1a212e]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {children.length > 0 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand(node.id);
                  }}
                  className="shrink-0 text-[#64748b] hover:text-white"
                >
                  {isExp ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              {node.level === 'floor' ? (
                <Layers className="h-3.5 w-3.5 shrink-0 text-[#60a5fa]" />
              ) : node.level === 'room' ? (
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748b]" />
              ) : (
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" />
              )}
              <span className="truncate">
                {node.code ? `${node.code} · ` : ''}
                {node.name}
              </span>
            </div>
            <span className="shrink-0 text-[10px] text-[#64748b]">{LOCATION_LEVEL_LABELS[node.level]}</span>
          </div>
          {isExp && children.length > 0 && renderTree(node.id, depth + 1)}
        </div>
      );
    });
  };

  const selectedStats = selected ? countDescendants(selected.id) : { ids: new Set<string>(), rooms: 0, employees: 0 };
  const archiveStats = archiveTarget ? countDescendants(archiveTarget.id) : { ids: new Set<string>(), rooms: 0, employees: 0 };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Hierarchy Tree */}
      <aside className="flex w-80 shrink-0 flex-col border-r border-[#252e3f] bg-[#141922] lg:w-96">
        <div className="flex items-center justify-between border-b border-[#252e3f] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#e6eaf0]">Иерархия локаций</h2>
          {selected && (
            <button
              type="button"
              onClick={() => handleAddChild(selected)}
              className="inline-flex items-center gap-1 rounded-md bg-[#3b82f6] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2563eb]"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">{renderTree(null, 0)}</div>
      </aside>

      {/* Right Detail Card */}
      <div className="flex-1 overflow-y-auto p-6">
        {selected ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-[#60a5fa]">{LOCATION_LEVEL_LABELS[selected.level]}</div>
                <h1 className="mt-1 text-2xl font-semibold text-[#e6eaf0]">
                  {selected.code ? `${selected.code} — ` : ''}
                  {selected.name}
                </h1>
                {selected.address && <p className="mt-1 text-sm text-[#94a3b8]">{selected.address}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selected.level === 'floor' && (
                  <button
                    type="button"
                    onClick={() => goToFloorPlan(selected.id)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    Открыть план
                  </button>
                )}
                {selected.level === 'room' && selected.parentId && (
                  <button
                    type="button"
                    onClick={() => goToFloorPlan(selected.parentId!)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    На плане этажа
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditing({ ...selected })}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(selected)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Дублировать
                </button>
                {selected.parentId !== null && (
                  <button
                    type="button"
                    onClick={() => setArchiveTarget(selected)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#3b2930] bg-[#22171b] px-3 py-1.5 text-xs text-rose-300 hover:bg-[#2d1c22]"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    В архив
                  </button>
                )}
              </div>
            </div>

            {/* Metadata grid */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#252e3f] bg-[#141922] p-5 sm:grid-cols-3">
              <Meta label="Регион" value={selected.region || '—'} />
              <Meta label="Город" value={selected.city || '—'} />
              <Meta label="Тип объекта" value={selected.objectType || (selected.roomCategory ? ROOM_CATEGORY_LABELS[selected.roomCategory] : '—')} />
              <Meta label="Количество помещений" value={String(selectedStats.rooms)} mono />
              <Meta label="Сотрудников" value={String(selectedStats.employees)} mono />
              <Meta
                label="Ответственный"
                value={
                  selected.responsibleEmployeeId && empById.get(selected.responsibleEmployeeId)
                    ? FULL_NAME(empById.get(selected.responsibleEmployeeId)!)
                    : 'Не назначен'
                }
              />
            </div>

            {selected.description && (
              <div className="rounded-xl border border-[#252e3f] bg-[#141922] p-5">
                <div className="text-xs text-[#64748b]">Описание</div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#cbd5e1]">{selected.description}</p>
              </div>
            )}

            {/* Floor plan underlay upload */}
            {selected.level === 'floor' && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#252e3f] bg-[#141922] p-5">
                <div>
                  <div className="text-sm font-medium text-[#e6eaf0]">Схема / изображение этажа</div>
                  <p className="mt-0.5 text-xs text-[#94a3b8]">
                    {selected.backgroundImage
                      ? 'Загружена подложка — отображается в графическом редакторе планов.'
                      : 'Загрузите скан БТИ или чертёж этажа для обводки стен и расстановки столов.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => bgRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Загрузить схему
                  </button>
                  <input ref={bgRef} type="file" accept="image/*" className="hidden" onChange={handleUploadFloorBg} />
                </div>
              </div>
            )}

            {/* Quick children list */}
            <div className="rounded-xl border border-[#252e3f] bg-[#141922]">
              <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3">
                <span className="text-sm font-semibold text-[#e6eaf0]">Вложенные элементы</span>
                {selected.level !== 'room' && (
                  <button
                    type="button"
                    onClick={() => handleAddChild(selected)}
                    className="text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
                  >
                    + Добавить ({LOCATION_LEVEL_LABELS[NEXT_LEVEL[selected.level]]})
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#252e3f]">
                {activeLocs.filter((l) => l.parentId === selected.id).length === 0 ? (
                  <div className="px-5 py-6 text-center text-xs text-[#64748b]">
                    Вложенных объектов пока нет.
                  </div>
                ) : (
                  activeLocs
                    .filter((l) => l.parentId === selected.id)
                    .map((child) => (
                      <div
                        key={child.id}
                        onClick={() => setSelectedId(child.id)}
                        className="flex cursor-pointer items-center justify-between px-5 py-3 text-sm hover:bg-[#1a212e]"
                      >
                        <span className="text-[#e6eaf0]">
                          {child.code ? `${child.code} · ` : ''}
                          {child.name}
                        </span>
                        <span className="text-xs text-[#64748b]">{LOCATION_LEVEL_LABELS[child.level]}</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Edit / Create Location Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-lg rounded-xl border border-[#334057] bg-[#141922] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#e6eaf0]">Карточка локации</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#94a3b8] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[#94a3b8]">Наименование *</label>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Уровень иерархии</label>
                <select
                  value={editing.level}
                  onChange={(e) => setEditing({ ...editing, level: e.target.value as LocationLevel })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]"
                >
                  {(Object.keys(LOCATION_LEVEL_LABELS) as LocationLevel[]).map((l) => (
                    <option key={l} value={l}>
                      {LOCATION_LEVEL_LABELS[l]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Код / № кабинета</label>
                <input
                  value={editing.code ?? ''}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Переместить в ветвь</label>
                <select
                  value={editing.parentId ?? ''}
                  onChange={(e) => setEditing({ ...editing, parentId: e.target.value || null })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]"
                >
                  <option value="">— корень —</option>
                  {activeLocs
                    .filter((l) => l.id !== editing.id)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({LOCATION_LEVEL_LABELS[l.level]})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Ответственный</label>
                <select
                  value={editing.responsibleEmployeeId ?? ''}
                  onChange={(e) => setEditing({ ...editing, responsibleEmployeeId: e.target.value || null })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]"
                >
                  <option value="">— не назначен —</option>
                  {data.employees
                    .filter((e) => !e.archived)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {FULL_NAME(e)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Регион</label>
                <input
                  value={editing.region ?? ''}
                  onChange={(e) => setEditing({ ...editing, region: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#94a3b8]">Город</label>
                <input
                  value={editing.city ?? ''}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[#94a3b8]">Адрес</label>
                <input
                  value={editing.address ?? ''}
                  onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]"
                />
              </div>
              {editing.level === 'room' && (
                <div>
                  <label className="mb-1 block text-[#94a3b8]">Тип помещения</label>
                  <select
                    value={editing.roomCategory ?? 'office'}
                    onChange={(e) => setEditing({ ...editing, roomCategory: e.target.value as RoomCategory })}
                    className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#e6eaf0]"
                  >
                    {(Object.keys(ROOM_CATEGORY_LABELS) as RoomCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {ROOM_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[#94a3b8]">Описание</label>
                <textarea
                  rows={2}
                  value={editing.description ?? ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#252e3f] px-5 py-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-md border border-[#252e3f] bg-[#1a212e] px-3.5 py-1.5 text-xs text-[#cbd5e1]"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!editing.name.trim()) return;
                  upsertLocation(editing);
                  setSelectedId(editing.id);
                  setEditing(null);
                  notify('Локация сохранена', 'success');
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

      <ArchiveConfirmModal
        open={Boolean(archiveTarget)}
        title="Архивирование локации"
        description={`Переместить «${archiveTarget?.name ?? ''}» в архив? Восстановить объект можно в любое время в разделе «Архив».`}
        relatedCount={archiveStats.ids.size - 1 + archiveStats.employees}
        relatedSummary={`подразделений/помещений: ${Math.max(0, archiveStats.ids.size - 1)}, сотрудников: ${archiveStats.employees}`}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => handleArchiveConfirm(false)}
        onArchiveWithChildren={() => handleArchiveConfirm(true)}
      />
    </div>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-xs text-[#64748b]">{label}</div>
      <div className={`mt-1 text-sm text-[#e6eaf0] ${mono ? 'font-mono tabular-nums' : ''}`}>{value}</div>
    </div>
  );
}
