import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { FULL_NAME, uid } from '../../types/models';
import {
  EXCEL_HEADERS,
  applyImportRows,
  downloadExcelTemplate,
  exportEmployeesToCsv,
  exportEmployeesToXlsx,
  parseAndValidateImportFile,
  type ImportPreviewResult,
} from '../../utils/excel';
import { exportDirectoryToPdf } from '../../utils/exportPlan';

export function ImportExportView() {
  const { data, applyImportResult, setActiveSection, notify } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [mode, setMode] = useState<'add' | 'update' | 'sync'>('sync');
  const [onlyValid, setOnlyValid] = useState(true);
  const [isParsing, setIsParsing] = useState(false);

  const runExport = async (
    action: () => Promise<{ method: 'native' | 'browser'; filename: string; path?: string }>,
    browserMessage: string
  ) => {
    try {
      const res = await action();
      if (res.method === 'native' && res.path) {
        notify(`Файл сохранён: ${res.path}`, 'success');
      } else {
        notify(browserMessage, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось сохранить файл', 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    try {
      const result = await parseAndValidateImportFile(file, data);
      setPreview(result);
      notify(`Файл «${file.name}» проверен: строк ${result.rows.length}`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ошибка чтения Excel-файла', 'error');
    } finally {
      setIsParsing(false);
      e.target.value = '';
    }
  };

  const handleConfirmImport = () => {
    if (!preview) return;
    const res = applyImportRows(data, preview.rows, mode, onlyValid);
    applyImportResult(res.nextEmployees, {
      id: uid('imp'),
      timestamp: new Date().toISOString(),
      fileName: preview.fileName,
      mode,
      added: res.added,
      updated: res.updated,
      skipped: res.skipped,
      errors: res.errors,
      missingCount: mode === 'sync' ? preview.missingInFile.length : 0,
    });
    setPreview(null);
  };

  const validCount = preview ? preview.rows.filter((r) => r.errors.length === 0).length : 0;
  const errorCount = preview ? preview.rows.filter((r) => r.errors.length > 0).length : 0;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-[#e6eaf0]">Импорт и экспорт данных</h1>
          <p className="mt-1 text-xs text-[#94a3b8]">
            Загрузка сотрудников из Excel по шаблону из 17 обязательных полей, проверка дублей и выгрузка отчётов.
          </p>
        </div>

        {/* Excel Import Card */}
        <section className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#e6eaf0]">Импорт сотрудников из Excel</h2>
              <p className="mt-1 text-xs text-[#94a3b8]">
                Основной идентификатор сотрудника — штатный номер. Ошибки в отдельных строках не блокируют импорт корректных записей.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void runExport(
                    () => downloadExcelTemplate(),
                    'Шаблон Excel скачан (PlanPro_Shablon_Sotrudnikov.xlsx)'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#1a212e] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Скачать шаблон Excel
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#3b82f6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2563eb] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {isParsing ? 'Проверка...' : 'Импорт сотрудников из Excel'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#252e3f] bg-[#0e1116] p-3 text-[11px] text-[#94a3b8]">
            <div className="mb-1 font-medium text-[#cbd5e1]">Столбцы шаблона ({EXCEL_HEADERS.length}):</div>
            <div>{EXCEL_HEADERS.join(' · ')}</div>
          </div>

          {/* Preview table */}
          {preview && (
            <div className="space-y-4 border-t border-[#252e3f] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-medium text-[#e6eaf0]">{preview.fileName}</span>
                  <span className="text-emerald-300 font-mono tabular-nums">Корректных: {validCount}</span>
                  <span className="text-rose-300 font-mono tabular-nums">С ошибками: {errorCount}</span>
                  {mode === 'sync' && (
                    <span className="text-amber-300 font-mono tabular-nums">
                      Отсутствуют в файле: {preview.missingInFile.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded p-1 text-[#94a3b8] hover:text-white"
                  title="Закрыть предпросмотр"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Mode selection */}
              <div className="flex flex-wrap items-center gap-4 text-xs">
                {(
                  [
                    ['add', 'Добавить только новых'],
                    ['update', 'Обновить существующие'],
                    ['sync', 'Синхронизировать (добавить, обновить, показать отсутствующих)'],
                  ] as const
                ).map(([m, label]) => (
                  <label key={m} className="inline-flex cursor-pointer items-center gap-2 text-[#cbd5e1]">
                    <input
                      type="radio"
                      name="importMode"
                      checked={mode === m}
                      onChange={() => setMode(m)}
                      className="accent-[#3b82f6]"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border border-[#252e3f]">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#252e3f] bg-[#171d27] text-[#94a3b8]">
                    <tr>
                      <th className="px-3 py-2">Стр.</th>
                      <th className="px-3 py-2">Шт. №</th>
                      <th className="px-3 py-2">ФИО</th>
                      <th className="px-3 py-2">Должность</th>
                      <th className="px-3 py-2">Статус</th>
                      <th className="px-3 py-2">Проверка</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252e3f]">
                    {preview.rows.map((r) => (
                      <tr key={r.rowIndex} className={r.errors.length > 0 ? 'bg-rose-500/5' : ''}>
                        <td className="px-3 py-2 font-mono text-[#64748b]">{r.rowIndex}</td>
                        <td className="px-3 py-2 font-mono text-[#e6eaf0]">{r.staffNumber || '—'}</td>
                        <td className="px-3 py-2 text-[#e6eaf0]">
                          {[r.lastName, r.firstName, r.middleName].filter(Boolean).join(' ') || '—'}
                        </td>
                        <td className="px-3 py-2 text-[#cbd5e1]">{r.position || '—'}</td>
                        <td className="px-3 py-2 text-[#94a3b8]">
                          {r.isExisting ? 'Существует' : 'Новый'}
                        </td>
                        <td className="px-3 py-2">
                          {r.errors.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-rose-300">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {r.errors.join('; ')}
                            </span>
                          ) : r.warnings.length > 0 ? (
                            <span className="text-amber-300">{r.warnings[0]}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Готово
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {mode === 'sync' && preview.missingInFile.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <div className="font-medium">
                    Сотрудники в базе, отсутствующие в файле ({preview.missingInFile.length}):
                  </div>
                  <div className="mt-1 text-amber-100/80">
                    {preview.missingInFile.map((e) => `${FULL_NAME(e)} (${e.staffNumber})`).join(', ')}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#cbd5e1]">
                  <input
                    type="checkbox"
                    checked={onlyValid}
                    onChange={(e) => setOnlyValid(e.target.checked)}
                    className="accent-[#3b82f6]"
                  />
                  Импортировать только корректные строки (пропустить строки с ошибками)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="rounded-md border border-[#252e3f] bg-[#1a212e] px-3.5 py-1.5 text-xs text-[#cbd5e1]"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    disabled={validCount === 0}
                    className="rounded-md bg-[#3b82f6] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb] disabled:opacity-50"
                  >
                    Подтвердить импорт ({onlyValid ? validCount : preview.rows.length})
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Export Hub */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#e6eaf0]">
              <FileSpreadsheet className="h-4 w-4 text-[#60a5fa]" />
              Экспорт сотрудников и оргструктуры
            </div>
            <p className="text-xs text-[#94a3b8]">
              Выгрузка актуального реестра сотрудников, подразделений и иерархии подчинения.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void runExport(() => exportEmployeesToXlsx(data), 'Выгружено в XLSX')}
                className="rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Скачать XLSX
              </button>
              <button
                type="button"
                onClick={() => void runExport(() => exportEmployeesToCsv(data), 'Выгружено в CSV')}
                className="rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Скачать CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void runExport(() => exportDirectoryToPdf(data, 'employees'), 'Справочник сотрудников выгружен в PDF')
                }
                className="rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Сотрудники PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  void runExport(() => exportDirectoryToPdf(data, 'org'), 'Оргструктура выгружена в PDF')
                }
                className="rounded-md border border-[#334057] bg-[#1a212e] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Оргструктура PDF
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#252e3f] bg-[#141922] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#e6eaf0]">
              <FileText className="h-4 w-4 text-[#60a5fa]" />
              Экспорт и печать планов помещений
            </div>
            <p className="text-xs text-[#94a3b8]">
              Сохранение планов в PNG, JPG, SVG, PDF и вывод на печать с учётом активных слоёв и масштаба выполняется непосредственно в редакторе планов.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('editor')}
              className="rounded-md bg-[#3b82f6] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
            >
              Перейти в редактор планов
            </button>
          </div>
        </section>

        {/* Import Log */}
        <section className="rounded-xl border border-[#252e3f] bg-[#141922]">
          <div className="border-b border-[#252e3f] px-5 py-3 text-sm font-semibold text-[#e6eaf0]">
            Журнал операций импорта
          </div>
          {data.importLogs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#64748b]">
              Операции импорта ещё не выполнялись.
            </div>
          ) : (
            <div className="divide-y divide-[#252e3f]">
              {data.importLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                  <div>
                    <span className="font-medium text-[#e6eaf0]">{log.fileName}</span>
                    <span className="ml-2 text-[#64748b]">
                      Режим: {log.mode === 'add' ? 'добавление' : log.mode === 'update' ? 'обновление' : 'синхронизация'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-[#94a3b8]">
                    <span className="text-emerald-300">+{log.added}</span>
                    <span className="text-sky-300">~{log.updated}</span>
                    {log.errors > 0 && <span className="text-rose-300">ош.: {log.errors}</span>}
                    <span>{new Date(log.timestamp).toLocaleString('ru-RU')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
