import type { PlanLayerId, PlanObjectKind, RoomCategory } from '../../types/models';

export interface PaletteItem {
  kind: PlanObjectKind;
  label: string;
  group: 'building' | 'rooms' | 'people' | 'furniture';
  layer: PlanLayerId;
  width: number;
  height: number;
  thickness?: number;
  roomCategory?: RoomCategory;
  fillColor?: string;
  color?: string;
  genderHint?: 'male' | 'female' | 'unspecified';
}

export const PALETTE_GROUPS: { id: PaletteItem['group']; label: string }[] = [
  { id: 'building', label: 'Строительные элементы' },
  { id: 'rooms', label: 'Помещения' },
  { id: 'people', label: 'Сотрудники и места' },
  { id: 'furniture', label: 'Мебель и оборудование' },
];

export const PALETTE_ITEMS: PaletteItem[] = [
  // Building elements
  { kind: 'wall', label: 'Стена', group: 'building', layer: 'walls', width: 160, height: 12, thickness: 12, color: '#64748b' },
  { kind: 'partition', label: 'Перегородка', group: 'building', layer: 'walls', width: 140, height: 6, thickness: 6, color: '#475569' },
  { kind: 'door', label: 'Дверь', group: 'building', layer: 'walls', width: 52, height: 12 },
  { kind: 'window', label: 'Окно', group: 'building', layer: 'walls', width: 100, height: 12 },
  { kind: 'column', label: 'Колонна', group: 'building', layer: 'walls', width: 28, height: 28 },
  { kind: 'stairs', label: 'Лестница', group: 'building', layer: 'walls', width: 140, height: 96 },
  { kind: 'entrance', label: 'Входная группа', group: 'building', layer: 'walls', width: 100, height: 22 },
  { kind: 'opening', label: 'Проём', group: 'building', layer: 'walls', width: 64, height: 12 },

  // Rooms
  { kind: 'room', label: 'Кабинет', group: 'rooms', layer: 'rooms', width: 220, height: 160, roomCategory: 'office', fillColor: '#1b283d' },
  { kind: 'room', label: 'Переговорная', group: 'rooms', layer: 'rooms', width: 200, height: 150, roomCategory: 'meeting', fillColor: '#172c2b' },
  { kind: 'room', label: 'Серверная', group: 'rooms', layer: 'rooms', width: 140, height: 120, roomCategory: 'server', fillColor: '#251c32' },
  { kind: 'room', label: 'Тех. помещение', group: 'rooms', layer: 'rooms', width: 140, height: 120, roomCategory: 'technical', fillColor: '#26231d' },
  { kind: 'room', label: 'Склад', group: 'rooms', layer: 'rooms', width: 160, height: 120, roomCategory: 'storage', fillColor: '#232730' },
  { kind: 'room', label: 'Коридор', group: 'rooms', layer: 'rooms', width: 260, height: 80, roomCategory: 'corridor', fillColor: '#141a24' },
  { kind: 'room', label: 'Общая зона', group: 'rooms', layer: 'rooms', width: 200, height: 140, roomCategory: 'common', fillColor: '#1d2b24' },
  { kind: 'room', label: 'Произвольное', group: 'rooms', layer: 'rooms', width: 180, height: 140, roomCategory: 'custom', fillColor: '#1e2430' },

  // Employees & workplaces
  { kind: 'employee_card', label: 'Сотрудник (М)', group: 'people', layer: 'employees', width: 136, height: 58, genderHint: 'male' },
  { kind: 'employee_card', label: 'Сотрудница (Ж)', group: 'people', layer: 'employees', width: 136, height: 58, genderHint: 'female' },
  { kind: 'employee_card', label: 'Универсальная карточка', group: 'people', layer: 'employees', width: 136, height: 58, genderHint: 'unspecified' },
  { kind: 'temp_workplace', label: 'Временное место', group: 'people', layer: 'employees', width: 120, height: 50 },
  { kind: 'free_workplace', label: 'Свободное место', group: 'people', layer: 'employees', width: 120, height: 54 },

  // Furniture & equipment
  { kind: 'desk', label: 'Рабочий стол', group: 'furniture', layer: 'furniture', width: 110, height: 52 },
  { kind: 'chair', label: 'Кресло', group: 'furniture', layer: 'furniture', width: 32, height: 32 },
  { kind: 'cabinet', label: 'Шкаф', group: 'furniture', layer: 'furniture', width: 90, height: 34 },
  { kind: 'rack', label: 'Стеллаж', group: 'furniture', layer: 'furniture', width: 96, height: 30 },
  { kind: 'pedestal', label: 'Тумба', group: 'furniture', layer: 'furniture', width: 34, height: 34 },
  { kind: 'computer', label: 'Компьютер', group: 'furniture', layer: 'equipment', width: 32, height: 24 },
  { kind: 'monitor', label: 'Монитор', group: 'furniture', layer: 'equipment', width: 42, height: 14 },
  { kind: 'printer', label: 'Принтер', group: 'furniture', layer: 'equipment', width: 46, height: 36 },
  { kind: 'mfp', label: 'МФУ', group: 'furniture', layer: 'equipment', width: 52, height: 42 },
  { kind: 'server_rack', label: 'Серверная стойка', group: 'furniture', layer: 'equipment', width: 54, height: 74 },
  { kind: 'phone', label: 'Телефон', group: 'furniture', layer: 'equipment', width: 22, height: 22 },
  { kind: 'other_equipment', label: 'Другое оборудование', group: 'furniture', layer: 'equipment', width: 44, height: 36 },
];
