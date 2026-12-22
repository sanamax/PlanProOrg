import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Check,
  Copy,
  Edit3,
  MapPin,
  Network,
  Save,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { Employee, EmploymentStatus, Gender } from '../../types/models';
import { FULL_NAME } from '../../types/models';

export function EmployeeModal() {
  const {
    data,
    openEmployeeModalId,
    closeEmployeeCard,
    copyText,
    upsertEmployee,
    goToEmployeeOnPlan,
    goToEmployeeInOrg,
    commitChange,
    notify,
  } = useApp();

  const employee = useMemo(
    () => data.employees.find((e) => e.id === openEmployeeModalId) ?? null,
    [data.employees, openEmployeeModalId]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Employee | null>(null);

  useEffect(() => {
    if (employee) {
      setDraft({ ...employee, customFields: { ...employee.customFields } });
      setIsEditing(false);
    }
  }, [employee?.id]);

  // Notice: Per TZ 5.3, this card MUST NOT close on outside click or Escape key —
  // ONLY via the top-right «X» button.
  if (!employee || !draft) return null;

  const dept = employee.departmentId
    ? data.departments.find((d) => d.id === employee.departmentId)
    : undefined;
  const supervisor = employee.supervisorId
    ? data.employees.find((e) => e.id === employee.supervisorId)
    : undefined;
  const subordinates = data.employees.filter(
    (e) => !e.archived && e.supervisorId === employee.id
  );
  const loc = employee.locationId
    ? data.locations.find((l) => l.id === employee.locationId)
    : undefined;
  const bld = employee.buildingId
    ? data.locations.find((l) => l.id === employee.buildingId)
    : undefined;
  const flr = employee.floorId
    ? data.locations.find((l) => l.id === employee.floorId)
    : undefined;
  const rm = employee.roomId
    ? data.locations.find((l) => l.id === employee.roomId)
    : undefined;

  const fullName = FULL_NAME(employee);
  const genderLabel =
    employee.gender === 'male'
      ? 'Мужской'
      : employee.gender === 'female'
      ? 'Женский'
      : 'Не указан';
  const statusLabel =
    employee.status === 'acting'
      ? 'Временно И.О.'
      : employee.status === 'vacant'
      ? 'Вакансия'
      : 'В штате';

  const copyAll = () => {
    const lines = [
      `ФИО: ${fullName}`,
      `Штатный номер: ${employee.staffNumber || '—'}`,
      `Должность: ${employee.position || '—'}`,
      `Подразделение: ${dept?.name ?? '—'}`,
      `Руководитель: ${supervisor ? FULL_NAME(supervisor) : '—'}`,
      `Локация: ${[loc?.address || loc?.name, bld?.name, flr?.name, rm ? `каб. ${rm.code || rm.name}` : ''].filter(Boolean).join(', ') || '—'}`,
      `Рабочее место: ${employee.workplaceCode || '—'}`,
      `Рабочий телефон: ${employee.workPhone || '—'}`,
      `Мобильный телефон: ${employee.mobilePhone || '—'}`,
      `Email: ${employee.email || '—'}`,
      employee.notes ? `Примечание: ${employee.notes}` : '',
    ].filter(Boolean);
    void copyText(lines.join('\n'), 'Все данные сотрудника');
  };

  const handleSave = () => {
    if (!draft.lastName.trim() || !draft.firstName.trim()) {
      notify('Заполните фамилию и имя сотрудника', 'warning');
      return;
    }
    upsertEmployee(draft);
    setIsEditing(false);
    notify('Карточка сотрудника обновлена', 'success');
  };

  const handleArchive = () => {
    commitChange(
      `Архивирован сотрудник: ${fullName}`,
      (prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === employee.id
            ? { ...e, archived: true, archivedAt: new Date().toISOString() }
            : e
        ),
        planObjects: prev.planObjects.map((o) =>
          o.kind === 'employee_card' && o.employeeId === employee.id
            ? { ...o, archived: true, archivedAt: new Date().toISOString() }
            : o
        ),
      }),
      { category: 'archive', details: `${employee.staffNumber} · ${fullName}` }
    );
    notify('Сотрудник перемещён в архив', 'info');
    closeEmployeeCard();
  };

  const floors = data.locations.filter((l) => !l.archived && l.level === 'floor');
  const rooms = data.locations.filter((l) => !l.archived && l.level === 'room');
  const buildings = data.locations.filter((l) => !l.archived && l.level === 'building');
  const offices = data.locations.filter((l) => !l.archived && (l.level === 'office' || l.level === 'address'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Карточка сотрудника ${fullName}`}
    >
      {/* Backdrop intentionally ignores clicks per TZ §5.3 */}
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#334057] bg-[#141922] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#252e3f] bg-[#171d27] px-6 py-4">
          <div className="flex min-w-0 items-center gap-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold ${
                employee.gender === 'female'
                  ? 'border-pink-400/35 bg-pink-500/15 text-pink-200'
                  : employee.gender === 'male'
                  ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                  : 'border-[#334057] bg-[#1f2937] text-[#94a3b8]'
              }`}
              title={`Пол: ${genderLabel}`}
            >
              {(employee.lastName[0] ?? '') + (employee.firstName[0] ?? '')}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-[#e6eaf0]">{fullName}</h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#94a3b8]">
                <span className="font-mono tabular-nums text-[#cbd5e1]">{employee.staffNumber || 'без №'}</span>
                <span aria-hidden="true">·</span>
                <span>{employee.position || 'Должность не указана'}</span>
                <span aria-hidden="true">·</span>
                <span className={employee.status === 'vacant' ? 'text-amber-300' : employee.status === 'acting' ? 'text-sky-300' : 'text-[#94a3b8]'}>
                  {statusLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{genderLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeEmployeeCard}
            aria-label="Закрыть карточку"
            title="Закрыть карточку"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#334057] bg-[#1a212e] text-[#cbd5e1] transition-colors hover:border-[#4b5c78] hover:bg-[#252e3f] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action & Copy Bar */}
        {!isEditing && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252e3f] bg-[#12161f] px-6 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void copyText(fullName, 'ФИО')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                ФИО
              </button>
              <button
                type="button"
                onClick={() => void copyText(employee.workPhone || employee.mobilePhone, 'Телефон')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                Телефон
              </button>
              <button
                type="button"
                onClick={() => void copyText(employee.email, 'Email')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                Email
              </button>
              <button
                type="button"
                onClick={() => void copyText(employee.position, 'Должность')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                Должность
              </button>
              <button
                type="button"
                onClick={() => void copyText(employee.staffNumber, 'Штатный номер')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                №
              </button>
              <button
                type="button"
                onClick={copyAll}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#3b82f6] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2563eb]"
              >
                <Check className="h-3.5 w-3.5" />
                Скопировать всё
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#4b5c78] hover:text-white"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Изменить
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {!isEditing ? (
            <div className="space-y-6">
              {/* Primary Grid */}
              <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                <DetailRow label="Подразделение" value={dept?.name ?? 'Не назначено'} />
                <DetailRow
                  label="Непосредственный руководитель"
                  value={supervisor ? FULL_NAME(supervisor) : 'Не назначен'}
                  action={
                    supervisor
                      ? {
                          label: 'Открыть',
                          onClick: () => goToEmployeeInOrg(supervisor.id),
                        }
                      : undefined
                  }
                />
                <DetailRow label="Локация / адрес" value={loc?.address || loc?.name || '—'} />
                <DetailRow label="Здание" value={bld?.name ?? '—'} />
                <DetailRow label="Этаж" value={flr?.name ?? '—'} />
                <DetailRow
                  label="Кабинет"
                  value={rm ? `${rm.code ? `${rm.code} — ` : ''}${rm.name}` : '—'}
                />
                <DetailRow label="Номер рабочего места" value={employee.workplaceCode || '—'} mono />
                <DetailRow label="Рабочий телефон" value={employee.workPhone || '—'} mono />
                <DetailRow label="Мобильный телефон" value={employee.mobilePhone || '—'} mono />
                <DetailRow label="Корпоративный email" value={employee.email || '—'} />
              </div>

              {/* Custom Fields */}
              {data.customFieldDefs.length > 0 && (
                <div className="border-t border-[#252e3f] pt-4">
                  <h3 className="mb-3 text-xs font-semibold text-[#94a3b8]">Дополнительные поля</h3>
                  <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                    {data.customFieldDefs.map((def) => (
                      <DetailRow
                        key={def.id}
                        label={def.label}
                        value={employee.customFields?.[def.id] || '—'}
                        mono={def.type === 'number' || def.type === 'date'}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Notes */}
              {employee.notes && (
                <div className="border-t border-[#252e3f] pt-4">
                  <h3 className="mb-1.5 text-xs font-semibold text-[#94a3b8]">Примечание</h3>
                  <p className="text-sm leading-relaxed text-[#cbd5e1]">{employee.notes}</p>
                </div>
              )}

              {/* Subordinates */}
              {subordinates.length > 0 && (
                <div className="border-t border-[#252e3f] pt-4">
                  <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-[#94a3b8]">
                    <Users className="h-3.5 w-3.5" />
                    В прямом подчинении ({subordinates.length})
                  </h3>
                  <div className="divide-y divide-[#252e3f] rounded-lg border border-[#252e3f]">
                    {subordinates.map((sub) => (
                      <div key={sub.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-medium text-[#e6eaf0]">{FULL_NAME(sub)}</span>
                          <span className="mx-2 text-[#475569]">·</span>
                          <span className="text-xs text-[#94a3b8]">{sub.position}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToEmployeeInOrg(sub.id)}
                          className="shrink-0 text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
                        >
                          В дереве
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldInput label="Фамилия *" value={draft.lastName} onChange={(v) => setDraft({ ...draft, lastName: v })} />
              <FieldInput label="Имя *" value={draft.firstName} onChange={(v) => setDraft({ ...draft, firstName: v })} />
              <FieldInput label="Отчество" value={draft.middleName} onChange={(v) => setDraft({ ...draft, middleName: v })} />
              <FieldInput label="Штатный номер *" value={draft.staffNumber} onChange={(v) => setDraft({ ...draft, staffNumber: v })} />
              <FieldSelect
                label="Пол"
                value={draft.gender}
                onChange={(v) => setDraft({ ...draft, gender: v as Gender })}
                options={[
                  { value: 'male', label: 'Мужской' },
                  { value: 'female', label: 'Женский' },
                  { value: 'unspecified', label: 'Не указан' },
                ]}
              />
              <FieldSelect
                label="Статус позиции"
                value={draft.status}
                onChange={(v) => setDraft({ ...draft, status: v as EmploymentStatus })}
                options={[
                  { value: 'active', label: 'В штате' },
                  { value: 'acting', label: 'Временно И.О.' },
                  { value: 'vacant', label: 'Вакансия' },
                ]}
              />
              <FieldInput label="Должность" value={draft.position} onChange={(v) => setDraft({ ...draft, position: v })} />
              <FieldSelect
                label="Подразделение"
                value={draft.departmentId ?? ''}
                onChange={(v) => setDraft({ ...draft, departmentId: v || null })}
                options={[
                  { value: '', label: '— не указано —' },
                  ...data.departments
                    .filter((d) => !d.archived)
                    .map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
              <FieldSelect
                label="Руководитель"
                value={draft.supervisorId ?? ''}
                onChange={(v) => setDraft({ ...draft, supervisorId: v || null })}
                options={[
                  { value: '', label: '— нет —' },
                  ...data.employees
                    .filter((e) => !e.archived && e.id !== draft.id)
                    .map((e) => ({ value: e.id, label: `${FULL_NAME(e)} (${e.staffNumber})` })),
                ]}
              />
              <FieldSelect
                label="Локация / офис"
                value={draft.locationId ?? ''}
                onChange={(v) => setDraft({ ...draft, locationId: v || null })}
                options={[
                  { value: '', label: '— не указана —' },
                  ...offices.map((o) => ({ value: o.id, label: o.name })),
                ]}
              />
              <FieldSelect
                label="Здание"
                value={draft.buildingId ?? ''}
                onChange={(v) => setDraft({ ...draft, buildingId: v || null })}
                options={[
                  { value: '', label: '— не указано —' },
                  ...buildings.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />
              <FieldSelect
                label="Этаж"
                value={draft.floorId ?? ''}
                onChange={(v) => setDraft({ ...draft, floorId: v || null })}
                options={[
                  { value: '', label: '— не указан —' },
                  ...floors.map((f) => ({ value: f.id, label: f.name })),
                ]}
              />
              <FieldSelect
                label="Кабинет"
                value={draft.roomId ?? ''}
                onChange={(v) => setDraft({ ...draft, roomId: v || null })}
                options={[
                  { value: '', label: '— не указан —' },
                  ...rooms.map((r) => ({ value: r.id, label: `${r.code ? `${r.code} — ` : ''}${r.name}` })),
                ]}
              />
              <FieldInput
                label="Номер рабочего места"
                value={draft.workplaceCode}
                onChange={(v) => setDraft({ ...draft, workplaceCode: v })}
              />
              <FieldInput label="Рабочий телефон" value={draft.workPhone} onChange={(v) => setDraft({ ...draft, workPhone: v })} />
              <FieldInput label="Мобильный телефон" value={draft.mobilePhone} onChange={(v) => setDraft({ ...draft, mobilePhone: v })} />
              <FieldInput label="Корпоративная почта" value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} />
              {data.customFieldDefs.map((def) => (
                <FieldInput
                  key={def.id}
                  label={def.label}
                  type={def.type === 'number' ? 'number' : def.type === 'date' ? 'date' : 'text'}
                  value={draft.customFields?.[def.id] ?? ''}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      customFields: { ...(draft.customFields ?? {}), [def.id]: v },
                    })
                  }
                />
              ))}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#94a3b8]">Дополнительная информация</label>
                <textarea
                  rows={3}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-2 text-sm text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252e3f] bg-[#171d27] px-6 py-3">
          {!isEditing ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    closeEmployeeCard();
                    goToEmployeeOnPlan(employee.id);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  На плане
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeEmployeeCard();
                    goToEmployeeInOrg(employee.id);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
                >
                  <Network className="h-3.5 w-3.5" />
                  В оргструктуре
                </button>
                {supervisor && (
                  <button
                    type="button"
                    onClick={() => {
                      goToEmployeeInOrg(supervisor.id);
                      closeEmployeeCard();
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#252e3f] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b82f6]/50 hover:text-white"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    К руководителю
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleArchive}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#3b2930] bg-[#22171b] px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:bg-[#2d1c22]"
                >
                  <Archive className="h-3.5 w-3.5" />
                  В архив
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft({ ...employee, customFields: { ...employee.customFields } });
                  setIsEditing(false);
                }}
                className="rounded-md border border-[#252e3f] bg-[#1a212e] px-4 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
              >
                <Save className="h-3.5 w-3.5" />
                Сохранить изменения
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono,
  action,
}: {
  label: string;
  value: string;
  mono?: boolean;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div>
      <div className="text-xs text-[#64748b]">{label}</div>
      <div className="mt-0.5 flex items-center justify-between gap-2">
        <span className={`text-sm text-[#e6eaf0] ${mono ? 'font-mono tabular-nums' : ''}`}>{value}</span>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="shrink-0 text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[#94a3b8]">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-sm text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
      />
    </div>
  );
}

function FieldSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[#94a3b8]">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-sm text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export { Building2 };
