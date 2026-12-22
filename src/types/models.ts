export type NavSection =
  | 'dashboard'
  | 'locations'
  | 'editor'
  | 'orgchart'
  | 'employees'
  | 'departments'
  | 'workplaces'
  | 'archive'
  | 'import-export'
  | 'settings';

export type LocationLevel =
  | 'organization'
  | 'region'
  | 'city'
  | 'address'
  | 'office'
  | 'building'
  | 'floor'
  | 'room';

export type RoomCategory =
  | 'office'
  | 'meeting'
  | 'server'
  | 'technical'
  | 'storage'
  | 'corridor'
  | 'common'
  | 'custom';

export interface LocationNode {
  id: string;
  parentId: string | null;
  level: LocationLevel;
  name: string;
  code?: string;
  region?: string;
  city?: string;
  address?: string;
  objectType?: string;
  description?: string;
  responsibleEmployeeId?: string | null;
  areaSqm?: number;
  floorNumber?: number;
  roomCategory?: RoomCategory;
  notes?: string;
  backgroundImage?: string | null; // Data URL for floor plan underlay
  backgroundOpacity?: number;
  archived?: boolean;
  archivedAt?: string | null;
  createdAt: string;
}

export type DepartmentLevel =
  | 'organization'
  | 'branch'
  | 'directorate'
  | 'department'
  | 'management'
  | 'division'
  | 'group';

export interface Department {
  id: string;
  parentId: string | null;
  name: string;
  level: DepartmentLevel;
  headEmployeeId: string | null;
  actingHeadEmployeeId?: string | null;
  locationId?: string | null;
  code?: string;
  description?: string;
  vacantCount?: number;
  archived?: boolean;
  archivedAt?: string | null;
  createdAt: string;
}

export type Gender = 'male' | 'female' | 'unspecified';

export type EmploymentStatus = 'active' | 'acting' | 'vacant';

export interface CustomFieldDef {
  id: string;
  label: string;
  type: 'text' | 'number' | 'date';
}

export interface Employee {
  id: string;
  staffNumber: string; // Штатный номер — primary identifier for Excel sync
  lastName: string;
  firstName: string;
  middleName: string;
  gender: Gender;
  position: string;
  status: EmploymentStatus;
  departmentId: string | null;
  supervisorId: string | null;
  locationId: string | null; // Office/address node
  buildingId: string | null;
  floorId: string | null;
  roomId: string | null;
  workplaceCode: string; // Номер рабочего места
  workPhone: string;
  mobilePhone: string;
  email: string;
  notes: string;
  customFields: Record<string, string>;
  archived?: boolean;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PlanLayerId =
  | 'walls'
  | 'rooms'
  | 'employees'
  | 'furniture'
  | 'equipment'
  | 'communications';

export type PlanObjectKind =
  // Строительные элементы
  | 'wall'
  | 'partition'
  | 'door'
  | 'window'
  | 'column'
  | 'stairs'
  | 'entrance'
  | 'opening'
  // Помещения
  | 'room'
  // Сотрудники / рабочие места
  | 'employee_card'
  | 'free_workplace'
  | 'temp_workplace'
  // Мебель
  | 'desk'
  | 'chair'
  | 'cabinet'
  | 'rack'
  | 'pedestal'
  // Оргтехника и оборудование
  | 'computer'
  | 'monitor'
  | 'printer'
  | 'mfp'
  | 'server_rack'
  | 'phone'
  | 'other_equipment';

export interface PlanObject {
  id: string;
  floorId: string;
  kind: PlanObjectKind;
  layer: PlanLayerId;
  label: string;
  code?: string; // Room number or workplace code
  x: number;
  y: number;
  width: number;
  height: number;
  // For line-based walls / partitions:
  x2?: number;
  y2?: number;
  thickness?: number;
  rotation: number; // degrees
  color?: string;
  fillColor?: string;
  opacity?: number;
  zIndex: number;
  locked?: boolean;
  groupId?: string | null;
  // Doors/Windows:
  swingDirection?: 'left-in' | 'right-in' | 'left-out' | 'right-out';
  // Room metadata:
  roomId?: string | null;
  roomCategory?: RoomCategory;
  areaSqm?: number;
  notes?: string;
  // Employee / workplace linkage:
  employeeId?: string | null;
  workplaceCode?: string;
  genderHint?: Gender;
  archived?: boolean;
  archivedAt?: string | null;
}

export interface PlanVariant {
  id: string;
  floorId: string;
  name: string;
  description: string;
  createdAt: string;
  objects: PlanObject[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  category: 'employee' | 'location' | 'department' | 'plan' | 'import' | 'backup' | 'archive' | 'settings';
  details: string;
}

export interface ImportLogEntry {
  id: string;
  timestamp: string;
  fileName: string;
  mode: 'add' | 'update' | 'sync';
  added: number;
  updated: number;
  skipped: number;
  errors: number;
  missingCount: number;
}

export interface BackupSnapshotMeta {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
  employeeCount: number;
  locationCount: number;
  objectCount: number;
}

export interface EditorPreferences {
  gridSize: number;
  showGrid: boolean;
  showRulers: boolean;
  showGuides: boolean;
  showDimensions: boolean;
  snapToGrid: boolean;
  snapToWalls: boolean;
  showOccupancy: boolean;
  showLegend: boolean;
  autoBackupEnabled: boolean;
  autoBackupIntervalMin: number;
  visibleLayers: Record<PlanLayerId, boolean>;
}

export interface AppSettings {
  organizationName: string;
  storageVirtualPath: string;
  passwordHash: string | null; // SHA-256 hex if app lock enabled
  lastBackupAt: string | null;
  editor: EditorPreferences;
}

export interface AppData {
  version: number;
  locations: LocationNode[];
  departments: Department[];
  employees: Employee[];
  planObjects: PlanObject[];
  planVariants: PlanVariant[];
  customFieldDefs: CustomFieldDef[];
  auditLogs: AuditLogEntry[];
  importLogs: ImportLogEntry[];
  settings: AppSettings;
}

export type ArchiveEntityType = 'employee' | 'department' | 'location' | 'planObject';

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  data: Pick<AppData, 'locations' | 'departments' | 'employees' | 'planObjects' | 'planVariants' | 'customFieldDefs'>;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export const ROOM_CATEGORY_LABELS: Record<RoomCategory, string> = {
  office: 'Кабинет',
  meeting: 'Переговорная',
  server: 'Серверная',
  technical: 'Тех. помещение',
  storage: 'Склад',
  corridor: 'Коридор',
  common: 'Зона общего пользования',
  custom: 'Произвольное помещение',
};

export const ROOM_CATEGORY_COLORS: Record<RoomCategory, string> = {
  office: '#1b283d',
  meeting: '#1a2f2e',
  server: '#2a1f36',
  technical: '#26231d',
  storage: '#232730',
  corridor: '#171d27',
  common: '#1d2b24',
  custom: '#1e2430',
};

export const DEPARTMENT_LEVEL_LABELS: Record<DepartmentLevel, string> = {
  organization: 'Организация',
  branch: 'Филиал',
  directorate: 'Дирекция',
  department: 'Департамент',
  management: 'Управление',
  division: 'Отдел',
  group: 'Группа',
};

export const LOCATION_LEVEL_LABELS: Record<LocationLevel, string> = {
  organization: 'Организация',
  region: 'Регион',
  city: 'Город',
  address: 'Адрес',
  office: 'Объект / офис',
  building: 'Здание',
  floor: 'Этаж',
  room: 'Помещение',
};

export const LAYER_LABELS: Record<PlanLayerId, string> = {
  walls: 'Стены и конструкции',
  rooms: 'Помещения',
  employees: 'Сотрудники и места',
  furniture: 'Мебель',
  equipment: 'Оргтехника и ИТ',
  communications: 'Коммуникации',
};

export const FULL_NAME = (e: Pick<Employee, 'lastName' | 'firstName' | 'middleName'>): string =>
  [e.lastName, e.firstName, e.middleName].filter(Boolean).join(' ').trim();

export const SHORT_NAME = (e: Pick<Employee, 'lastName' | 'firstName' | 'middleName'>): string => {
  const f = e.firstName ? `${e.firstName[0]}.` : '';
  const m = e.middleName ? `${e.middleName[0]}.` : '';
  return [e.lastName, `${f}${m}`].filter(Boolean).join(' ').trim();
};

export const uid = (prefix = 'id'): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
