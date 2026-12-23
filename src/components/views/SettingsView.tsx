import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getNativeStorageInfo,
  isTauriDesktop,
  nativePickStorageFolder,
  nativeResetStorageRoot,
  nativeSetStorageRoot,
  openNativeStorageFolder,
  type TauriStorageInfo,
} from '../../utils/tauriBridge';
import { useApp } from '../../store/AppContext';
import type { BackupSnapshotMeta } from '../../types/models';
import { uid } from '../../types/models';
import {
  createBackupSnapshot,
  deleteBackupSnapshot,
  downloadBackupFile,
  formatBytes,
  hashPassword,
  listBackupSnapshots,
  loadAppData,
  loadBackupSnapshot,
  parseBackupFile,
  runIntegrityCheck,
  type IntegrityReport,
} from '../../utils/storage';

export function SettingsView() {
  const {
    data,
    lastSavedAt,
    updateSettings,
    updateEditorPrefs,
    addCustomFieldDef,
    removeCustomFieldDef,
    replaceEntireData,
    resetToDemoData,
    lockApp,
    notify,
    theme,
    setTheme,
  } = useApp();

  const [backups, setBackups] = useState<BackupSnapshotMeta[]>([]);
  const [nativeInfo, setNativeInfo] = useState<TauriStorageInfo | null>(null);
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'number' | 'date'>('text');
  const [passwordInput, setPasswordInput] = useState('');
  const [customPathInput, setCustomPathInput] = useState('');
  const [copyOnMove, setCopyOnMove] = useState(true);
  const [isChangingPath, setIsChangingPath] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const refreshBackups = () => {
    void listBackupSnapshots().then(setBackups);
    void getNativeStorageInfo().then((info) => {
      setNativeInfo(info);
      if (info) {
        setCustomPathInput((prev) => (prev ? prev : info.rootDir));
      }
    });
  };

  useEffect(() => {
    refreshBackups();
  }, []);

  const handleBrowseFolder = async () => {
    try {
      const picked = await nativePickStorageFolder();
      if (picked) {
        setCustomPathInput(picked);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось открыть диалог выбора папки', 'error');
    }
  };

  const handleApplyStoragePath = async () => {
    const trimmed = customPathInput.trim();
    if (!trimmed) {
      notify('Укажите путь к папке хранения базы данных', 'warning');
      return;
    }
    setIsChangingPath(true);
    try {
      const info = await nativeSetStorageRoot(trimmed, copyOnMove);
      setNativeInfo(info);
      setCustomPathInput(info.rootDir);
      updateSettings({ storageVirtualPath: info.dbPath });
      const snaps = await listBackupSnapshots();
      setBackups(snaps);
      if (!copyOnMove) {
        const loaded = await loadAppData();
        if (loaded) {
          replaceEntireData(loaded, 'Подключение базы данных по новому пути');
        }
      }
      notify(
        copyOnMove
          ? `База данных перенесена: ${info.dbPath}`
          : `Подключена папка хранения: ${info.dbPath}`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось изменить путь хранения БД', 'error');
    } finally {
      setIsChangingPath(false);
    }
  };

  const handleResetStoragePath = async () => {
    setIsChangingPath(true);
    try {
      const info = await nativeResetStorageRoot(copyOnMove);
      setNativeInfo(info);
      setCustomPathInput(info.rootDir);
      updateSettings({ storageVirtualPath: info.dbPath });
      const snaps = await listBackupSnapshots();
      setBackups(snaps);
      if (!copyOnMove) {
        const loaded = await loadAppData();
        if (loaded) {
          replaceEntireData(loaded, 'Возврат к стандартной базе данных');
        }
      }
      notify(`Путь сброшен по умолчанию: ${info.dbPath}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось сбросить путь хранения БД', 'error');
    } finally {
      setIsChangingPath(false);
    }
  };

  const handleManualBackup = async () => {
    await createBackupSnapshot(data);
    updateSettings({ lastBackupAt: new Date().toISOString() });
    refreshBackups();
    notify('Создана локальная резервная копия', 'success');
  };

  const handleRestoreSnapshot = async (id: string) => {
    const payload = await loadBackupSnapshot(id);
    if (!payload) {
      notify('Не удалось загрузить резервную копию', 'error');
      return;
    }
    replaceEntireData(payload, 'Восстановление из резервной копии');
  };

  const handleImportJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseBackupFile(file);
      replaceEntireData(parsed, `Восстановлено из файла ${file.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ошибка чтения резервной копии', 'error');
    }
    e.target.value = '';
  };

  const handleSetPassword = async () => {
    if (!passwordInput.trim()) {
      updateSettings({ passwordHash: null });
      notify('Защита паролем отключена', 'info');
      return;
    }
    const h = await hashPassword(passwordInput.trim());
    updateSettings({ passwordHash: h });
    setPasswordInput('');
    notify('Пароль входа установлен', 'success');
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Настройки приложения</h1>
          <p className="mt-1 text-xs text-[#94a3b8]">
            Управление локальной базой данных, резервными копиями, пользовательскими полями и параметрами редактора.
          </p>
        </div>

        {/* Appearance / Day & Night mode */}
        <section className="rounded-xl border border-[#252e3f] bg-[#141922] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#e6eaf0]">Тема оформления</h2>
              <p className="mt-1 text-xs text-[#94a3b8]">
                Переключение между ночным и дневным режимом интерфейса и чертежа. Выбор сохраняется на этом устройстве.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[#252e3f] bg-[#0e1116] p-1">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'bg-[#3b82f6] text-white'
                    : 'text-[#94a3b8] hover:text-[#e6eaf0]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Дневной
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'bg-[#3b82f6] text-white'
                    : 'text-[#94a3b8] hover:text-[#e6eaf0]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Ночной
              </button>
            </div>
          </div>
        </section>

        {/* Local Storage & Backups */}
        <section className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 h-5 w-5 text-[#60a5fa]" />
              <div>
                <h2 className="text-sm font-semibold text-[#e6eaf0]">
                  Локальное хранилище базы данных
                  <span className="ml-2 font-normal text-xs text-[#60a5fa]">
                    {nativeInfo ? nativeInfo.engine : 'Web-версия · IndexedDB'}
                  </span>
                  {nativeInfo?.isCustomPath && (
                    <span className="ml-2 text-xs font-normal text-emerald-300">
                      · Пользовательский путь
                    </span>
                  )}
                </h2>
                <p className="mt-1 break-all font-mono text-xs text-[#94a3b8]">
                  {nativeInfo ? nativeInfo.dbPath : data.settings.storageVirtualPath}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748b]">
                  Последнее автосохранение:{' '}
                  {lastSavedAt ? new Date(lastSavedAt).toLocaleString('ru-RU') : '—'}
                  {' · '}
                  Последняя резервная копия:{' '}
                  {data.settings.lastBackupAt
                    ? new Date(data.settings.lastBackupAt).toLocaleString('ru-RU')
                    : 'ещё не создавалась'}
                  {nativeInfo ? ` · Размер БД: ${formatBytes(nativeInfo.dbSizeBytes)}` : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {isTauriDesktop() && (
                <button
                  type="button"
                  onClick={() => void openNativeStorageFolder()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Открыть папку
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleManualBackup()}
                className="rounded-md bg-[#3b82f6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
              >
                Создать копию
              </button>
              <button
                type="button"
                onClick={() => setIntegrity(runIntegrityCheck(data))}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Проверить целостность
              </button>
            </div>
          </div>

          {/* Custom Database Storage Path */}
          <div className="space-y-2.5 rounded-lg border border-[#252e3f] bg-[#0e1116] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="custom-db-path" className="text-xs font-medium text-[#e6eaf0]">
                Собственный путь хранения базы данных
              </label>
              {nativeInfo?.defaultRootDir && (
                <span className="font-mono text-[10.5px] text-[#64748b]">
                  По умолчанию: {nativeInfo.defaultRootDir}
                </span>
              )}
            </div>

            {isTauriDesktop() ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="custom-db-path"
                    type="text"
                    value={customPathInput}
                    onChange={(e) => setCustomPathInput(e.target.value)}
                    placeholder="Например: D:\CorpData\Plan"
                    className="min-w-[240px] flex-1 rounded-md border border-[#252e3f] bg-[#141922] px-3 py-1.5 font-mono text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                  />
                  <button
                    type="button"
                    disabled={isChangingPath}
                    onClick={() => void handleBrowseFolder()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white disabled:opacity-50"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Обзор…
                  </button>
                  <button
                    type="button"
                    disabled={isChangingPath || !customPathInput.trim()}
                    onClick={() => void handleApplyStoragePath()}
                    className="rounded-md bg-[#3b82f6] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb] disabled:opacity-50"
                  >
                    {isChangingPath ? 'Применение…' : 'Применить путь'}
                  </button>
                  {nativeInfo?.isCustomPath && (
                    <button
                      type="button"
                      disabled={isChangingPath}
                      onClick={() => void handleResetStoragePath()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      По умолчанию
                    </button>
                  )}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#94a3b8]">
                  <input
                    type="checkbox"
                    checked={copyOnMove}
                    onChange={(e) => setCopyOnMove(e.target.checked)}
                    className="accent-[#3b82f6]"
                  />
                  Перенести текущую базу (planpro.db) и резервные копии в новую папку (если снять — подключит существующую БД по указанному пути)
                </label>
              </>
            ) : (
              <p className="text-[11px] leading-relaxed text-[#94a3b8]">
                Выбор произвольной папки на диске (например, <span className="font-mono">D:\PlanData\Plan</span> или сетевого ресурса) и перенос файла <span className="font-mono">planpro.db</span> доступны в установленном Windows-приложении (.exe / .msi). В веб-версии данные хранятся изолированно в IndexedDB браузера.
              </p>
            )}
          </div>

          <pre className="overflow-x-auto rounded-lg border border-[#252e3f] bg-[#0e1116] p-3 font-mono text-[11px] leading-relaxed text-[#94a3b8]">
{`${nativeInfo ? nativeInfo.rootDir : 'Документы/Plan'}
├── Database/planpro.db   (${nativeInfo ? 'SQLite WAL' : 'автосохранение в IndexedDB'})
├── Backups/              (внутренние точки восстановления + экспорт JSON)
├── Imports/              (журнал импорта Excel)
├── Exports/              (выгрузки PNG, JPG, SVG, PDF, XLSX, CSV)
├── Attachments/
├── Plans/
└── Settings/`}
          </pre>

          {integrity && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                integrity.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {integrity.ok
                  ? 'Проверка завершена: нарушений целостности не выявлено.'
                  : `Обнаружено замечаний: ${integrity.issues.length}`}
              </div>
              {integrity.issues.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {integrity.issues.map((it, i) => (
                    <li key={i}>{it}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252e3f] pt-3 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#cbd5e1]">
              <input
                type="checkbox"
                checked={data.settings.editor.autoBackupEnabled}
                onChange={(e) => updateEditorPrefs({ autoBackupEnabled: e.target.checked })}
                className="accent-[#3b82f6]"
              />
              Автоматическое резервное копирование каждые
              <input
                type="number"
                min={5}
                max={240}
                value={data.settings.editor.autoBackupIntervalMin}
                onChange={(e) => updateEditorPrefs({ autoBackupIntervalMin: Math.max(5, Number(e.target.value)) })}
                className="w-14 rounded border border-[#252e3f] bg-[#0e1116] px-2 py-0.5 text-center font-mono text-[#e6eaf0]"
              />
              мин.
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadBackupFile(data)
                    .then((res) =>
                      notify(
                        res.method === 'native' && res.path
                          ? `Файл сохранён: ${res.path}`
                          : `Резервная копия скачана (${res.filename})`,
                        'success'
                      )
                    )
                    .catch((err) => notify(err instanceof Error ? err.message : 'Ошибка выгрузки копии', 'error'))
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Выгрузить базу JSON
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs text-[#cbd5e1] hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                Загрузить базу JSON
              </button>
              <input ref={restoreInputRef} type="file" accept=".json" className="hidden" onChange={(e) => void handleImportJsonBackup(e)} />
              <button
                type="button"
                onClick={resetToDemoData}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3b2930] bg-[#22171b] px-3 py-1.5 text-xs text-rose-300 hover:bg-[#2d1c22]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сброс к демо
              </button>
            </div>
          </div>

          {backups.length > 0 && (
            <div className="divide-y divide-[#252e3f] rounded-lg border border-[#252e3f]">
              {backups.map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div>
                    <div className="font-medium text-[#e6eaf0]">{b.name}</div>
                    <div className="font-mono text-[10.5px] text-[#64748b]">
                      {new Date(b.createdAt).toLocaleString('ru-RU')} · {formatBytes(b.sizeBytes)} · сотр.: {b.employeeCount}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRestoreSnapshot(b.id)}
                      className="rounded border border-[#334057] bg-[#1a212e] px-2.5 py-1 text-xs text-[#cbd5e1] hover:text-white"
                    >
                      Восстановить
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteBackupSnapshot(b.id).then(refreshBackups);
                      }}
                      className="rounded p-1 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Organization Name & Editor Defaults */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-[#e6eaf0]">Общие параметры</h2>
            <div>
              <label className="mb-1 block text-[#94a3b8]">Наименование организации</label>
              <input
                value={data.settings.organizationName}
                onChange={(e) => updateSettings({ organizationName: e.target.value })}
                className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#94a3b8]">Шаг сетки редактора, px</label>
              <input
                type="number"
                min={5}
                max={80}
                value={data.settings.editor.gridSize}
                onChange={(e) => updateEditorPrefs({ gridSize: Math.max(5, Math.min(80, Number(e.target.value))) })}
                className="w-28 rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 font-mono text-[#e6eaf0]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#e6eaf0]">
                <Lock className="h-4 w-4 text-[#60a5fa]" />
                Пароль на приложение
              </h2>
              {data.settings.passwordHash && (
                <button
                  type="button"
                  onClick={lockApp}
                  className="text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
                >
                  Заблокировать сейчас
                </button>
              )}
            </div>
            <p className="text-[#94a3b8]">
              {data.settings.passwordHash
                ? 'Защита паролем активна. Оставьте поле пустым и нажмите «Применить», чтобы снять пароль.'
                : 'Установите локальный пароль для защиты входа в ПланПро.'}
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={data.settings.passwordHash ? 'Новый пароль или пусто для снятия' : 'Введите пароль'}
                className="flex-1 rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
              />
              <button
                type="button"
                onClick={() => void handleSetPassword()}
                className="rounded-md bg-[#3b82f6] px-3 py-1.5 font-medium text-white hover:bg-[#2563eb]"
              >
                Применить
              </button>
            </div>
          </div>
        </section>

        {/* Custom Employee Fields */}
        <section className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#e6eaf0]">Пользовательские поля карточки сотрудника</h2>
            <p className="mt-1 text-xs text-[#94a3b8]">
              Добавленные поля автоматически появляются в каждой карточке сотрудника.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="Название поля (например, «Договор ДМС»)"
              className="flex-1 min-w-[200px] rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
            />
            <select
              value={newFieldType}
              onChange={(e) => setNewFieldType(e.target.value as 'text' | 'number' | 'date')}
              className="rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 py-1.5 text-[#cbd5e1]"
            >
              <option value="text">Текст</option>
              <option value="number">Число</option>
              <option value="date">Дата</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newFieldLabel.trim()) return;
                addCustomFieldDef({ id: uid('cf'), label: newFieldLabel.trim(), type: newFieldType });
                setNewFieldLabel('');
                notify('Пользовательское поле добавлено', 'success');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[#3b82f6] px-3 py-1.5 font-medium text-white hover:bg-[#2563eb]"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить
            </button>
          </div>
          <div className="divide-y divide-[#252e3f] rounded-lg border border-[#252e3f]">
            {data.customFieldDefs.map((def) => (
              <div key={def.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <div>
                  <span className="font-medium text-[#e6eaf0]">{def.label}</span>
                  <span className="ml-2 text-[#64748b]">
                    {def.type === 'text' ? 'Текст' : def.type === 'number' ? 'Число' : 'Дата'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeCustomFieldDef(def.id)}
                  className="rounded p-1 text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
