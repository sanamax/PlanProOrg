import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignStartHorizontal,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  FlipHorizontal,
  Group,
  Lock,
  Merge,
  Split,
  Trash2,
  Ungroup,
  Unlock,
  User,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { Gender, PlanObject, RoomCategory } from '../../types/models';
import { FULL_NAME, ROOM_CATEGORY_COLORS, ROOM_CATEGORY_LABELS } from '../../types/models';

interface Props {
  selectedObjects: PlanObject[];
  onPatch: (ids: string[], patch: Partial<PlanObject>, label: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onAlign: (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => void;
  onMergeRooms: () => void;
  onSplitRoom: () => void;
}

export function ObjectInspector({
  selectedObjects,
  onPatch,
  onDuplicate,
  onDelete,
  onBringFront,
  onSendBack,
  onGroup,
  onUngroup,
  onAlign,
  onMergeRooms,
  onSplitRoom,
}: Props) {
  const { data, openEmployeeCard } = useApp();

  if (selectedObjects.length === 0) {
    return (
      <div className="flex h-full flex-col justify-between p-4 text-xs text-[#64748b]">
        <div className="space-y-3">
          <div className="text-sm font-semibold text-[#e6eaf0]">Свойства объекта</div>
          <p className="leading-relaxed">
            Выберите любой элемент на плане, чтобы изменить его размеры, положение, цвет, поворот или привязку к сотруднику.
          </p>
          <div className="space-y-1.5 border-t border-[#252e3f] pt-3 text-[11px] text-[#94a3b8]">
            <div className="font-medium text-[#cbd5e1]">Горячие клавиши</div>
            <div>Shift + клик — мультивыбор</div>
            <div>Колёсико — масштаб</div>
            <div>Пробел / СКМ — перемещение</div>
            <div>Ctrl+Z / Ctrl+Y — отмена / повтор</div>
            <div>Стрелки — сдвиг на 1 (Shift — на 10)</div>
            <div>Delete — удалить выбранное</div>
            <div>ПКМ — контекстное меню</div>
          </div>
        </div>
      </div>
    );
  }

  if (selectedObjects.length > 1) {
    const roomsCount = selectedObjects.filter((o) => o.kind === 'room').length;
    const allGrouped = selectedObjects.every((o) => Boolean(o.groupId));
    return (
      <div className="space-y-4 p-4 text-xs">
        <div>
          <div className="text-sm font-semibold text-[#e6eaf0]">
            Выбрано объектов: <span className="font-mono tabular-nums">{selectedObjects.length}</span>
          </div>
          <p className="mt-1 text-[#94a3b8]">Массовое выравнивание, группировка и порядок.</p>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] text-[#64748b]">Выравнивание</div>
          <div className="grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => onAlign('left')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По левому краю">
              <AlignStartHorizontal className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onAlign('centerX')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По центру горизонтально">
              <AlignCenterHorizontal className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onAlign('right')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По правому краю">
              <AlignEndHorizontal className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onAlign('top')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По верхнему краю">
              <ArrowUpToLine className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onAlign('centerY')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По центру вертикально">
              <AlignCenterVertical className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onAlign('bottom')} className="flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white" title="По нижнему краю">
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={allGrouped ? onUngroup : onGroup}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] py-1.5 font-medium text-[#cbd5e1] hover:text-white"
          >
            {allGrouped ? <Ungroup className="h-3.5 w-3.5" /> : <Group className="h-3.5 w-3.5" />}
            {allGrouped ? 'Разгруппировать' : 'Сгруппировать'}
          </button>
          {roomsCount === 2 && (
            <button
              type="button"
              onClick={onMergeRooms}
              className="flex items-center justify-center gap-1.5 rounded-md border border-[#3b82f6]/50 bg-[#3b82f6]/15 py-1.5 font-medium text-[#93c5fd] hover:bg-[#3b82f6]/25"
            >
              <Merge className="h-3.5 w-3.5" />
              Объединить помещения
            </button>
          )}
          <button
            type="button"
            onClick={onDuplicate}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
            Дублировать
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[#3b2930] bg-[#22171b] py-1.5 text-rose-300 hover:bg-[#2d1c22]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Удалить выбранное
          </button>
        </div>
      </div>
    );
  }

  const obj = selectedObjects[0];
  const isLine = obj.kind === 'wall' || obj.kind === 'partition';
  const linkedEmp = obj.employeeId ? data.employees.find((e) => e.id === obj.employeeId) : undefined;
  const lineLength =
    isLine && obj.x2 !== undefined && obj.y2 !== undefined
      ? Math.round(Math.hypot(obj.x2 - obj.x, obj.y2 - obj.y))
      : 0;
  const lineAngle =
    isLine && obj.x2 !== undefined && obj.y2 !== undefined
      ? Math.round((Math.atan2(obj.y2 - obj.y, obj.x2 - obj.x) * 180) / Math.PI)
      : 0;

  return (
    <div className="space-y-4 overflow-y-auto p-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[#e6eaf0]">{obj.label || obj.kind}</div>
          <div className="text-[11px] text-[#64748b]">{obj.groupId ? 'В группе' : 'Отдельный объект'}</div>
        </div>
        <button
          type="button"
          onClick={() => onPatch([obj.id], { locked: !obj.locked }, obj.locked ? 'Разблокировка объекта' : 'Блокировка объекта')}
          className={`rounded-md border p-1.5 transition-colors ${
            obj.locked
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-[#252e3f] bg-[#1a212e] text-[#94a3b8] hover:text-white'
          }`}
          title={obj.locked ? 'Разблокировать' : 'Заблокировать'}
        >
          {obj.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>

      <NumOrText
        label="Название / подпись"
        value={obj.label}
        onChange={(v) => onPatch([obj.id], { label: v }, 'Переименование объекта')}
      />

      {obj.kind === 'room' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumOrText
              label="Номер каб."
              value={obj.code ?? ''}
              onChange={(v) => onPatch([obj.id], { code: v }, 'Номер кабинета')}
            />
            <NumInput
              label="Площадь, м²"
              value={obj.areaSqm ?? Math.round((obj.width * obj.height) / 1000)}
              onChange={(v) => onPatch([obj.id], { areaSqm: Math.max(1, v) }, 'Площадь помещения')}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]">Тип помещения</label>
            <select
              value={obj.roomCategory ?? 'office'}
              onChange={(e) => {
                const cat = e.target.value as RoomCategory;
                onPatch([obj.id], { roomCategory: cat, fillColor: ROOM_CATEGORY_COLORS[cat] }, 'Тип помещения');
              }}
              className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
            >
              {(Object.keys(ROOM_CATEGORY_LABELS) as RoomCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {ROOM_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]">Цвет заливки</label>
            <input
              type="color"
              value={obj.fillColor ?? '#1b283d'}
              onChange={(e) => onPatch([obj.id], { fillColor: e.target.value }, 'Цвет помещения')}
              className="h-8 w-full cursor-pointer rounded border border-[#252e3f] bg-[#0e1116] p-0.5"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]">Примечание</label>
            <textarea
              rows={2}
              value={obj.notes ?? ''}
              onChange={(e) => onPatch([obj.id], { notes: e.target.value }, 'Примечание к помещению')}
              className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
            />
          </div>
          <button
            type="button"
            onClick={onSplitRoom}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white"
          >
            <Split className="h-3.5 w-3.5" />
            Разделить помещение
          </button>
        </>
      )}

      {isLine ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <NumInput label="X1" value={Math.round(obj.x)} onChange={(v) => onPatch([obj.id], { x: v }, 'Сдвиг стены')} />
            <NumInput label="Y1" value={Math.round(obj.y)} onChange={(v) => onPatch([obj.id], { y: v }, 'Сдвиг стены')} />
            <NumInput label="X2" value={Math.round(obj.x2 ?? obj.x + obj.width)} onChange={(v) => onPatch([obj.id], { x2: v }, 'Сдвиг стены')} />
            <NumInput label="Y2" value={Math.round(obj.y2 ?? obj.y)} onChange={(v) => onPatch([obj.id], { y2: v }, 'Сдвиг стены')} />
          </div>
          <div className="flex items-center justify-between rounded-md bg-[#0e1116] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-[#94a3b8]">
            <span>Длина: {(lineLength / 20).toFixed(1)} м ({lineLength}px)</span>
            <span>Угол: {lineAngle}°</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumInput
              label="Толщина, px"
              value={obj.thickness ?? 10}
              onChange={(v) => onPatch([obj.id], { thickness: Math.max(2, Math.min(40, v)) }, 'Толщина стены')}
            />
            <div>
              <label className="mb-1 block text-[11px] text-[#94a3b8]">Цвет</label>
              <input
                type="color"
                value={obj.color ?? '#64748b'}
                onChange={(e) => onPatch([obj.id], { color: e.target.value }, 'Цвет стены')}
                className="h-7 w-full cursor-pointer rounded border border-[#252e3f] bg-[#0e1116] p-0.5"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <NumInput label="X" value={Math.round(obj.x)} onChange={(v) => onPatch([obj.id], { x: v }, 'Позиция')} />
            <NumInput label="Y" value={Math.round(obj.y)} onChange={(v) => onPatch([obj.id], { y: v }, 'Позиция')} />
            <NumInput label="Ширина" value={Math.round(obj.width)} onChange={(v) => onPatch([obj.id], { width: Math.max(12, v) }, 'Размер')} />
            <NumInput label="Высота" value={Math.round(obj.height)} onChange={(v) => onPatch([obj.id], { height: Math.max(10, v) }, 'Размер')} />
          </div>
          <NumInput
            label="Поворот, °"
            value={Math.round(obj.rotation || 0)}
            onChange={(v) => onPatch([obj.id], { rotation: ((v % 360) + 360) % 360 }, 'Поворот объекта')}
          />
        </div>
      )}

      {obj.kind === 'door' && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-[#94a3b8]">Направление открывания</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['left-in', 'right-in', 'left-out', 'right-out'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => onPatch([obj.id], { swingDirection: dir }, 'Направление двери')}
                className={`inline-flex items-center justify-center gap-1 rounded border py-1 text-[11px] ${
                  (obj.swingDirection ?? 'left-in') === dir
                    ? 'border-[#3b82f6] bg-[#3b82f6]/15 text-[#93c5fd]'
                    : 'border-[#252e3f] bg-[#1a212e] text-[#94a3b8] hover:text-white'
                }`}
              >
                <FlipHorizontal className="h-3 w-3" />
                {dir === 'left-in' ? 'Лев. внутрь' : dir === 'right-in' ? 'Прав. внутрь' : dir === 'left-out' ? 'Лев. наружу' : 'Прав. наружу'}
              </button>
            ))}
          </div>
        </div>
      )}

      {(obj.kind === 'employee_card' || obj.kind === 'free_workplace' || obj.kind === 'temp_workplace') && (
        <div className="space-y-2 border-t border-[#252e3f] pt-3">
          <NumOrText
            label="Номер рабочего места"
            value={obj.workplaceCode ?? obj.code ?? ''}
            onChange={(v) => onPatch([obj.id], { workplaceCode: v, code: v }, 'Номер рабочего места')}
          />
          {obj.kind === 'employee_card' && (
            <>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Привязанный сотрудник</label>
                <select
                  value={obj.employeeId ?? ''}
                  onChange={(e) => {
                    const eid = e.target.value || null;
                    const emp = eid ? data.employees.find((x) => x.id === eid) : undefined;
                    onPatch(
                      [obj.id],
                      {
                        employeeId: eid,
                        label: emp ? `${emp.lastName} ${emp.firstName ? emp.firstName[0] + '.' : ''}${emp.middleName ? emp.middleName[0] + '.' : ''}`.trim() : obj.label,
                        genderHint: emp?.gender ?? obj.genderHint,
                        workplaceCode: emp?.workplaceCode || obj.workplaceCode,
                      },
                      'Привязка сотрудника к месту'
                    );
                  }}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                >
                  <option value="">— не привязан —</option>
                  {data.employees
                    .filter((e) => !e.archived)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {FULL_NAME(e)} ({e.staffNumber})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Индикатор пола</label>
                <select
                  value={obj.genderHint ?? 'unspecified'}
                  onChange={(e) => onPatch([obj.id], { genderHint: e.target.value as Gender }, 'Индикатор пола')}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                >
                  <option value="male">Мужской</option>
                  <option value="female">Женский</option>
                  <option value="unspecified">Универсальный</option>
                </select>
              </div>
              {linkedEmp && (
                <button
                  type="button"
                  onClick={() => openEmployeeCard(linkedEmp.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#3b82f6] py-1.5 font-medium text-white hover:bg-[#2563eb]"
                >
                  <User className="h-3.5 w-3.5" />
                  Открыть карточку
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Order & Actions */}
      <div className="space-y-1.5 border-t border-[#252e3f] pt-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={onBringFront} className="inline-flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white">
            <ArrowUpToLine className="h-3.5 w-3.5" />
            Вперёд
          </button>
          <button type="button" onClick={onSendBack} className="inline-flex items-center justify-center gap-1 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white">
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Назад
          </button>
        </div>
        <button type="button" onClick={onDuplicate} className="flex w-full items-center justify-center gap-1.5 rounded border border-[#252e3f] bg-[#1a212e] py-1.5 text-[#cbd5e1] hover:text-white">
          <Copy className="h-3.5 w-3.5" />
          Дублировать
        </button>
        <button type="button" onClick={onDelete} className="flex w-full items-center justify-center gap-1.5 rounded border border-[#3b2930] bg-[#22171b] py-1.5 text-rose-300 hover:bg-[#2d1c22]">
          <Trash2 className="h-3.5 w-3.5" />
          Удалить
        </button>
      </div>
    </div>
  );
}

function NumInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] text-[#94a3b8]">{label}</label>
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
      />
    </div>
  );
}

function NumOrText({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] text-[#94a3b8]">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
      />
    </div>
  );
}
