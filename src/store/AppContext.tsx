import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SEED_DATA } from '../data/seedData';
import type {
  AppData,
  AppSettings,
  AuditLogEntry,
  CustomFieldDef,
  Department,
  EditorPreferences,
  Employee,
  HistoryEntry,
  ImportLogEntry,
  LocationNode,
  NavSection,
  PlanObject,
  PlanVariant,
  ToastMessage,
} from '../types/models';
import { FULL_NAME, uid } from '../types/models';
import {
  copyToClipboard,
  createBackupSnapshot,
  loadAppData,
  saveAppData,
} from '../utils/storage';

const MAX_HISTORY = 50;

interface UndoableSlice {
  locations: LocationNode[];
  departments: Department[];
  employees: Employee[];
  planObjects: PlanObject[];
  planVariants: PlanVariant[];
  customFieldDefs: CustomFieldDef[];
}

function extractSlice(d: AppData): UndoableSlice {
  return {
    locations: d.locations,
    departments: d.departments,
    employees: d.employees,
    planObjects: d.planObjects,
    planVariants: d.planVariants,
    customFieldDefs: d.customFieldDefs,
  };
}

interface AppContextValue {
  data: AppData;
  isHydrated: boolean;
  isSaving: boolean;
  lastSavedAt: string | null;
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  selectedFloorId: string;
  setSelectedFloorId: (id: string) => void;
  highlightEmployeeId: string | null;
  setHighlightEmployeeId: (id: string | null) => void;
  highlightOrgNodeId: string | null;
  setHighlightOrgNodeId: (id: string | null) => void;
  // Sticky employee detail modal (TZ 5.3: closes ONLY via X)
  openEmployeeModalId: string | null;
  openEmployeeCard: (empId: string) => void;
  closeEmployeeCard: () => void;
  // Global search
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  // Undo / Redo
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  historyCount: number;
  undo: () => void;
  redo: () => void;
  // Navigation helpers
  goToEmployeeOnPlan: (empId: string) => void;
  goToEmployeeInOrg: (empId: string) => void;
  goToFloorPlan: (floorId: string) => void;
  // Generic toast & clipboard
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  copyText: (text: string, label?: string) => Promise<void>;
  // Data mutators (with undo + audit log)
  commitChange: (
    label: string,
    updater: (prev: AppData) => AppData,
    audit?: Pick<AuditLogEntry, 'category' | 'details'>
  ) => void;
  updatePlanObjects: (label: string, nextObjects: PlanObject[]) => void;
  upsertEmployee: (emp: Employee) => void;
  deleteEmployeePermanent: (empId: string) => void;
  moveEmployeeToRoom: (empId: string, floorId: string, roomId: string | null, workplaceCode?: string) => void;
  upsertDepartment: (dept: Department) => void;
  deleteDepartmentPermanent: (deptId: string) => void;
  upsertLocation: (loc: LocationNode) => void;
  deleteLocationPermanent: (locId: string) => void;
  savePlanVariant: (floorId: string, name: string, description: string) => void;
  deletePlanVariant: (variantId: string) => void;
  applyImportResult: (nextEmployees: Employee[], logEntry: ImportLogEntry) => void;
  addCustomFieldDef: (def: CustomFieldDef) => void;
  removeCustomFieldDef: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateEditorPrefs: (patch: Partial<EditorPreferences>) => void;
  replaceEntireData: (next: AppData, reason: string) => void;
  resetToDemoData: () => void;
  // App Lock
  isLocked: boolean;
  unlockApp: () => void;
  lockApp: () => void;
  // Theme (Day / Night)
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(SEED_DATA);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedFloorId, setSelectedFloorId] = useState<string>('loc_fl_14');
  const [highlightEmployeeId, setHighlightEmployeeId] = useState<string | null>(null);
  const [highlightOrgNodeId, setHighlightOrgNodeId] = useState<string | null>(null);
  const [openEmployeeModalId, setOpenEmployeeModalId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isLocked, setIsLocked] = useState(false);
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('planpro_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('planpro_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((next: 'dark' | 'light') => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Undo / Redo stacks (up to 50 steps)
  const [past, setPast] = useState<HistoryEntry[]>([]);
  const [future, setFuture] = useState<HistoryEntry[]>([]);

  const saveTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const copyText = useCallback(
    async (text: string, label = 'Значение') => {
      if (!text.trim()) {
        notify(`${label}: поле пустое`, 'warning');
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok) notify(`Скопировано: ${label}`, 'success');
      else notify('Не удалось скопировать в буфер обмена', 'error');
    },
    [notify]
  );

  // Hydrate from IndexedDB on boot
  useEffect(() => {
    let active = true;
    loadAppData()
      .then((stored) => {
        if (!active) return;
        if (stored && Array.isArray(stored.employees) && Array.isArray(stored.locations)) {
          setData(stored);
          if (stored.settings?.passwordHash) {
            setIsLocked(true);
          }
          const firstFloor = stored.locations.find((l) => l.level === 'floor' && !l.archived);
          if (firstFloor) setSelectedFloorId(firstFloor.id);
        } else {
          void saveAppData(SEED_DATA);
        }
        setIsHydrated(true);
      })
      .catch(() => {
        if (active) setIsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced autosave to IndexedDB
  useEffect(() => {
    if (!isHydrated) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setIsSaving(true);
    saveTimerRef.current = window.setTimeout(() => {
      saveAppData(data)
        .then(() => {
          setLastSavedAt(new Date().toISOString());
        })
        .finally(() => setIsSaving(false));
    }, 320);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [data, isHydrated]);

  // Automatic periodic backup
  useEffect(() => {
    if (!isHydrated || !data.settings.editor.autoBackupEnabled) return;
    const ms = Math.max(5, data.settings.editor.autoBackupIntervalMin) * 60_000;
    const timer = window.setInterval(() => {
      void createBackupSnapshot(data, `Автокопия ${new Date().toLocaleString('ru-RU')}`).then(() => {
        setData((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastBackupAt: new Date().toISOString() },
        }));
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [isHydrated, data.settings.editor.autoBackupEnabled, data.settings.editor.autoBackupIntervalMin]);

  const commitChange = useCallback(
    (
      label: string,
      updater: (prev: AppData) => AppData,
      audit?: Pick<AuditLogEntry, 'category' | 'details'>
    ) => {
      setData((prev) => {
        const snapshot: HistoryEntry = {
          id: uid('hist'),
          label,
          timestamp: new Date().toISOString(),
          data: extractSlice(prev),
        };
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), snapshot]);
        setFuture([]);

        const updated = updater(prev);
        if (audit) {
          const log: AuditLogEntry = {
            id: uid('log'),
            timestamp: new Date().toISOString(),
            action: label,
            category: audit.category,
            details: audit.details,
          };
          return {
            ...updated,
            auditLogs: [log, ...updated.auditLogs].slice(0, 120),
          };
        }
        return updated;
      });
    },
    []
  );

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const entry = prevPast[prevPast.length - 1];
      setData((curr) => {
        const redoEntry: HistoryEntry = {
          id: uid('hist'),
          label: entry.label,
          timestamp: new Date().toISOString(),
          data: extractSlice(curr),
        };
        setFuture((f) => [redoEntry, ...f.slice(0, MAX_HISTORY - 1)]);
        return { ...curr, ...entry.data };
      });
      notify(`Отменено: ${entry.label}`, 'info');
      return prevPast.slice(0, -1);
    });
  }, [notify]);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const entry = prevFuture[0];
      setData((curr) => {
        const undoEntry: HistoryEntry = {
          id: uid('hist'),
          label: entry.label,
          timestamp: new Date().toISOString(),
          data: extractSlice(curr),
        };
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), undoEntry]);
        return { ...curr, ...entry.data };
      });
      notify(`Повторено: ${entry.label}`, 'info');
      return prevFuture.slice(1);
    });
  }, [notify]);

  const updatePlanObjects = useCallback(
    (label: string, nextObjects: PlanObject[]) => {
      commitChange(label, (prev) => {
        // Auto-sync employee room/floor/building/location when employee_card moved over a room!
        const nextEmployees = prev.employees.map((emp) => {
          const card = nextObjects.find((o) => !o.archived && o.kind === 'employee_card' && o.employeeId === emp.id);
          if (!card) return emp;
          const prevCard = prev.planObjects.find((o) => o.id === card.id);
          if (
            prevCard &&
            prevCard.roomId === card.roomId &&
            prevCard.floorId === card.floorId &&
            prevCard.workplaceCode === card.workplaceCode
          ) {
            return emp;
          }
          const floorNode = prev.locations.find((l) => l.id === card.floorId);
          const buildingNode = floorNode?.parentId ? prev.locations.find((l) => l.id === floorNode.parentId) : undefined;
          const officeNode = buildingNode?.parentId ? prev.locations.find((l) => l.id === buildingNode.parentId) : undefined;
          return {
            ...emp,
            floorId: card.floorId,
            roomId: card.roomId ?? emp.roomId,
            buildingId: buildingNode?.id ?? emp.buildingId,
            locationId: officeNode?.id ?? emp.locationId,
            workplaceCode: card.workplaceCode ?? emp.workplaceCode,
            updatedAt: new Date().toISOString(),
          };
        });

        return {
          ...prev,
          planObjects: nextObjects,
          employees: nextEmployees,
        };
      });
    },
    [commitChange]
  );

  const upsertEmployee = useCallback(
    (emp: Employee) => {
      const exists = data.employees.some((e) => e.id === emp.id);
      commitChange(
        exists ? `Изменён сотрудник: ${FULL_NAME(emp)}` : `Добавлен сотрудник: ${FULL_NAME(emp)}`,
        (prev) => {
          const idx = prev.employees.findIndex((e) => e.id === emp.id);
          const nextEmps = [...prev.employees];
          if (idx >= 0) nextEmps[idx] = { ...emp, updatedAt: new Date().toISOString() };
          else nextEmps.push(emp);

          // Sync compact card label/gender on floor plan
          const nextObjects = prev.planObjects.map((o) =>
            o.kind === 'employee_card' && o.employeeId === emp.id
              ? {
                  ...o,
                  label: `${emp.lastName} ${emp.firstName ? emp.firstName[0] + '.' : ''}${emp.middleName ? emp.middleName[0] + '.' : ''}`.trim(),
                  genderHint: emp.gender,
                  workplaceCode: emp.workplaceCode || o.workplaceCode,
                  roomId: emp.roomId ?? o.roomId,
                }
              : o
          );

          return { ...prev, employees: nextEmps, planObjects: nextObjects };
        },
        { category: 'employee', details: `${emp.staffNumber} · ${emp.position}` }
      );
    },
    [commitChange, data.employees]
  );

  const deleteEmployeePermanent = useCallback(
    (empId: string) => {
      commitChange(
        'Удаление сотрудника',
        (prev) => ({
          ...prev,
          employees: prev.employees.filter((e) => e.id !== empId),
          planObjects: prev.planObjects.filter((o) => o.employeeId !== empId),
          departments: prev.departments.map((d) => ({
            ...d,
            headEmployeeId: d.headEmployeeId === empId ? null : d.headEmployeeId,
            actingHeadEmployeeId: d.actingHeadEmployeeId === empId ? null : d.actingHeadEmployeeId,
          })),
        }),
        { category: 'employee', details: `Полное удаление записи ${empId}` }
      );
    },
    [commitChange]
  );

  const moveEmployeeToRoom = useCallback(
    (empId: string, floorId: string, roomId: string | null, workplaceCode?: string) => {
      commitChange(
        'Перемещение сотрудника в другое помещение',
        (prev) => {
          const floorNode = prev.locations.find((l) => l.id === floorId);
          const bldNode = floorNode?.parentId ? prev.locations.find((l) => l.id === floorNode.parentId) : undefined;
          const offNode = bldNode?.parentId ? prev.locations.find((l) => l.id === bldNode.parentId) : undefined;

          return {
            ...prev,
            employees: prev.employees.map((e) =>
              e.id === empId
                ? {
                    ...e,
                    floorId,
                    roomId,
                    buildingId: bldNode?.id ?? e.buildingId,
                    locationId: offNode?.id ?? e.locationId,
                    workplaceCode: workplaceCode !== undefined ? workplaceCode : e.workplaceCode,
                    updatedAt: new Date().toISOString(),
                  }
                : e
            ),
            planObjects: prev.planObjects.map((o) =>
              o.kind === 'employee_card' && o.employeeId === empId
                ? { ...o, floorId, roomId, workplaceCode: workplaceCode ?? o.workplaceCode }
                : o
            ),
          };
        },
        { category: 'employee', details: `Обновлено рабочее место / кабинет` }
      );
    },
    [commitChange]
  );

  const upsertDepartment = useCallback(
    (dept: Department) => {
      const exists = data.departments.some((d) => d.id === dept.id);
      commitChange(
        exists ? `Изменено подразделение: ${dept.name}` : `Создано подразделение: ${dept.name}`,
        (prev) => {
          const idx = prev.departments.findIndex((d) => d.id === dept.id);
          const next = [...prev.departments];
          if (idx >= 0) next[idx] = dept;
          else next.push(dept);
          return { ...prev, departments: next };
        },
        { category: 'department', details: dept.name }
      );
    },
    [commitChange, data.departments]
  );

  const deleteDepartmentPermanent = useCallback(
    (deptId: string) => {
      commitChange(
        'Удаление подразделения',
        (prev) => ({
          ...prev,
          departments: prev.departments.filter((d) => d.id !== deptId),
          employees: prev.employees.map((e) =>
            e.departmentId === deptId ? { ...e, departmentId: null } : e
          ),
        }),
        { category: 'department', details: `Удалено подразделение ${deptId}` }
      );
    },
    [commitChange]
  );

  const upsertLocation = useCallback(
    (loc: LocationNode) => {
      const exists = data.locations.some((l) => l.id === loc.id);
      commitChange(
        exists ? `Обновлена локация: ${loc.name}` : `Создана локация: ${loc.name}`,
        (prev) => {
          const idx = prev.locations.findIndex((l) => l.id === loc.id);
          const next = [...prev.locations];
          if (idx >= 0) next[idx] = loc;
          else next.push(loc);
          return { ...prev, locations: next };
        },
        { category: 'location', details: loc.name }
      );
    },
    [commitChange, data.locations]
  );

  const deleteLocationPermanent = useCallback(
    (locId: string) => {
      commitChange(
        'Удаление локации',
        (prev) => {
          // collect descendants
          const toDelete = new Set<string>([locId]);
          let changed = true;
          while (changed) {
            changed = false;
            for (const l of prev.locations) {
              if (l.parentId && toDelete.has(l.parentId) && !toDelete.has(l.id)) {
                toDelete.add(l.id);
                changed = true;
              }
            }
          }
          return {
            ...prev,
            locations: prev.locations.filter((l) => !toDelete.has(l.id)),
            planObjects: prev.planObjects.filter((o) => !toDelete.has(o.floorId)),
            employees: prev.employees.map((e) => ({
              ...e,
              locationId: e.locationId && toDelete.has(e.locationId) ? null : e.locationId,
              buildingId: e.buildingId && toDelete.has(e.buildingId) ? null : e.buildingId,
              floorId: e.floorId && toDelete.has(e.floorId) ? null : e.floorId,
              roomId: e.roomId && toDelete.has(e.roomId) ? null : e.roomId,
            })),
          };
        },
        { category: 'location', details: `Полное удаление локации ${locId}` }
      );
    },
    [commitChange]
  );

  const savePlanVariant = useCallback(
    (floorId: string, name: string, description: string) => {
      commitChange(
        `Сохранён вариант плана: ${name}`,
        (prev) => {
          const objs = prev.planObjects
            .filter((o) => o.floorId === floorId && !o.archived)
            .map((o) => ({ ...o }));
          const variant: PlanVariant = {
            id: uid('var'),
            floorId,
            name,
            description,
            createdAt: new Date().toISOString(),
            objects: objs,
          };
          return { ...prev, planVariants: [variant, ...prev.planVariants] };
        },
        { category: 'plan', details: name }
      );
      notify(`Вариант «${name}» сохранён`, 'success');
    },
    [commitChange, notify]
  );

  const deletePlanVariant = useCallback(
    (variantId: string) => {
      commitChange('Удаление варианта плана', (prev) => ({
        ...prev,
        planVariants: prev.planVariants.filter((v) => v.id !== variantId),
      }));
    },
    [commitChange]
  );

  const applyImportResult = useCallback(
    (nextEmployees: Employee[], logEntry: ImportLogEntry) => {
      commitChange(
        `Импорт Excel: ${logEntry.fileName}`,
        (prev) => ({
          ...prev,
          employees: nextEmployees,
          importLogs: [logEntry, ...prev.importLogs].slice(0, 50),
        }),
        {
          category: 'import',
          details: `Добавлено: ${logEntry.added}, обновлено: ${logEntry.updated}, ошибок: ${logEntry.errors}`,
        }
      );
      notify(
        `Импорт завершён: добавлено ${logEntry.added}, обновлено ${logEntry.updated}`,
        'success'
      );
    },
    [commitChange, notify]
  );

  const addCustomFieldDef = useCallback(
    (def: CustomFieldDef) => {
      commitChange('Добавлено пользовательское поле', (prev) => ({
        ...prev,
        customFieldDefs: [...prev.customFieldDefs, def],
      }));
    },
    [commitChange]
  );

  const removeCustomFieldDef = useCallback(
    (id: string) => {
      commitChange('Удалено пользовательское поле', (prev) => ({
        ...prev,
        customFieldDefs: prev.customFieldDefs.filter((f) => f.id !== id),
      }));
    },
    [commitChange]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const updateEditorPrefs = useCallback((patch: Partial<EditorPreferences>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        editor: { ...prev.settings.editor, ...patch },
      },
    }));
  }, []);

  const replaceEntireData = useCallback(
    (next: AppData, reason: string) => {
      setPast([]);
      setFuture([]);
      const log: AuditLogEntry = {
        id: uid('log'),
        timestamp: new Date().toISOString(),
        action: reason,
        category: 'backup',
        details: `Загружено сотрудников: ${next.employees.length}, объектов плана: ${next.planObjects.length}`,
      };
      setData({ ...next, auditLogs: [log, ...(next.auditLogs ?? [])].slice(0, 120) });
      const firstFloor = next.locations.find((l) => l.level === 'floor' && !l.archived);
      if (firstFloor) setSelectedFloorId(firstFloor.id);
      notify(reason, 'success');
    },
    [notify]
  );

  const resetToDemoData = useCallback(() => {
    replaceEntireData(SEED_DATA, 'Сброс к демонстрационной базе');
  }, [replaceEntireData]);

  const goToEmployeeOnPlan = useCallback(
    (empId: string) => {
      const emp = data.employees.find((e) => e.id === empId);
      if (!emp) return;
      const card = data.planObjects.find((o) => !o.archived && o.kind === 'employee_card' && o.employeeId === empId);
      if (card) {
        setSelectedFloorId(card.floorId);
        setHighlightEmployeeId(empId);
        setActiveSection('editor');
      } else if (emp.floorId) {
        setSelectedFloorId(emp.floorId);
        setHighlightEmployeeId(empId);
        setActiveSection('editor');
        notify('Сотрудник привязан к этажу, но карточка ещё не размещена на плане', 'warning');
      } else {
        notify('Для сотрудника ещё не назначен этаж или рабочее место', 'warning');
      }
    },
    [data.employees, data.planObjects, notify]
  );

  const goToEmployeeInOrg = useCallback((empId: string) => {
    setHighlightOrgNodeId(empId);
    setActiveSection('orgchart');
  }, []);

  const goToFloorPlan = useCallback((floorId: string) => {
    setSelectedFloorId(floorId);
    setActiveSection('editor');
  }, []);

  // Global keyboard shortcuts: Ctrl+Z, Ctrl+Y, Ctrl+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, undo, redo]);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      isHydrated,
      isSaving,
      lastSavedAt,
      activeSection,
      setActiveSection,
      selectedFloorId,
      setSelectedFloorId,
      highlightEmployeeId,
      setHighlightEmployeeId,
      highlightOrgNodeId,
      setHighlightOrgNodeId,
      openEmployeeModalId,
      openEmployeeCard: (id: string) => setOpenEmployeeModalId(id),
      closeEmployeeCard: () => setOpenEmployeeModalId(null),
      searchOpen,
      setSearchOpen,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      undoLabel: past.length > 0 ? past[past.length - 1].label : null,
      redoLabel: future.length > 0 ? future[0].label : null,
      historyCount: past.length,
      undo,
      redo,
      goToEmployeeOnPlan,
      goToEmployeeInOrg,
      goToFloorPlan,
      toasts,
      notify,
      dismissToast,
      copyText,
      commitChange,
      updatePlanObjects,
      upsertEmployee,
      deleteEmployeePermanent,
      moveEmployeeToRoom,
      upsertDepartment,
      deleteDepartmentPermanent,
      upsertLocation,
      deleteLocationPermanent,
      savePlanVariant,
      deletePlanVariant,
      applyImportResult,
      addCustomFieldDef,
      removeCustomFieldDef,
      updateSettings,
      updateEditorPrefs,
      replaceEntireData,
      resetToDemoData,
      isLocked,
      unlockApp: () => setIsLocked(false),
      lockApp: () => {
        if (data.settings.passwordHash) setIsLocked(true);
      },
      theme,
      setTheme,
      toggleTheme,
    }),
    [
      data,
      isHydrated,
      isSaving,
      lastSavedAt,
      activeSection,
      selectedFloorId,
      highlightEmployeeId,
      highlightOrgNodeId,
      openEmployeeModalId,
      searchOpen,
      past,
      future,
      undo,
      redo,
      goToEmployeeOnPlan,
      goToEmployeeInOrg,
      goToFloorPlan,
      toasts,
      notify,
      dismissToast,
      copyText,
      commitChange,
      updatePlanObjects,
      upsertEmployee,
      deleteEmployeePermanent,
      moveEmployeeToRoom,
      upsertDepartment,
      deleteDepartmentPermanent,
      upsertLocation,
      deleteLocationPermanent,
      savePlanVariant,
      deletePlanVariant,
      applyImportResult,
      addCustomFieldDef,
      removeCustomFieldDef,
      updateSettings,
      updateEditorPrefs,
      replaceEntireData,
      resetToDemoData,
      isLocked,
      theme,
      setTheme,
      toggleTheme,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
