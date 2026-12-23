import * as XLSX from 'xlsx';
import type { AppData, Employee, Gender } from '../types/models';
import { FULL_NAME, uid } from '../types/models';
import { saveFile, type SaveFileResult } from './fileDownload';

export const EXCEL_HEADERS = [
  'Штатный номер',
  'Фамилия',
  'Имя',
  'Отчество',
  'Пол',
  'Должность',
  'Подразделение',
  'Непосредственный руководитель',
  'Адрес офиса',
  'Здание',
  'Этаж',
  'Кабинет',
  'Рабочее место',
  'Рабочий телефон',
  'Мобильный телефон',
  'Электронная почта',
  'Дополнительная информация',
] as const;

function genderToLabel(g: Gender): string {
  if (g === 'male') return 'М';
  if (g === 'female') return 'Ж';
  return '';
}

function parseGender(raw: string): Gender {
  const s = raw.trim().toLowerCase();
  if (s.startsWith('м') || s === 'male' || s === 'm') return 'male';
  if (s.startsWith('ж') || s === 'female' || s === 'f') return 'female';
  return 'unspecified';
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function downloadExcelTemplate(): Promise<SaveFileResult> {
  const sampleRows = [
    [
      'ТС-101',
      'Иванов',
      'Пётр',
      'Сергеевич',
      'М',
      'Инженер-конструктор',
      'Департамент разработки ПО',
      'Морозов Дмитрий Олегович',
      'Пресненская наб., д. 12',
      'Башня «Запад»',
      '14',
      '1402',
      'РМ-1402-06',
      '+7 (495) 600-14-10',
      '+7 (916) 111-22-33',
      'p.ivanov@technosfera.ru',
      'Пример строки (можно заменить или удалить)',
    ],
    [
      'ТС-102',
      'Васильева',
      'Дарья',
      'Андреевна',
      'Ж',
      'Бизнес-аналитик',
      'Операционная дирекция',
      'Орлова Наталья Владимировна',
      'Пресненская наб., д. 12',
      'Башня «Запад»',
      '14',
      '1405',
      'РМ-1405-03',
      '+7 (495) 600-14-55',
      '+7 (925) 444-55-66',
      'd.vasileva@technosfera.ru',
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS as unknown as string[], ...sampleRows]);
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: Math.max(h.length + 4, 18) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Сотрудники');
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([wbout], { type: XLSX_MIME });
  return saveFile(blob, 'PlanPro_Shablon_Sotrudnikov.xlsx');
}

export async function exportEmployeesToXlsx(data: AppData): Promise<SaveFileResult> {
  const locById = new Map(data.locations.map((l) => [l.id, l]));
  const deptById = new Map(data.departments.map((d) => [d.id, d]));
  const empById = new Map(data.employees.map((e) => [e.id, e]));

  const rows = data.employees
    .filter((e) => !e.archived)
    .map((e) => {
      const dept = e.departmentId ? deptById.get(e.departmentId)?.name ?? '' : '';
      const sup = e.supervisorId ? empById.get(e.supervisorId) : undefined;
      const loc = e.locationId ? locById.get(e.locationId)?.address || locById.get(e.locationId)?.name || '' : '';
      const bld = e.buildingId ? locById.get(e.buildingId)?.name ?? '' : '';
      const flr = e.floorId ? locById.get(e.floorId)?.floorNumber?.toString() ?? locById.get(e.floorId)?.name ?? '' : '';
      const rm = e.roomId ? locById.get(e.roomId)?.code ?? locById.get(e.roomId)?.name ?? '' : '';
      return [
        e.staffNumber,
        e.lastName,
        e.firstName,
        e.middleName,
        genderToLabel(e.gender),
        e.position,
        dept,
        sup ? FULL_NAME(sup) : '',
        loc,
        bld,
        flr,
        rm,
        e.workplaceCode,
        e.workPhone,
        e.mobilePhone,
        e.email,
        e.notes,
      ];
    });

  const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS as unknown as string[], ...rows]);
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: Math.max(h.length + 3, 16) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Сотрудники');

  // Second sheet: Departments / Org structure
  const deptRows = data.departments
    .filter((d) => !d.archived)
    .map((d) => {
      const parent = d.parentId ? deptById.get(d.parentId)?.name ?? '' : '';
      const head = d.headEmployeeId ? empById.get(d.headEmployeeId) : undefined;
      const count = data.employees.filter((e) => !e.archived && e.departmentId === d.id).length;
      return [d.code ?? '', d.name, d.level, parent, head ? FULL_NAME(head) : '', count, d.vacantCount ?? 0];
    });
  const wsDept = XLSX.utils.aoa_to_sheet([
    ['Код', 'Подразделение', 'Уровень', 'Вышестоящее', 'Руководитель', 'Сотрудников', 'Вакансий'],
    ...deptRows,
  ]);
  wsDept['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 16 }, { wch: 28 }, { wch: 30 }, { wch: 14 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsDept, 'Оргструктура');

  const stamp = new Date().toISOString().slice(0, 10);
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([wbout], { type: XLSX_MIME });
  return saveFile(blob, `PlanPro_Export_${stamp}.xlsx`);
}

export async function exportEmployeesToCsv(data: AppData): Promise<SaveFileResult> {
  const locById = new Map(data.locations.map((l) => [l.id, l]));
  const deptById = new Map(data.departments.map((d) => [d.id, d]));
  const empById = new Map(data.employees.map((e) => [e.id, e]));

  const escapeCsv = (val: string): string => {
    const safe = val.replace(/"/g, '""');
    return /[;"\n\r]/.test(safe) ? `"${safe}"` : safe;
  };

  const lines: string[] = [EXCEL_HEADERS.map(escapeCsv).join(';')];
  for (const e of data.employees.filter((x) => !x.archived)) {
    const dept = e.departmentId ? deptById.get(e.departmentId)?.name ?? '' : '';
    const sup = e.supervisorId ? empById.get(e.supervisorId) : undefined;
    const loc = e.locationId ? locById.get(e.locationId)?.address || locById.get(e.locationId)?.name || '' : '';
    const bld = e.buildingId ? locById.get(e.buildingId)?.name ?? '' : '';
    const flr = e.floorId ? locById.get(e.floorId)?.floorNumber?.toString() ?? locById.get(e.floorId)?.name ?? '' : '';
    const rm = e.roomId ? locById.get(e.roomId)?.code ?? locById.get(e.roomId)?.name ?? '' : '';
    lines.push(
      [
        e.staffNumber,
        e.lastName,
        e.firstName,
        e.middleName,
        genderToLabel(e.gender),
        e.position,
        dept,
        sup ? FULL_NAME(sup) : '',
        loc,
        bld,
        flr,
        rm,
        e.workplaceCode,
        e.workPhone,
        e.mobilePhone,
        e.email,
        e.notes,
      ]
        .map((v) => escapeCsv(String(v ?? '')))
        .join(';')
    );
  }

  // UTF-8 BOM so Russian Excel opens Cyrillic cleanly
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const stamp = new Date().toISOString().slice(0, 10);
  return saveFile(blob, `PlanPro_Sotrudniki_${stamp}.csv`);
}

export interface ParsedImportRow {
  rowIndex: number;
  staffNumber: string;
  lastName: string;
  firstName: string;
  middleName: string;
  genderRaw: string;
  gender: Gender;
  position: string;
  departmentName: string;
  supervisorName: string;
  address: string;
  building: string;
  floor: string;
  room: string;
  workplaceCode: string;
  workPhone: string;
  mobilePhone: string;
  email: string;
  notes: string;
  errors: string[];
  warnings: string[];
  isExisting: boolean;
  isDuplicateInFile: boolean;
}

export interface ImportPreviewResult {
  fileName: string;
  rows: ParsedImportRow[];
  missingInFile: Employee[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function parseAndValidateImportFile(
  file: File,
  currentData: AppData
): Promise<ImportPreviewResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    throw new Error('Файл не содержит листов.');
  }
  const sheet = wb.Sheets[firstSheet];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (aoa.length < 2) {
    throw new Error('Файл пуст или содержит только строку заголовков.');
  }

  const activeEmps = currentData.employees.filter((e) => !e.archived);
  const existingByStaff = new Map(activeEmps.map((e) => [e.staffNumber.trim().toLowerCase(), e]));
  const deptNames = new Set(currentData.departments.filter((d) => !d.archived).map((d) => d.name.trim().toLowerCase()));
  const locStrings = new Set(
    currentData.locations
      .filter((l) => !l.archived)
      .flatMap((l) => [l.name.trim().toLowerCase(), (l.address ?? '').trim().toLowerCase(), (l.code ?? '').trim().toLowerCase()])
      .filter(Boolean)
  );
  const empFullNames = new Set(activeEmps.map((e) => FULL_NAME(e).toLowerCase()));

  // Track duplicates inside file
  const seenStaffInFile = new Map<string, number>();
  const rawRows = aoa.slice(1).filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

  rawRows.forEach((r) => {
    const sn = String(r[0] ?? '').trim().toLowerCase();
    if (sn) seenStaffInFile.set(sn, (seenStaffInFile.get(sn) ?? 0) + 1);
  });

  const allFileNames = new Set(
    rawRows
      .map((r) => [String(r[1] ?? '').trim(), String(r[2] ?? '').trim(), String(r[3] ?? '').trim()].filter(Boolean).join(' ').toLowerCase())
      .filter(Boolean)
  );

  const fileStaffSet = new Set<string>();
  const rows: ParsedImportRow[] = rawRows.map((r, idx) => {
    const cell = (i: number) => String(r[i] ?? '').trim();
    const staffNumber = cell(0);
    const lastName = cell(1);
    const firstName = cell(2);
    const middleName = cell(3);
    const genderRaw = cell(4);
    const position = cell(5);
    const departmentName = cell(6);
    const supervisorName = cell(7);
    const address = cell(8);
    const building = cell(9);
    const floor = cell(10);
    const room = cell(11);
    const workplaceCode = cell(12);
    const workPhone = cell(13);
    const mobilePhone = cell(14);
    const email = cell(15);
    const notes = cell(16);

    const errors: string[] = [];
    const warnings: string[] = [];
    const snKey = staffNumber.toLowerCase();
    if (snKey) fileStaffSet.add(snKey);

    if (!staffNumber) errors.push('Отсутствует штатный номер');
    if (!lastName) errors.push('Не указана фамилия');
    if (!firstName) errors.push('Не указано имя');
    if (!position) errors.push('Не указана должность');

    const isDuplicateInFile = Boolean(snKey && (seenStaffInFile.get(snKey) ?? 0) > 1);
    if (isDuplicateInFile) errors.push(`Дубликат штатного номера в файле (${staffNumber})`);

    if (email && !EMAIL_RE.test(email)) errors.push('Некорректный формат электронной почты');

    if (departmentName && !deptNames.has(departmentName.toLowerCase())) {
      warnings.push(`Подразделение «${departmentName}» не найдено (будет сопоставлено вручную или не привязано)`);
    }
    if (supervisorName && !empFullNames.has(supervisorName.toLowerCase()) && !allFileNames.has(supervisorName.toLowerCase())) {
      warnings.push(`Руководитель «${supervisorName}» не найден в базе`);
    }
    if (address && !locStrings.has(address.toLowerCase())) {
      warnings.push(`Адрес «${address}» не найден в справочнике локаций`);
    }
    if (room && !locStrings.has(room.toLowerCase())) {
      warnings.push(`Кабинет «${room}» не найден в справочнике локаций`);
    }

    return {
      rowIndex: idx + 2,
      staffNumber,
      lastName,
      firstName,
      middleName,
      genderRaw,
      gender: parseGender(genderRaw),
      position,
      departmentName,
      supervisorName,
      address,
      building,
      floor,
      room,
      workplaceCode,
      workPhone,
      mobilePhone,
      email,
      notes,
      errors,
      warnings,
      isExisting: Boolean(snKey && existingByStaff.has(snKey)),
      isDuplicateInFile,
    };
  });

  const missingInFile = activeEmps.filter(
    (e) => e.status !== 'vacant' && !fileStaffSet.has(e.staffNumber.trim().toLowerCase())
  );

  return { fileName: file.name, rows, missingInFile };
}

export function applyImportRows(
  currentData: AppData,
  rows: ParsedImportRow[],
  mode: 'add' | 'update' | 'sync',
  onlyValid: boolean
): {
  nextEmployees: Employee[];
  added: number;
  updated: number;
  skipped: number;
  errors: number;
} {
  const validRows = onlyValid ? rows.filter((r) => r.errors.length === 0) : rows;
  const errorCount = rows.filter((r) => r.errors.length > 0).length;

  const deptByName = new Map(
    currentData.departments.filter((d) => !d.archived).map((d) => [d.name.trim().toLowerCase(), d.id])
  );
  const locByKey = new Map<string, string>();
  for (const l of currentData.locations.filter((x) => !x.archived)) {
    locByKey.set(l.name.trim().toLowerCase(), l.id);
    if (l.address) locByKey.set(l.address.trim().toLowerCase(), l.id);
    if (l.code) locByKey.set(l.code.trim().toLowerCase(), l.id);
  }

  const next = [...currentData.employees];
  const indexByStaff = new Map<string, number>();
  next.forEach((e, i) => {
    if (!e.archived) indexByStaff.set(e.staffNumber.trim().toLowerCase(), i);
  });

  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of validRows) {
    if (!row.staffNumber) {
      skipped++;
      continue;
    }
    const snKey = row.staffNumber.trim().toLowerCase();
    const existingIdx = indexByStaff.get(snKey);

    const deptId = row.departmentName ? deptByName.get(row.departmentName.trim().toLowerCase()) ?? null : null;
    const locId = row.address ? locByKey.get(row.address.trim().toLowerCase()) ?? null : null;
    const bldId = row.building ? locByKey.get(row.building.trim().toLowerCase()) ?? null : null;
    const rmId = row.room ? locByKey.get(row.room.trim().toLowerCase()) ?? null : null;
    const flrNode = rmId
      ? currentData.locations.find((l) => l.id === rmId)?.parentId ?? null
      : currentData.locations.find(
          (l) => !l.archived && l.level === 'floor' && String(l.floorNumber ?? '') === row.floor
        )?.id ?? null;

    if (existingIdx !== undefined) {
      if (mode === 'add') {
        skipped++;
        continue;
      }
      const prev = next[existingIdx];
      next[existingIdx] = {
        ...prev,
        lastName: row.lastName || prev.lastName,
        firstName: row.firstName || prev.firstName,
        middleName: row.middleName || prev.middleName,
        gender: row.gender !== 'unspecified' ? row.gender : prev.gender,
        position: row.position || prev.position,
        departmentId: deptId ?? prev.departmentId,
        locationId: locId ?? prev.locationId,
        buildingId: bldId ?? prev.buildingId,
        floorId: flrNode ?? prev.floorId,
        roomId: rmId ?? prev.roomId,
        workplaceCode: row.workplaceCode || prev.workplaceCode,
        workPhone: row.workPhone || prev.workPhone,
        mobilePhone: row.mobilePhone || prev.mobilePhone,
        email: row.email || prev.email,
        notes: row.notes || prev.notes,
        updatedAt: now,
      };
      updated++;
    } else {
      if (mode === 'update') {
        skipped++;
        continue;
      }
      const newEmp: Employee = {
        id: uid('emp'),
        staffNumber: row.staffNumber,
        lastName: row.lastName,
        firstName: row.firstName,
        middleName: row.middleName,
        gender: row.gender,
        position: row.position,
        status: 'active',
        departmentId: deptId,
        supervisorId: null,
        locationId: locId,
        buildingId: bldId,
        floorId: flrNode,
        roomId: rmId,
        workplaceCode: row.workplaceCode,
        workPhone: row.workPhone,
        mobilePhone: row.mobilePhone,
        email: row.email,
        notes: row.notes,
        customFields: {},
        createdAt: now,
        updatedAt: now,
      };
      indexByStaff.set(snKey, next.length);
      next.push(newEmp);
      added++;
    }
  }

  // Second pass: resolve supervisors by full name
  const empByFullName = new Map(
    next.filter((e) => !e.archived).map((e) => [FULL_NAME(e).toLowerCase(), e.id])
  );
  for (const row of validRows) {
    if (!row.supervisorName || !row.staffNumber) continue;
    const supId = empByFullName.get(row.supervisorName.trim().toLowerCase());
    const idx = indexByStaff.get(row.staffNumber.trim().toLowerCase());
    if (supId && idx !== undefined && next[idx].id !== supId) {
      next[idx] = { ...next[idx], supervisorId: supId };
    }
  }

  return { nextEmployees: next, added, updated, skipped, errors: errorCount };
}
