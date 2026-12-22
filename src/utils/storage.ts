import type { AppData, BackupSnapshotMeta } from '../types/models';
import {
  isTauriDesktop,
  nativeCreateBackup,
  nativeDeleteBackup,
  nativeListBackups,
  nativeLoadBackup,
  nativeLoadDbState,
  nativeSaveDbState,
} from './tauriBridge';

const DB_NAME = 'PlanProLocalDB';
const DB_VERSION = 1;
const STORE_MAIN = 'state';
const STORE_BACKUPS = 'backups';
const MAIN_KEY = 'planpro_db_v1';
const FALLBACK_LS_KEY = 'planpro_fallback_v1';

interface StoredBackupRecord {
  meta: BackupSnapshotMeta;
  payload: AppData;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MAIN)) {
        db.createObjectStore(STORE_MAIN);
      }
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        db.createObjectStore(STORE_BACKUPS, { keyPath: 'meta.id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAppData(): Promise<AppData | null> {
  if (isTauriDesktop()) {
    try {
      const raw = await nativeLoadDbState();
      return raw ? (JSON.parse(raw) as AppData) : null;
    } catch {
      return null;
    }
  }
  try {
    const db = await openDB();
    return await new Promise<AppData | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MAIN, 'readonly');
      const store = tx.objectStore(STORE_MAIN);
      const req = store.get(MAIN_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as AppData) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      return raw ? (JSON.parse(raw) as AppData) : null;
    } catch {
      return null;
    }
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  const serialized = JSON.stringify(data);
  if (isTauriDesktop()) {
    try {
      await nativeSaveDbState(serialized);
      return;
    } catch {
      // fall through to IndexedDB only if IPC fails unexpectedly
    }
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MAIN, 'readwrite');
      const store = tx.objectStore(STORE_MAIN);
      store.put(JSON.parse(serialized) as AppData, MAIN_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Fallback to localStorage if IndexedDB blocked
    try {
      localStorage.setItem(FALLBACK_LS_KEY, serialized);
    } catch {
      // Storage quota full
    }
  }
}

export async function createBackupSnapshot(
  data: AppData,
  name?: string
): Promise<BackupSnapshotMeta> {
  const now = new Date().toISOString();
  const serialized = JSON.stringify(data);
  const id = `bak_${Date.now()}`;
  const backupName = name || `Резервная копия ${new Date().toLocaleString('ru-RU')}`;
  const employeeCount = data.employees.filter((e) => !e.archived).length;
  const locationCount = data.locations.filter((l) => !l.archived).length;
  const objectCount = data.planObjects.filter((o) => !o.archived).length;

  if (isTauriDesktop()) {
    try {
      return await nativeCreateBackup({
        id,
        name: backupName,
        payload: serialized,
        employeeCount,
        locationCount,
        objectCount,
      });
    } catch {
      // degrade gracefully
    }
  }

  const meta: BackupSnapshotMeta = {
    id,
    name: backupName,
    createdAt: now,
    sizeBytes: new Blob([serialized]).size,
    employeeCount,
    locationCount,
    objectCount,
  };

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readwrite');
      const store = tx.objectStore(STORE_BACKUPS);
      store.put({ meta, payload: JSON.parse(serialized) as AppData } satisfies StoredBackupRecord);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // silently degrade
  }
  return meta;
}

export async function listBackupSnapshots(): Promise<BackupSnapshotMeta[]> {
  if (isTauriDesktop()) {
    try {
      return await nativeListBackups();
    } catch {
      return [];
    }
  }
  try {
    const db = await openDB();
    return await new Promise<BackupSnapshotMeta[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const store = tx.objectStore(STORE_BACKUPS);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        const rows = (req.result as StoredBackupRecord[]) ?? [];
        resolve(rows.map((r) => r.meta).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function loadBackupSnapshot(id: string): Promise<AppData | null> {
  if (isTauriDesktop()) {
    try {
      const raw = await nativeLoadBackup(id);
      return raw ? (JSON.parse(raw) as AppData) : null;
    } catch {
      return null;
    }
  }
  try {
    const db = await openDB();
    return await new Promise<AppData | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const store = tx.objectStore(STORE_BACKUPS);
      const req = store.get(id);
      req.onsuccess = () => {
        db.close();
        const rec = req.result as StoredBackupRecord | undefined;
        resolve(rec?.payload ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteBackupSnapshot(id: string): Promise<void> {
  if (isTauriDesktop()) {
    try {
      await nativeDeleteBackup(id);
      return;
    } catch {
      return;
    }
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readwrite');
      tx.objectStore(STORE_BACKUPS).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore
  }
}

export function downloadBackupFile(data: AppData): void {
  const payload = JSON.stringify(
    {
      format: 'planpro-backup',
      exportedAt: new Date().toISOString(),
      virtualPath: 'Документы\\Plan\\Database\\planpro.db',
      data,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `planpro_backup_${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseBackupFile(file: File): Promise<AppData> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const candidate = parsed?.format === 'planpro-backup' ? parsed.data : parsed;
  if (!candidate || !Array.isArray(candidate.employees) || !Array.isArray(candidate.locations)) {
    throw new Error('Некорректная структура файла резервной копии.');
  }
  return candidate as AppData;
}

export interface IntegrityReport {
  ok: boolean;
  checkedAt: string;
  issues: string[];
  stats: {
    locations: number;
    departments: number;
    employees: number;
    planObjects: number;
  };
}

export function runIntegrityCheck(data: AppData): IntegrityReport {
  const issues: string[] = [];
  const locIds = new Set(data.locations.map((l) => l.id));
  const deptIds = new Set(data.departments.map((d) => d.id));
  const empIds = new Set(data.employees.map((e) => e.id));

  // Duplicate staff numbers among active employees
  const staffMap = new Map<string, number>();
  for (const e of data.employees) {
    if (e.archived) continue;
    const key = e.staffNumber.trim();
    if (!key) {
      issues.push(`Сотрудник «${e.lastName} ${e.firstName}» не имеет штатного номера.`);
    } else {
      staffMap.set(key, (staffMap.get(key) ?? 0) + 1);
    }
    if (e.departmentId && !deptIds.has(e.departmentId)) {
      issues.push(`Сотрудник ${e.staffNumber}: ссылка на отсутствующее подразделение.`);
    }
    if (e.supervisorId && !empIds.has(e.supervisorId)) {
      issues.push(`Сотрудник ${e.staffNumber}: ссылка на отсутствующего руководителя.`);
    }
    if (e.roomId && !locIds.has(e.roomId)) {
      issues.push(`Сотрудник ${e.staffNumber}: ссылка на отсутствующий кабинет.`);
    }
  }
  staffMap.forEach((count, key) => {
    if (count > 1) issues.push(`Дубликат штатного номера «${key}» (${count} записей).`);
  });

  // Check duplicate workplace bindings on active floor plan
  const seatMap = new Map<string, string[]>();
  for (const e of data.employees) {
    if (e.archived || !e.roomId || !e.workplaceCode.trim()) continue;
    const seatKey = `${e.roomId}::${e.workplaceCode.trim()}`;
    const arr = seatMap.get(seatKey) ?? [];
    arr.push(`${e.lastName} ${e.firstName}`);
    seatMap.set(seatKey, arr);
  }
  seatMap.forEach((names, key) => {
    if (names.length > 1) {
      const code = key.split('::')[1];
      issues.push(`Рабочее место ${code}: назначено нескольким сотрудникам (${names.join(', ')}).`);
    }
  });

  return {
    ok: issues.length === 0,
    checkedAt: new Date().toISOString(),
    issues,
    stats: {
      locations: data.locations.length,
      departments: data.departments.length,
      employees: data.employees.length,
      planObjects: data.planObjects.length,
    },
  };
}

export async function hashPassword(password: string): Promise<string> {
  const buf = new TextEncoder().encode(`planpro_salt_v1:${password}`);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}
