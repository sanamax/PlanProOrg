import type { BackupSnapshotMeta } from '../types/models';

export interface TauriStorageInfo {
  rootDir: string;
  defaultRootDir: string;
  isCustomPath: boolean;
  dbPath: string;
  backupsDir: string;
  exportsDir: string;
  dbSizeBytes: number;
  backupCount: number;
  engine: string;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!window.__TAURI_INTERNALS__?.invoke) {
    throw new Error('Tauri IPC unavailable outside desktop runtime');
  }
  return window.__TAURI_INTERNALS__.invoke<T>(cmd, args);
}

export async function getNativeStorageInfo(): Promise<TauriStorageInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    return await tauriInvoke<TauriStorageInfo>('get_storage_info');
  } catch {
    return null;
  }
}

export async function openNativeStorageFolder(): Promise<void> {
  if (!isTauriDesktop()) return;
  await tauriInvoke('open_storage_folder');
}

export async function nativeLoadDbState(): Promise<string | null> {
  return tauriInvoke<string | null>('load_db_state');
}

export async function nativeSaveDbState(payload: string): Promise<void> {
  await tauriInvoke('save_db_state', { payload });
}

export async function nativeCreateBackup(args: {
  id: string;
  name: string;
  payload: string;
  employeeCount: number;
  locationCount: number;
  objectCount: number;
}): Promise<BackupSnapshotMeta> {
  return tauriInvoke<BackupSnapshotMeta>('create_backup', args);
}

export async function nativeListBackups(): Promise<BackupSnapshotMeta[]> {
  return tauriInvoke<BackupSnapshotMeta[]>('list_backups');
}

export async function nativeLoadBackup(id: string): Promise<string | null> {
  return tauriInvoke<string | null>('load_backup', { id });
}

export async function nativeDeleteBackup(id: string): Promise<void> {
  await tauriInvoke('delete_backup', { id });
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export async function nativeSaveExportFile(filename: string, bytes: Uint8Array): Promise<string> {
  return tauriInvoke<string>('save_export_file', {
    filename,
    base64Data: uint8ToBase64(bytes),
  });
}

export async function nativePickStorageFolder(): Promise<string | null> {
  return tauriInvoke<string | null>('pick_storage_folder');
}

export async function nativeSetStorageRoot(
  newRootDir: string,
  copyExisting: boolean
): Promise<TauriStorageInfo> {
  return tauriInvoke<TauriStorageInfo>('set_storage_root', { newRootDir, copyExisting });
}

export async function nativeResetStorageRoot(copyExisting: boolean): Promise<TauriStorageInfo> {
  return tauriInvoke<TauriStorageInfo>('reset_storage_root', { copyExisting });
}
