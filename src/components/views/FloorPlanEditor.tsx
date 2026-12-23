import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  Grid3x3,
  Hand,
  Image as ImageIcon,
  Layers,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  Printer,
  Ruler,
  Save,
  Search,
  Sparkles,
  Users,
  AlertTriangle,
  X,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type {
  Employee,
  PlanLayerId,
  PlanObject,
  PlanObjectKind,
} from '../../types/models';
import {
  FULL_NAME,
  LAYER_LABELS,
  ROOM_CATEGORY_LABELS,
  SHORT_NAME,
  uid,
} from '../../types/models';
import { exportSvgAsPdf, exportSvgAsRaster, exportSvgString } from '../../utils/exportPlan';
import { ObjectInspector } from '../editor/ObjectInspector';
import { PALETTE_GROUPS, PALETTE_ITEMS, type PaletteItem } from '../editor/palette';
import { PlanContextMenu } from '../editor/PlanContextMenu';

type ToolMode = 'select' | 'pan' | 'wall' | 'partition';

interface DragState {
  type: 'move' | 'resize' | 'rotate' | 'wall-p1' | 'wall-p2' | 'pan';
  startClientX: number;
  startClientY: number;
  startWorldX: number;
  startWorldY: number;
  origPanX: number;
  origPanY: number;
  origObjects: Map<string, PlanObject>;
  targetId?: string;
  moved: boolean;
}

const WORLD_W = 1400;
const WORLD_H = 880;

export function FloorPlanEditor() {
  const {
    data,
    selectedFloorId,
    setSelectedFloorId,
    highlightEmployeeId,
    setHighlightEmployeeId,
    openEmployeeCard,
    updatePlanObjects,
    updateEditorPrefs,
    upsertLocation,
    savePlanVariant,
    deletePlanVariant,
    notify,
    theme,
  } = useApp();
  const isLight = theme === 'light';

  const prefs = data.settings.editor;
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  const floors = useMemo(
    () => data.locations.filter((l) => !l.archived && l.level === 'floor'),
    [data.locations]
  );
  const currentFloor = useMemo(
    () => floors.find((f) => f.id === selectedFloorId) ?? floors[0],
    [floors, selectedFloorId]
  );

  const floorObjects = useMemo(
    () =>
      data.planObjects
        .filter((o) => !o.archived && o.floorId === currentFloor?.id)
        .sort((a, b) => a.zIndex - b.zIndex),
    [data.planObjects, currentFloor?.id]
  );

  // Local working objects during drag for silky 60fps feedback
  const [previewObjects, setPreviewObjects] = useState<PlanObject[] | null>(null);
  const activeObjects = previewObjects ?? floorObjects;

  const [tool, setTool] = useState<ToolMode>('select');
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState({ x: 40, y: 30 });
  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<PlanObject[]>([]);
  const [wallStart, setWallStart] = useState<{ x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const [paletteTab, setPaletteTab] = useState<'elements' | 'employees'>('elements');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [layersOpen, setLayersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [newVariantName, setNewVariantName] = useState('');
  const [compareVariantId, setCompareVariantId] = useState<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    targetId: string | null;
  } | null>(null);

  const empById = useMemo(
    () => new Map(data.employees.map((e) => [e.id, e])),
    [data.employees]
  );

  // Detect double-seat collisions on this floor
  const duplicateSeatCodes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of activeObjects) {
      if (o.kind === 'employee_card' && o.workplaceCode?.trim()) {
        const k = o.workplaceCode.trim();
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    const dups = new Set<string>();
    counts.forEach((c, k) => {
      if (c > 1) dups.add(k);
    });
    return dups;
  }, [activeObjects]);

  // Helper to commit only this floor's objects back into global store
  const commitFloorObjects = useCallback(
    (label: string, nextFloorObjs: PlanObject[]) => {
      if (!currentFloor) return;
      const others = data.planObjects.filter((o) => o.floorId !== currentFloor.id || o.archived);
      updatePlanObjects(label, [...others, ...nextFloorObjs]);
    },
    [currentFloor, data.planObjects, updatePlanObjects]
  );

  const snap = useCallback(
    (val: number) => {
      if (!prefs.snapToGrid) return Math.round(val);
      const step = Math.max(5, prefs.gridSize);
      return Math.round(val / step) * step;
    },
    [prefs.snapToGrid, prefs.gridSize]
  );

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const rulerOffset = prefs.showRulers ? 24 : 0;
      return {
        x: (clientX - rect.left - rulerOffset - pan.x) / zoom,
        y: (clientY - rect.top - rulerOffset - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom, prefs.showRulers]
  );

  const fitToScreen = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const availW = rect.width - (prefs.showRulers ? 32 : 8);
    const availH = rect.height - (prefs.showRulers ? 32 : 8);
    const objs = floorObjects;
    if (objs.length === 0) {
      setZoom(0.85);
      setPan({ x: 40, y: 30 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const o of objs) {
      minX = Math.min(minX, o.x, o.x2 ?? o.x);
      minY = Math.min(minY, o.y, o.y2 ?? o.y);
      maxX = Math.max(maxX, o.x + (o.x2 !== undefined ? 0 : o.width), o.x2 ?? o.x);
      maxY = Math.max(maxY, o.y + (o.y2 !== undefined ? 0 : o.height), o.y2 ?? o.y);
    }
    const contentW = Math.max(300, maxX - minX + 120);
    const contentH = Math.max(240, maxY - minY + 120);
    const nextZoom = Math.max(0.25, Math.min(1.6, Math.min(availW / contentW, availH / contentH)));
    setZoom(nextZoom);
    setPan({
      x: (availW - (maxX - minX) * nextZoom) / 2 - minX * nextZoom,
      y: (availH - (maxY - minY) * nextZoom) / 2 - minY * nextZoom,
    });
  }, [floorObjects, prefs.showRulers]);

  useEffect(() => {
    if (currentFloor) {
      const t = window.setTimeout(() => fitToScreen(), 50);
      return () => window.clearTimeout(t);
    }
  }, [currentFloor?.id]);

  // Center on highlighted employee coming from Search / OrgChart / Employees view
  useEffect(() => {
    if (!highlightEmployeeId) return;
    const card = floorObjects.find(
      (o) => o.kind === 'employee_card' && o.employeeId === highlightEmployeeId
    );
    if (card) {
      setSelectedIds([card.id]);
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const cx = card.x + card.width / 2;
        const cy = card.y + card.height / 2;
        setZoom(1.1);
        setPan({ x: rect.width / 2 - cx * 1.1, y: rect.height / 2 - cy * 1.1 });
      }
      window.setTimeout(() => setHighlightEmployeeId(null), 2600);
    }
  }, [highlightEmployeeId, floorObjects, setHighlightEmployeeId]);

  const findRoomUnder = useCallback(
    (objs: PlanObject[], cx: number, cy: number): PlanObject | undefined => {
      const rooms = objs
        .filter((o) => o.kind === 'room' && o.roomCategory !== 'corridor')
        .sort((a, b) => a.width * a.height - b.width * b.height);
      return rooms.find(
        (r) => cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height
      );
    },
    []
  );

  const selectedObjects = useMemo(
    () => activeObjects.filter((o) => selectedIds.includes(o.id)),
    [activeObjects, selectedIds]
  );

  // Keyboard Delete, Copy, Paste, Esc, Arrow nudge
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.key === 'Escape') {
        setWallStart(null);
        setTool('select');
        setSelectedIds([]);
      } else if (
        selectedIds.length > 0 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !dragState &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        let movedAny = false;
        const next = floorObjects.map((o) => {
          if (!selectedIds.includes(o.id) || o.locked) return o;
          movedAny = true;
          return {
            ...o,
            x: Math.round(o.x) + dx,
            y: Math.round(o.y) + dy,
            x2: o.x2 !== undefined ? Math.round(o.x2) + dx : undefined,
            y2: o.y2 !== undefined ? Math.round(o.y2) + dy : undefined,
          };
        });
        if (!movedAny) return;
        e.preventDefault();
        commitFloorObjects('Сдвиг объекта стрелками', next);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        const next = floorObjects.filter((o) => !selectedIds.includes(o.id));
        commitFloorObjects('Удаление объектов с плана', next);
        setSelectedIds([]);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedIds.length > 0) {
        setClipboard(floorObjects.filter((o) => selectedIds.includes(o.id)));
        notify('Объект скопирован', 'info');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboard.length > 0) {
        if (!currentFloor) return;
        const pasted = clipboard.map((o) => ({
          ...o,
          id: uid('obj'),
          floorId: currentFloor.id,
          x: o.x + 24,
          y: o.y + 24,
          x2: o.x2 !== undefined ? o.x2 + 24 : undefined,
          y2: o.y2 !== undefined ? o.y2 + 24 : undefined,
          zIndex: (o.zIndex || 10) + 1,
        }));
        commitFloorObjects('Вставка объектов', [...floorObjects, ...pasted]);
        setSelectedIds(pasted.map((p) => p.id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIds, floorObjects, clipboard, currentFloor, dragState, commitFloorObjects, notify]);

  // Dragging logic
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const world = clientToWorld(e.clientX, e.clientY);
      setCursorWorld({ x: Math.round(world.x), y: Math.round(world.y) });

      if (dragState.type === 'pan') {
        setPan({
          x: dragState.origPanX + (e.clientX - dragState.startClientX),
          y: dragState.origPanY + (e.clientY - dragState.startClientY),
        });
        return;
      }

      const dx = world.x - dragState.startWorldX;
      const dy = world.y - dragState.startWorldY;
      const moved = Math.hypot(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY) > 4;

      if (!moved && !dragState.moved) return;
      if (!dragState.moved) {
        setDragState((prev) => (prev ? { ...prev, moved: true } : prev));
      }

      setPreviewObjects(
        floorObjects.map((o) => {
          const orig = dragState.origObjects.get(o.id);
          if (!orig || orig.locked) return o;

          if (dragState.type === 'move') {
            const nx = snap(orig.x + dx);
            const ny = snap(orig.y + dy);
            if (orig.x2 !== undefined && orig.y2 !== undefined) {
              const sdx = nx - orig.x;
              const sdy = ny - orig.y;
              return { ...o, x: nx, y: ny, x2: orig.x2 + sdx, y2: orig.y2 + sdy };
            }
            return { ...o, x: nx, y: ny };
          }
          if (dragState.type === 'wall-p1' && orig.id === dragState.targetId) {
            return { ...o, x: snap(world.x), y: snap(world.y) };
          }
          if (dragState.type === 'wall-p2' && orig.id === dragState.targetId) {
            return { ...o, x2: snap(world.x), y2: snap(world.y) };
          }
          if (dragState.type === 'resize' && orig.id === dragState.targetId) {
            return {
              ...o,
              width: Math.max(16, snap(orig.width + dx)),
              height: Math.max(12, snap(orig.height + dy)),
            };
          }
          if (dragState.type === 'rotate' && orig.id === dragState.targetId) {
            const cx = orig.x + orig.width / 2;
            const cy = orig.y + orig.height / 2;
            const deg = (Math.atan2(world.y - cy, world.x - cx) * 180) / Math.PI + 90;
            const snappedDeg = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
            return { ...o, rotation: ((snappedDeg % 360) + 360) % 360 };
          }
          return o;
        })
      );
    };

    const onUp = () => {
      if (dragState.moved && previewObjects) {
        // Re-bind employee_card roomId automatically when moved onto a room!
        const updated = previewObjects.map((o) => {
          if (o.kind === 'employee_card' && dragState.origObjects.has(o.id)) {
            const room = findRoomUnder(previewObjects, o.x + o.width / 2, o.y + o.height / 2);
            return { ...o, roomId: room?.roomId ?? o.roomId };
          }
          return o;
        });
        const label =
          dragState.type === 'move'
            ? 'Перемещение объекта'
            : dragState.type === 'resize'
            ? 'Изменение размера'
            : dragState.type === 'rotate'
            ? 'Поворот объекта'
            : 'Изменение геометрии стены';
        commitFloorObjects(label, updated);
      } else if (
        !dragState.moved &&
        dragState.type === 'move' &&
        dragState.targetId
      ) {
        // Single click on employee card opens sticky EmployeeModal (TZ 5.3)
        const clicked = floorObjects.find((o) => o.id === dragState.targetId);
        if (clicked?.kind === 'employee_card' && clicked.employeeId) {
          openEmployeeCard(clicked.employeeId);
        }
      }
      setPreviewObjects(null);
      setDragState(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, previewObjects, floorObjects, clientToWorld, snap, commitFloorObjects, findRoomUnder, openEmployeeCard]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.25, Math.min(3, zoom * factor));
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rulerOffset = prefs.showRulers ? 24 : 0;
    const mx = e.clientX - rect.left - rulerOffset;
    const my = e.clientY - rect.top - rulerOffset;
    setPan({
      x: mx - ((mx - pan.x) / zoom) * nextZoom,
      y: my - ((my - pan.y) / zoom) * nextZoom,
    });
    setZoom(nextZoom);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (contextMenu) setContextMenu(null);
    const world = clientToWorld(e.clientX, e.clientY);

    if (e.button === 1 || tool === 'pan') {
      e.preventDefault();
      setDragState({
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorldX: world.x,
        startWorldY: world.y,
        origPanX: pan.x,
        origPanY: pan.y,
        origObjects: new Map(),
        moved: false,
      });
      return;
    }

    if ((tool === 'wall' || tool === 'partition') && e.button === 0 && currentFloor) {
      const sx = snap(world.x);
      const sy = snap(world.y);
      if (!wallStart) {
        setWallStart({ x: sx, y: sy });
      } else {
        const len = Math.hypot(sx - wallStart.x, sy - wallStart.y);
        if (len >= 12) {
          const newWall: PlanObject = {
            id: uid('wall'),
            floorId: currentFloor.id,
            kind: tool,
            layer: 'walls',
            label: tool === 'wall' ? 'Стена' : 'Перегородка',
            x: wallStart.x,
            y: wallStart.y,
            x2: sx,
            y2: sy,
            width: Math.round(len),
            height: tool === 'wall' ? 12 : 6,
            thickness: tool === 'wall' ? 12 : 6,
            rotation: 0,
            color: tool === 'wall' ? '#64748b' : '#475569',
            zIndex: 10,
          };
          commitFloorObjects(tool === 'wall' ? 'Добавлена стена' : 'Добавлена перегородка', [
            ...floorObjects,
            newWall,
          ]);
          setSelectedIds([newWall.id]);
        }
        setWallStart(null);
      }
      return;
    }

    if (e.button === 0) {
      setSelectedIds([]);
    }
  };

  const addObjectAtCenter = (item: PaletteItem, customX?: number, customY?: number) => {
    if (!currentFloor) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const cx = customX ?? (rect ? (rect.width / 2 - pan.x) / zoom : 400);
    const cy = customY ?? (rect ? (rect.height / 2 - pan.y) / zoom : 300);
    const x = snap(cx - item.width / 2);
    const y = snap(cy - item.height / 2);

    const newObj: PlanObject = {
      id: uid('obj'),
      floorId: currentFloor.id,
      kind: item.kind,
      layer: item.layer,
      label: item.label,
      x,
      y,
      width: item.width,
      height: item.height,
      x2: item.kind === 'wall' || item.kind === 'partition' ? x + item.width : undefined,
      y2: item.kind === 'wall' || item.kind === 'partition' ? y : undefined,
      thickness: item.thickness,
      rotation: 0,
      color: item.color,
      fillColor: item.fillColor,
      roomCategory: item.roomCategory,
      areaSqm: item.kind === 'room' ? Math.round((item.width * item.height) / 1000) : undefined,
      swingDirection: item.kind === 'door' ? 'left-in' : undefined,
      genderHint: item.genderHint,
      code:
        item.kind === 'room'
          ? String(100 + floorObjects.filter((o) => o.kind === 'room').length + 1)
          : item.kind === 'free_workplace' || item.kind === 'temp_workplace'
          ? `РМ-${floorObjects.filter((o) => o.layer === 'employees').length + 1}`
          : undefined,
      workplaceCode:
        item.kind === 'free_workplace' || item.kind === 'temp_workplace'
          ? `РМ-${floorObjects.filter((o) => o.layer === 'employees').length + 1}`
          : undefined,
      zIndex: item.kind === 'room' ? 1 : item.layer === 'employees' ? 30 : item.layer === 'walls' ? 10 : 18,
    };

    commitFloorObjects(`Добавлен элемент: ${item.label}`, [...floorObjects, newObj]);
    setSelectedIds([newObj.id]);
    setTool('select');
  };

  const placeEmployeeOnPlan = (emp: Employee, x?: number, y?: number) => {
    if (!currentFloor) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const cx = x ?? (rect ? (rect.width / 2 - pan.x) / zoom : 420);
    const cy = y ?? (rect ? (rect.height / 2 - pan.y) / zoom : 280);
    const existingCard = floorObjects.find((o) => o.kind === 'employee_card' && o.employeeId === emp.id);
    const room = findRoomUnder(floorObjects, cx, cy);

    if (existingCard) {
      const next = floorObjects.map((o) =>
        o.id === existingCard.id
          ? { ...o, x: snap(cx - o.width / 2), y: snap(cy - o.height / 2), roomId: room?.roomId ?? o.roomId }
          : o
      );
      commitFloorObjects(`Перемещён сотрудник: ${SHORT_NAME(emp)}`, next);
      setSelectedIds([existingCard.id]);
      notify(`${SHORT_NAME(emp)} перемещён на новое место`, 'info');
      return;
    }

    const card: PlanObject = {
      id: uid('empcard'),
      floorId: currentFloor.id,
      kind: 'employee_card',
      layer: 'employees',
      label: SHORT_NAME(emp),
      x: snap(cx - 68),
      y: snap(cy - 29),
      width: 136,
      height: 58,
      rotation: 0,
      employeeId: emp.id,
      roomId: room?.roomId ?? emp.roomId,
      workplaceCode: emp.workplaceCode || `РМ-${Math.floor(100 + Math.random() * 899)}`,
      genderHint: emp.gender,
      zIndex: 30,
    };
    commitFloorObjects(`Размещён сотрудник: ${SHORT_NAME(emp)}`, [...floorObjects, card]);
    setSelectedIds([card.id]);
  };

  const patchSelected = (ids: string[], patch: Partial<PlanObject>, label: string) => {
    const next = floorObjects.map((o) => (ids.includes(o.id) ? { ...o, ...patch } : o));
    commitFloorObjects(label, next);
  };

  const duplicateSelected = () => {
    if (!currentFloor || selectedIds.length === 0) return;
    const copies = floorObjects
      .filter((o) => selectedIds.includes(o.id))
      .map((o) => ({
        ...o,
        id: uid('obj'),
        x: o.x + 24,
        y: o.y + 24,
        x2: o.x2 !== undefined ? o.x2 + 24 : undefined,
        y2: o.y2 !== undefined ? o.y2 + 24 : undefined,
        locked: false,
        zIndex: o.zIndex + 1,
      }));
    commitFloorObjects('Дублирование объектов', [...floorObjects, ...copies]);
    setSelectedIds(copies.map((c) => c.id));
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    commitFloorObjects(
      'Удаление объектов',
      floorObjects.filter((o) => !selectedIds.includes(o.id))
    );
    setSelectedIds([]);
  };

  const bringFront = () => {
    const maxZ = floorObjects.reduce((m, o) => Math.max(m, o.zIndex), 0);
    patchSelected(selectedIds, { zIndex: maxZ + 1 }, 'На передний план');
  };

  const sendBack = () => {
    const minZ = floorObjects.reduce((m, o) => Math.min(m, o.zIndex), 0);
    patchSelected(selectedIds, { zIndex: minZ - 1 }, 'На задний план');
  };

  const groupSelected = () => {
    const gid = uid('grp');
    patchSelected(selectedIds, { groupId: gid }, 'Группировка объектов');
  };

  const ungroupSelected = () => {
    patchSelected(selectedIds, { groupId: null }, 'Разгруппировка объектов');
  };

  const alignSelected = (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => {
    if (selectedObjects.length < 2) return;
    const minX = Math.min(...selectedObjects.map((o) => o.x));
    const maxX = Math.max(...selectedObjects.map((o) => o.x + o.width));
    const minY = Math.min(...selectedObjects.map((o) => o.y));
    const maxY = Math.max(...selectedObjects.map((o) => o.y + o.height));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const next = floorObjects.map((o) => {
      if (!selectedIds.includes(o.id) || o.locked) return o;
      if (mode === 'left') return { ...o, x: minX };
      if (mode === 'right') return { ...o, x: maxX - o.width };
      if (mode === 'centerX') return { ...o, x: midX - o.width / 2 };
      if (mode === 'top') return { ...o, y: minY };
      if (mode === 'bottom') return { ...o, y: maxY - o.height };
      return { ...o, y: midY - o.height / 2 };
    });
    commitFloorObjects('Выравнивание объектов', next);
  };

  const mergeSelectedRooms = () => {
    const rooms = selectedObjects.filter((o) => o.kind === 'room');
    if (rooms.length !== 2) return;
    const [a, b] = rooms;
    const minX = Math.min(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxX = Math.max(a.x + a.width, b.x + b.width);
    const maxY = Math.max(a.y + a.height, b.y + b.height);
    const merged: PlanObject = {
      ...a,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      label: `${a.label} + ${b.label}`,
      areaSqm: (a.areaSqm ?? 20) + (b.areaSqm ?? 20),
    };
    const next = floorObjects.filter((o) => o.id !== a.id && o.id !== b.id).concat(merged);
    commitFloorObjects('Объединение помещений', next);
    setSelectedIds([merged.id]);
    notify('Помещения объединены', 'success');
  };

  const splitSelectedRoom = () => {
    const room = selectedObjects.find((o) => o.kind === 'room');
    if (!room || room.width < 80) return;
    const halfW = snap(room.width / 2);
    const halfArea = Math.max(1, Math.round((room.areaSqm ?? 30) / 2));
    const left: PlanObject = { ...room, width: halfW, areaSqm: halfArea };
    const right: PlanObject = {
      ...room,
      id: uid('room'),
      x: room.x + halfW,
      width: room.width - halfW,
      label: `${room.label} (часть 2)`,
      code: room.code ? `${room.code}Б` : undefined,
      areaSqm: halfArea,
    };
    const next = floorObjects.filter((o) => o.id !== room.id).concat(left, right);
    commitFloorObjects('Разделение помещения', next);
    setSelectedIds([left.id, right.id]);
    notify('Помещение разделено на два', 'success');
  };

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentFloor) return;
    const reader = new FileReader();
    reader.onload = () => {
      upsertLocation({
        ...currentFloor,
        backgroundImage: String(reader.result),
        backgroundOpacity: 0.35,
      });
      notify('Схема этажа загружена как подложка', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExport = async (fmt: 'png' | 'jpg' | 'svg' | 'pdf' | 'print') => {
    setExportOpen(false);
    if (fmt === 'print') {
      window.print();
      return;
    }
    if (!svgRef.current || !currentFloor) return;
    const fname = `PlanPro_${currentFloor.name.replace(/\s+/g, '_')}`;
    try {
      let res;
      if (fmt === 'svg') res = await exportSvgString(svgRef.current, fname);
      else if (fmt === 'png') res = await exportSvgAsRaster(svgRef.current, fname, 'png');
      else if (fmt === 'jpg') res = await exportSvgAsRaster(svgRef.current, fname, 'jpeg');
      else if (fmt === 'pdf')
        res = await exportSvgAsPdf(svgRef.current, fname, `План помещения: ${currentFloor.name}`);
      if (res?.method === 'native' && res.path) {
        notify(`Файл сохранён: ${res.path}`, 'success');
      } else {
        notify(`Экспортировано в ${fmt.toUpperCase()}`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось выполнить экспорт плана', 'error');
    }
  };

  const floorVariants = useMemo(
    () => data.planVariants.filter((v) => v.floorId === currentFloor?.id),
    [data.planVariants, currentFloor?.id]
  );
  const comparedVariant = compareVariantId
    ? floorVariants.find((v) => v.id === compareVariantId)
    : undefined;

  const filteredPalette = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return q ? PALETTE_ITEMS.filter((i) => i.label.toLowerCase().includes(q)) : PALETTE_ITEMS;
  }, [paletteSearch]);

  const filteredEmps = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return data.employees
      .filter((e) => !e.archived && e.status !== 'vacant')
      .filter(
        (e) =>
          !q ||
          FULL_NAME(e).toLowerCase().includes(q) ||
          e.staffNumber.toLowerCase().includes(q) ||
          e.position.toLowerCase().includes(q)
      );
  }, [data.employees, paletteSearch]);

  const placedEmpIds = useMemo(
    () =>
      new Set(
        floorObjects.filter((o) => o.kind === 'employee_card' && o.employeeId).map((o) => o.employeeId!)
      ),
    [floorObjects]
  );

  // Drop from sidebar palette or employee list onto canvas
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const world = clientToWorld(e.clientX, e.clientY);
    const empId = e.dataTransfer.getData('planpro/emp');
    if (empId) {
      const emp = empById.get(empId);
      if (emp) placeEmployeeOnPlan(emp, world.x, world.y);
      return;
    }
    const itemIdx = e.dataTransfer.getData('planpro/palette');
    if (itemIdx !== '') {
      const item = PALETTE_ITEMS[Number(itemIdx)];
      if (item) addObjectAtCenter(item, world.x, world.y);
    }
  };

  // Floor stats for legend / occupancy
  const occupancyStats = useMemo(() => {
    const occupied = floorObjects.filter((o) => o.kind === 'employee_card').length;
    const free = floorObjects.filter((o) => o.kind === 'free_workplace').length;
    const temp = floorObjects.filter((o) => o.kind === 'temp_workplace').length;
    return { occupied, free, temp };
  }, [floorObjects]);

  const renderPlanObject = (obj: PlanObject) => {
    if (!prefs.visibleLayers[obj.layer]) return null;
    const isSel = selectedIds.includes(obj.id);
    const isHl = obj.kind === 'employee_card' && obj.employeeId && obj.employeeId === highlightEmployeeId;

    const startDrag = (e: React.PointerEvent, type: DragState['type'], targetId?: string) => {
      if (tool === 'wall' || tool === 'partition') return;
      e.stopPropagation();
      if (e.button === 1 || tool === 'pan') {
        setDragState({
          type: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startWorldX: 0,
          startWorldY: 0,
          origPanX: pan.x,
          origPanY: pan.y,
          origObjects: new Map(),
          moved: false,
        });
        return;
      }
      if (e.button === 2) {
        if (!selectedIds.includes(obj.id)) setSelectedIds([obj.id]);
        return;
      }

      let nextSel = selectedIds;
      if (e.shiftKey) {
        nextSel = selectedIds.includes(obj.id)
          ? selectedIds.filter((id) => id !== obj.id)
          : [...selectedIds, obj.id];
      } else if (!selectedIds.includes(obj.id)) {
        if (obj.groupId) {
          nextSel = floorObjects.filter((o) => o.groupId === obj.groupId).map((o) => o.id);
        } else {
          nextSel = [obj.id];
        }
      }
      setSelectedIds(nextSel);

      const world = clientToWorld(e.clientX, e.clientY);
      const origMap = new Map<string, PlanObject>();
      floorObjects.forEach((o) => {
        if (nextSel.includes(o.id) || o.id === targetId) origMap.set(o.id, { ...o });
      });
      setDragState({
        type,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorldX: world.x,
        startWorldY: world.y,
        origPanX: pan.x,
        origPanY: pan.y,
        origObjects: origMap,
        targetId: targetId ?? obj.id,
        moved: false,
      });
    };

    const onContext = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!selectedIds.includes(obj.id)) setSelectedIds([obj.id]);
      setContextMenu({ x: e.clientX, y: e.clientY, targetId: obj.id });
    };

    // Wall / Partition line element
    if (obj.kind === 'wall' || obj.kind === 'partition') {
      const x2 = obj.x2 ?? obj.x + obj.width;
      const y2 = obj.y2 ?? obj.y;
      const thickness = obj.thickness ?? (obj.kind === 'wall' ? 12 : 6);
      const len = Math.round(Math.hypot(x2 - obj.x, y2 - obj.y));
      const mx = (obj.x + x2) / 2;
      const my = (obj.y + y2) / 2;
      return (
        <g key={obj.id} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: obj.locked ? 'not-allowed' : 'move' }}>
          {/* Wide invisible hit stroke */}
          <line x1={obj.x} y1={obj.y} x2={x2} y2={y2} stroke="transparent" strokeWidth={Math.max(18, thickness + 8)} />
          <line
            x1={obj.x}
            y1={obj.y}
            x2={x2}
            y2={y2}
            stroke={isSel ? '#60a5fa' : obj.color ?? (obj.kind === 'wall' ? '#64748b' : '#475569')}
            strokeWidth={thickness}
            strokeLinecap="square"
          />
          {prefs.showDimensions && isSel && (
            <text
              x={mx}
              y={my - thickness - 6}
              textAnchor="middle"
              fill="#93c5fd"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {(len / 20).toFixed(1)} м
            </text>
          )}
          {isSel && !obj.locked && (
            <>
              <circle
                cx={obj.x}
                cy={obj.y}
                r={7}
                fill={isLight ? '#ffffff' : '#0e1116'}
                stroke={isLight ? '#2563eb' : '#60a5fa'}
                strokeWidth={2}
                style={{ cursor: 'crosshair' }}
                onPointerDown={(e) => startDrag(e, 'wall-p1', obj.id)}
              />
              <circle
                cx={x2}
                cy={y2}
                r={7}
                fill={isLight ? '#ffffff' : '#0e1116'}
                stroke={isLight ? '#2563eb' : '#60a5fa'}
                strokeWidth={2}
                style={{ cursor: 'crosshair' }}
                onPointerDown={(e) => startDrag(e, 'wall-p2', obj.id)}
              />
            </>
          )}
        </g>
      );
    }

    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    const transform = obj.rotation ? `rotate(${obj.rotation} ${cx} ${cy})` : undefined;

    // Room zone
    if (obj.kind === 'room') {
      const catLabel = ROOM_CATEGORY_LABELS[obj.roomCategory ?? 'office'];
      const area = obj.areaSqm ?? Math.round((obj.width * obj.height) / 1000);
      const lightRoomFills: Record<string, string> = {
        office: '#e8f0fe',
        meeting: '#ecfdf5',
        server: '#f3e8ff',
        corridor: '#e9edf3',
        storage: '#fef3c7',
        tech: '#f1f5f9',
      };
      const roomFill = isLight
        ? lightRoomFills[obj.roomCategory ?? 'office'] ?? '#eef2f7'
        : obj.fillColor ?? '#1b283d';
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: obj.locked ? 'not-allowed' : 'move' }}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            fill={roomFill}
            fillOpacity={obj.opacity ?? 0.92}
            stroke={isSel ? (isLight ? '#2563eb' : '#60a5fa') : isLight ? '#b6c4d6' : '#2d3b52'}
            strokeWidth={isSel ? 2 : 1}
          />
          <text
            x={obj.x + 12}
            y={obj.y + 22}
            fill={isLight ? '#0f172a' : '#cbd5e1'}
            fontSize="12"
            fontWeight="600"
            style={{ pointerEvents: 'none' }}
          >
            {obj.code ? `${obj.code} · ` : ''}
            {obj.label}
          </text>
          <text
            x={obj.x + 12}
            y={obj.y + 38}
            fill={isLight ? '#475569' : '#64748b'}
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            style={{ pointerEvents: 'none' }}
          >
            {catLabel} · {area} м²
          </text>
          {prefs.showDimensions && isSel && (
            <text
              x={obj.x + obj.width / 2}
              y={obj.y - 6}
              textAnchor="middle"
              fill={isLight ? '#2563eb' : '#93c5fd'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {(obj.width / 20).toFixed(1)} × {(obj.height / 20).toFixed(1)} м
            </text>
          )}
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Door with swing arc
    if (obj.kind === 'door') {
      const r = obj.width;
      const dir = obj.swingDirection ?? 'left-in';
      const arcFlipX = dir.startsWith('right') ? -1 : 1;
      const arcFlipY = dir.endsWith('out') ? -1 : 1;
      const hingeX = arcFlipX === 1 ? obj.x : obj.x + obj.width;
      const hingeY = obj.y + obj.height / 2;
      const leafEndX = hingeX;
      const leafEndY = hingeY + r * arcFlipY;
      const arcEndX = hingeX + r * arcFlipX;
      const arcEndY = hingeY;
      const sweep = arcFlipX * arcFlipY > 0 ? 0 : 1;

      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            fill={isLight ? '#f3f6fa' : '#0e1116'}
            stroke={isSel ? '#2563eb' : isLight ? '#64748b' : '#475569'}
            strokeWidth={1}
          />
          <line x1={hingeX} y1={hingeY} x2={leafEndX} y2={leafEndY} stroke={isLight ? '#2563eb' : '#93c5fd'} strokeWidth={2.5} />
          <path
            d={`M ${leafEndX} ${leafEndY} A ${r} ${r} 0 0 ${sweep} ${arcEndX} ${arcEndY}`}
            fill="none"
            stroke={isLight ? '#3b82f6' : '#60a5fa'}
            strokeWidth={1.2}
            strokeDasharray="4 3"
            opacity={0.75}
          />
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Window
    if (obj.kind === 'window') {
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            fill={isLight ? '#bae6fd' : '#0f2538'}
            stroke={isSel ? '#2563eb' : isLight ? '#0284c7' : '#38bdf8'}
            strokeWidth={1.5}
          />
          <line x1={obj.x} y1={obj.y + obj.height / 2} x2={obj.x + obj.width} y2={obj.y + obj.height / 2} stroke={isLight ? '#0369a1' : '#7dd3fc'} strokeWidth={1.5} />
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Compact Employee Card on Plan (TZ §5.3)
    if (obj.kind === 'employee_card') {
      const emp = obj.employeeId ? empById.get(obj.employeeId) : undefined;
      const g = emp?.gender ?? obj.genderHint ?? 'unspecified';
      const accent = g === 'female' ? '#ec4899' : g === 'male' ? '#38bdf8' : '#94a3b8';
      const name = emp ? SHORT_NAME(emp) : obj.label;
      const role = emp?.position ?? 'Сотрудник';
      const sn = emp?.staffNumber ?? obj.code ?? '';
      const hasConflict = Boolean(obj.workplaceCode && duplicateSeatCodes.has(obj.workplaceCode.trim()));

      return (
        <g
          key={obj.id}
          transform={transform}
          onPointerDown={(e) => startDrag(e, 'move')}
          onContextMenu={onContext}
          style={{ cursor: obj.locked ? 'not-allowed' : 'pointer' }}
        >
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            rx={6}
            fill={
              prefs.showOccupancy
                ? isLight
                  ? '#ecfdf5'
                  : '#162d24'
                : isLight
                ? '#ffffff'
                : '#18202c'
            }
            stroke={hasConflict ? '#f59e0b' : isHl ? '#fbbf24' : isSel ? (isLight ? '#2563eb' : '#60a5fa') : isLight ? '#cbd5e1' : '#334057'}
            strokeWidth={isHl || hasConflict ? 2.5 : isSel ? 2 : 1.2}
          />
          {/* Subtle gender strip on top */}
          <rect x={obj.x + 1} y={obj.y + 1} width={obj.width - 2} height={3} rx={2} fill={accent} />
          <text
            x={obj.x + 10}
            y={obj.y + 21}
            fill={isLight ? '#0f172a' : '#f1f5f9'}
            fontSize="11.5"
            fontWeight="600"
            style={{ pointerEvents: 'none' }}
          >
            {name.length > 17 ? name.slice(0, 16) + '…' : name}
          </text>
          <text
            x={obj.x + 10}
            y={obj.y + 35}
            fill={isLight ? '#475569' : '#94a3b8'}
            fontSize="9.5"
            style={{ pointerEvents: 'none' }}
          >
            {role.length > 20 ? role.slice(0, 19) + '…' : role}
          </text>
          <text
            x={obj.x + 10}
            y={obj.y + 49}
            fill="#64748b"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
            style={{ pointerEvents: 'none' }}
          >
            {sn} {g === 'male' ? '· М' : g === 'female' ? '· Ж' : ''}
            {hasConflict ? ' !' : ''}
          </text>
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Free or Temporary Workplace
    if (obj.kind === 'free_workplace' || obj.kind === 'temp_workplace') {
      const isFree = obj.kind === 'free_workplace';
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            rx={6}
            fill={
              prefs.showOccupancy && isFree
                ? isLight
                  ? '#dcfce7'
                  : '#132a1e'
                : isLight
                ? isFree
                  ? '#f0fdf4'
                  : '#fffbeb'
                : '#131922'
            }
            stroke={isSel ? '#2563eb' : isFree ? '#16a34a' : '#d97706'}
            strokeWidth={1.4}
            strokeDasharray="5 3"
          />
          <text x={obj.x + obj.width / 2} y={obj.y + obj.height / 2 - 4} textAnchor="middle" fill={isLight ? (isFree ? '#166534' : '#92400e') : isFree ? '#86efac' : '#fcd34d'} fontSize="10.5" fontWeight="600" style={{ pointerEvents: 'none' }}>
            {obj.label}
          </text>
          <text x={obj.x + obj.width / 2} y={obj.y + obj.height / 2 + 12} textAnchor="middle" fill={isLight ? '#475569' : '#64748b'} fontSize="9.5" fontFamily="JetBrains Mono, monospace" style={{ pointerEvents: 'none' }}>
            {obj.workplaceCode || obj.code || ''}
          </text>
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Stairs
    if (obj.kind === 'stairs') {
      const steps = 8;
      const stepW = obj.width / steps;
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect x={obj.x} y={obj.y} width={obj.width} height={obj.height} fill={isLight ? '#e2e8f0' : '#18202c'} stroke={isSel ? '#2563eb' : isLight ? '#64748b' : '#475569'} strokeWidth={1.5} />
          {Array.from({ length: steps - 1 }).map((_, idx) => (
            <line
              key={idx}
              x1={obj.x + (idx + 1) * stepW}
              y1={obj.y}
              x2={obj.x + (idx + 1) * stepW}
              y2={obj.y + obj.height}
              stroke={isLight ? '#94a3b8' : '#475569'}
              strokeWidth={1}
            />
          ))}
          <line x1={obj.x + 12} y1={cy} x2={obj.x + obj.width - 12} y2={cy} stroke={isLight ? '#475569' : '#94a3b8'} strokeWidth={1.5} />
          <text x={cx} y={obj.y + 14} textAnchor="middle" fill={isLight ? '#334155' : '#94a3b8'} fontSize="9.5" style={{ pointerEvents: 'none' }}>
            {obj.label}
          </text>
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Column
    if (obj.kind === 'column') {
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect x={obj.x} y={obj.y} width={obj.width} height={obj.height} fill={isLight ? '#94a3b8' : '#475569'} stroke={isSel ? '#2563eb' : isLight ? '#475569' : '#94a3b8'} strokeWidth={1.5} />
          <line x1={obj.x} y1={obj.y} x2={obj.x + obj.width} y2={obj.y + obj.height} stroke={isLight ? '#334155' : '#1e293b'} strokeWidth={1} />
          <line x1={obj.x + obj.width} y1={obj.y} x2={obj.x} y2={obj.y + obj.height} stroke={isLight ? '#334155' : '#1e293b'} strokeWidth={1} />
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Entrance or Opening
    if (obj.kind === 'entrance' || obj.kind === 'opening') {
      const isEnt = obj.kind === 'entrance';
      return (
        <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: 'move' }}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            fill={isEnt ? (isLight ? '#dcfce7' : '#1d3a2c') : isLight ? '#f8fafc' : '#0e1116'}
            stroke={isSel ? '#2563eb' : isEnt ? '#16a34a' : '#64748b'}
            strokeWidth={1.5}
            strokeDasharray={isEnt ? undefined : '4 3'}
          />
          <text x={cx} y={cy + 3} textAnchor="middle" fill={isEnt ? (isLight ? '#166534' : '#86efac') : isLight ? '#334155' : '#94a3b8'} fontSize="10" style={{ pointerEvents: 'none' }}>
            {obj.label}
          </text>
          {isSel && !obj.locked && renderHandles(obj, startDrag)}
        </g>
      );
    }

    // Furniture & Equipment generic clean CAD symbol
    const fillMap: Partial<Record<PlanObjectKind, string>> = isLight
      ? {
          desk: '#ffffff',
          chair: '#e2e8f0',
          cabinet: '#e2e8f0',
          rack: '#e2e8f0',
          pedestal: '#e5e7eb',
          computer: '#e0f2fe',
          monitor: '#bae6fd',
          printer: '#f3e8ff',
          mfp: '#ede9fe',
          server_rack: '#f3e8ff',
          phone: '#ccfbf1',
          other_equipment: '#e2e8f0',
        }
      : {
          desk: '#232c3b',
          chair: '#1e2633',
          cabinet: '#262f3f',
          rack: '#232b38',
          pedestal: '#252d3c',
          computer: '#1a2738',
          monitor: '#0f1e30',
          printer: '#2a2433',
          mfp: '#2d2538',
          server_rack: '#2f1f3d',
          phone: '#1e2b2b',
          other_equipment: '#242933',
        };
    const strokeMap: Partial<Record<PlanObjectKind, string>> = {
      server_rack: '#a855f7',
      printer: '#c084fc',
      mfp: '#c084fc',
      monitor: '#38bdf8',
      computer: '#38bdf8',
    };
    return (
      <g key={obj.id} transform={transform} onPointerDown={(e) => startDrag(e, 'move')} onContextMenu={onContext} style={{ cursor: obj.locked ? 'not-allowed' : 'move' }}>
        <rect
          x={obj.x}
          y={obj.y}
          width={obj.width}
          height={obj.height}
          rx={obj.kind === 'chair' ? obj.width / 2 : 3}
          fill={fillMap[obj.kind] ?? (isLight ? '#f1f5f9' : '#222a38')}
          stroke={isSel ? '#2563eb' : strokeMap[obj.kind] ?? (isLight ? '#94a3b8' : '#475569')}
          strokeWidth={isSel ? 2 : 1.2}
        />
        {obj.width >= 38 && (
          <text
            x={cx}
            y={cy + 3.5}
            textAnchor="middle"
            fill={isLight ? '#1e293b' : '#cbd5e1'}
            fontSize="9.5"
            style={{ pointerEvents: 'none' }}
          >
            {obj.label.length > 15 ? obj.label.slice(0, 14) + '…' : obj.label}
          </text>
        )}
        {isSel && !obj.locked && renderHandles(obj, startDrag)}
      </g>
    );
  };

  if (!currentFloor) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#94a3b8]">
        Нет доступных этажей. Создайте здание и этаж в разделе «Офисы и локации».
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0e1116]">
      {/* Editor Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#252e3f] bg-[#141922] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Floor switcher */}
          <select
            value={currentFloor.id}
            onChange={(e) => {
              setSelectedFloorId(e.target.value);
              setSelectedIds([]);
            }}
            className="h-8 rounded-md border border-[#252e3f] bg-[#0e1116] px-2.5 text-xs font-medium text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
          >
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <div className="mx-1 h-5 w-px bg-[#252e3f]" />

          {/* Tool mode buttons */}
          <ToolBtn active={tool === 'select'} onClick={() => { setTool('select'); setWallStart(null); }} title="Выбор и перемещение">
            <MousePointer2 className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn active={tool === 'pan'} onClick={() => { setTool('pan'); setWallStart(null); }} title="Перемещение холста">
            <Hand className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn active={tool === 'wall'} onClick={() => { setTool('wall'); setWallStart(null); notify('Кликните две точки на плане для создания стены', 'info'); }} title="Нарисовать стену (2 клика)">
            <Minus className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Стена</span>
          </ToolBtn>
          <ToolBtn active={tool === 'partition'} onClick={() => { setTool('partition'); setWallStart(null); notify('Кликните две точки для перегородки', 'info'); }} title="Нарисовать перегородку">
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Перег.</span>
          </ToolBtn>

          <div className="mx-1 h-5 w-px bg-[#252e3f]" />

          {/* View toggles */}
          <ToolBtn active={prefs.showGrid} onClick={() => updateEditorPrefs({ showGrid: !prefs.showGrid })} title="Сетка">
            <Grid3x3 className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn active={prefs.snapToGrid} onClick={() => updateEditorPrefs({ snapToGrid: !prefs.snapToGrid })} title="Привязка к сетке">
            <Magnet className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn active={prefs.showRulers} onClick={() => updateEditorPrefs({ showRulers: !prefs.showRulers })} title="Линейки">
            <Ruler className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn active={prefs.showOccupancy} onClick={() => updateEditorPrefs({ showOccupancy: !prefs.showOccupancy })} title="Режим контроля занятости">
            <Users className="h-3.5 w-3.5" />
          </ToolBtn>

          {/* Layers popover */}
          <div className="relative">
            <ToolBtn active={layersOpen} onClick={() => setLayersOpen((v) => !v)} title="Слои">
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Слои</span>
            </ToolBtn>
            {layersOpen && (
              <div className="absolute left-0 top-9 z-40 w-56 rounded-lg border border-[#334057] bg-[#171d27] p-2 shadow-xl">
                <div className="mb-1.5 px-1.5 text-[11px] font-medium text-[#64748b]">Видимые слои</div>
                {(Object.keys(LAYER_LABELS) as PlanLayerId[]).map((lid) => (
                  <label
                    key={lid}
                    className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#252e3f]"
                  >
                    <span>{LAYER_LABELS[lid]}</span>
                    <input
                      type="checkbox"
                      checked={prefs.visibleLayers[lid]}
                      onChange={() =>
                        updateEditorPrefs({
                          visibleLayers: {
                            ...prefs.visibleLayers,
                            [lid]: !prefs.visibleLayers[lid],
                          },
                        })
                      }
                      className="accent-[#3b82f6]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          <ToolBtn onClick={() => bgInputRef.current?.click()} title="Загрузить изображение-подложку этажа">
            <ImageIcon className="h-3.5 w-3.5" />
          </ToolBtn>
          <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={handleUploadBg} />
        </div>

        {/* Right Toolbar Actions */}
        <div className="flex items-center gap-1.5">
          {duplicateSeatCodes.size > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-amber-300 bg-amber-500/10"
              title={`Конфликт рабочих мест: ${Array.from(duplicateSeatCodes).join(', ')}`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Конфликт: {duplicateSeatCodes.size}
            </span>
          )}

          {/* Variants */}
          <ToolBtn active={variantsOpen} onClick={() => setVariantsOpen(true)} title="Варианты и сравнение планов">
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Варианты ({floorVariants.length})</span>
          </ToolBtn>

          {/* Zoom controls */}
          <div className="flex items-center rounded-md border border-[#252e3f] bg-[#0e1116]">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.25, z / 1.15))} className="px-2 py-1 text-[#94a3b8] hover:text-white" title="Уменьшить">
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => { setZoom(1); setPan({ x: 30, y: 20 }); }}
              className="px-2 py-1 font-mono text-[11px] tabular-nums text-[#cbd5e1] hover:text-white"
              title="Сбросить масштаб до 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.min(3, z * 1.15))} className="px-2 py-1 text-[#94a3b8] hover:text-white" title="Увеличить">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <ToolBtn onClick={fitToScreen} title="Вписать план в экран">
            <Maximize2 className="h-3.5 w-3.5" />
          </ToolBtn>

          {/* Export dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#3b82f6] px-3 text-xs font-medium text-white transition-colors hover:bg-[#2563eb]"
            >
              <Download className="h-3.5 w-3.5" />
              Экспорт
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-[#334057] bg-[#171d27] py-1 shadow-xl">
                {(['png', 'jpg', 'svg', 'pdf'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => void handleExport(fmt)}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white"
                  >
                    <span>Сохранить {fmt.toUpperCase()}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-[#252e3f]" />
                <button
                  type="button"
                  onClick={() => void handleExport('print')}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Печать плана
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 3-pane workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Palette */}
        <aside className="no-print flex w-60 shrink-0 flex-col border-r border-[#252e3f] bg-[#141922]">
          <div className="flex border-b border-[#252e3f]">
            <button
              type="button"
              onClick={() => setPaletteTab('elements')}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                paletteTab === 'elements'
                  ? 'border-b-2 border-[#3b82f6] text-white'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              Объекты
            </button>
            <button
              type="button"
              onClick={() => setPaletteTab('employees')}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                paletteTab === 'employees'
                  ? 'border-b-2 border-[#3b82f6] text-white'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              Сотрудники
            </button>
          </div>

          <div className="p-2.5 border-b border-[#252e3f]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748b]" />
              <input
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder={paletteTab === 'elements' ? 'Поиск элемента...' : 'Поиск сотрудника...'}
                className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] py-1.5 pl-8 pr-2 text-xs text-[#e6eaf0] placeholder-[#64748b] outline-none focus:border-[#3b82f6]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
            {paletteTab === 'elements' ? (
              PALETTE_GROUPS.map((group) => {
                const items = filteredPalette.filter((i) => i.group === group.id);
                if (items.length === 0) return null;
                return (
                  <div key={group.id}>
                    <div className="mb-1.5 px-1 text-[11px] font-medium text-[#64748b]">
                      {group.label}
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {items.map((item) => {
                        const globalIdx = PALETTE_ITEMS.indexOf(item);
                        return (
                          <button
                            key={`${item.kind}-${item.label}`}
                            type="button"
                            draggable
                            onDragStart={(e) => e.dataTransfer.setData('planpro/palette', String(globalIdx))}
                            onClick={() => addObjectAtCenter(item)}
                            className="flex items-center justify-between rounded-md border border-transparent bg-[#1a212e] px-2.5 py-1.5 text-left text-xs text-[#cbd5e1] transition-colors hover:border-[#334057] hover:bg-[#212a3a] hover:text-white"
                          >
                            <span className="truncate">{item.label}</span>
                            <Plus className="h-3 w-3 shrink-0 text-[#64748b]" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="space-y-1">
                <div className="px-1 pb-1 text-[11px] text-[#64748b]">
                  Перетащите на план или нажмите для размещения
                </div>
                {filteredEmps.map((emp) => {
                  const placed = placedEmpIds.has(emp.id);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('planpro/emp', emp.id)}
                      onClick={() => placeEmployeeOnPlan(emp)}
                      className="flex w-full items-center justify-between gap-2 rounded-md border border-transparent bg-[#1a212e] px-2.5 py-2 text-left transition-colors hover:border-[#334057] hover:bg-[#212a3a]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[#e6eaf0]">{SHORT_NAME(emp)}</div>
                        <div className="truncate text-[10.5px] text-[#94a3b8]">
                          <span className="font-mono">{emp.staffNumber}</span> · {emp.position}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-medium ${
                          placed ? 'text-emerald-400' : 'text-[#64748b]'
                        }`}
                      >
                        {placed ? 'На плане' : '+'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Central Canvas */}
        <div
          ref={containerRef}
          className="relative flex-1 overflow-hidden bg-[#0e1116]"
          onWheel={handleWheel}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, targetId: null });
          }}
          onPointerMove={(e) => {
            const w = clientToWorld(e.clientX, e.clientY);
            setCursorWorld({ x: Math.round(w.x), y: Math.round(w.y) });
          }}
        >
          {/* Rulers */}
          {prefs.showRulers && (
            <>
              <div className="no-print pointer-events-none absolute left-6 right-0 top-0 z-10 h-6 overflow-hidden border-b border-[#252e3f] bg-[#141922] font-mono text-[9px] text-[#64748b]">
                {Array.from({ length: 18 }).map((_, i) => {
                  const wx = i * 100;
                  const sx = wx * zoom + pan.x;
                  if (sx < -40 || sx > 2200) return null;
                  return (
                    <div key={i} className="absolute top-0 flex h-full flex-col justify-between pl-1" style={{ left: sx }}>
                      <span className="pt-0.5 tabular-nums">{wx}</span>
                      <div className="h-1.5 w-px bg-[#475569]" />
                    </div>
                  );
                })}
              </div>
              <div className="no-print pointer-events-none absolute bottom-0 left-0 top-6 z-10 w-6 overflow-hidden border-r border-[#252e3f] bg-[#141922] font-mono text-[9px] text-[#64748b]">
                {Array.from({ length: 14 }).map((_, i) => {
                  const wy = i * 100;
                  const sy = wy * zoom + pan.y;
                  if (sy < -40 || sy > 1500) return null;
                  return (
                    <div key={i} className="absolute left-0 w-full border-t border-[#475569] pl-0.5 pt-0.5 tabular-nums" style={{ top: sy }}>
                      {wy}
                    </div>
                  );
                })}
              </div>
              <div className="no-print pointer-events-none absolute left-0 top-0 z-20 h-6 w-6 border-b border-r border-[#252e3f] bg-[#141922]" />
            </>
          )}

          {/* SVG Stage */}
          <svg
            ref={svgRef}
            className={`absolute ${prefs.showRulers ? 'left-6 top-6' : 'left-0 top-0'} h-full w-full select-none`}
            viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
            preserveAspectRatio="xMinYMin meet"
            onPointerDown={handleCanvasPointerDown}
            style={{
              cursor:
                tool === 'pan' || dragState?.type === 'pan'
                  ? 'grabbing'
                  : tool === 'wall' || tool === 'partition'
                  ? 'crosshair'
                  : 'default',
            }}
          >
            <defs>
              <pattern
                id="planpro-grid"
                width={prefs.gridSize}
                height={prefs.gridSize}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${prefs.gridSize} 0 L 0 0 0 ${prefs.gridSize}`}
                  fill="none"
                  stroke={isLight ? '#dde5ef' : '#1c2432'}
                  strokeWidth="0.8"
                />
              </pattern>
              <pattern
                id="planpro-grid-major"
                width={prefs.gridSize * 5}
                height={prefs.gridSize * 5}
                patternUnits="userSpaceOnUse"
              >
                <rect width={prefs.gridSize * 5} height={prefs.gridSize * 5} fill="url(#planpro-grid)" />
                <path
                  d={`M ${prefs.gridSize * 5} 0 L 0 0 0 ${prefs.gridSize * 5}`}
                  fill="none"
                  stroke={isLight ? '#c5d0df' : '#253044'}
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
              {/* Background grid */}
              {prefs.showGrid && (
                <rect x={-1000} y={-1000} width={3600} height={2800} fill="url(#planpro-grid-major)" />
              )}

              {/* Optional floor background blueprint image */}
              {currentFloor.backgroundImage && (
                <image
                  href={currentFloor.backgroundImage}
                  x={0}
                  y={0}
                  width={1200}
                  height={760}
                  opacity={currentFloor.backgroundOpacity ?? 0.35}
                  preserveAspectRatio="xMidYMid meet"
                />
              )}

              {/* Ghost overlay when comparing a saved plan variant */}
              {comparedVariant && (
                <g opacity={0.42} style={{ pointerEvents: 'none' }}>
                  {comparedVariant.objects
                    .filter((o) => o.kind === 'room' || o.kind === 'employee_card' || o.kind === 'wall')
                    .map((o) =>
                      o.kind === 'wall' ? (
                        <line
                          key={`cmp-${o.id}`}
                          x1={o.x}
                          y1={o.y}
                          x2={o.x2 ?? o.x + o.width}
                          y2={o.y2 ?? o.y}
                          stroke="#f59e0b"
                          strokeWidth={4}
                          strokeDasharray="6 4"
                        />
                      ) : (
                        <rect
                          key={`cmp-${o.id}`}
                          x={o.x}
                          y={o.y}
                          width={o.width}
                          height={o.height}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          strokeDasharray="6 4"
                        />
                      )
                    )}
                </g>
              )}

              {/* Main Plan Objects */}
              {activeObjects.map((obj) => renderPlanObject(obj))}

              {/* Active wall drawing rubber-band preview */}
              {wallStart && (tool === 'wall' || tool === 'partition') && (
                <g style={{ pointerEvents: 'none' }}>
                  <line
                    x1={wallStart.x}
                    y1={wallStart.y}
                    x2={snap(cursorWorld.x)}
                    y2={snap(cursorWorld.y)}
                    stroke="#60a5fa"
                    strokeWidth={tool === 'wall' ? 12 : 6}
                    strokeDasharray="6 4"
                    opacity={0.75}
                  />
                  <circle cx={wallStart.x} cy={wallStart.y} r={5} fill="#60a5fa" />
                </g>
              )}
            </g>
          </svg>

          {/* Compact Bottom Overlay: Legend & Coordinates */}
          <div className="no-print pointer-events-none absolute bottom-3 left-8 right-3 flex flex-wrap items-end justify-between gap-2">
            {prefs.showLegend && (
              <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[#252e3f] bg-[#141922]/90 px-3 py-1.5 text-[11px] text-[#94a3b8]">
                <span className="text-[#e6eaf0] font-medium">Занятость:</span>
                <span className="font-mono tabular-nums text-sky-300">Занято {occupancyStats.occupied}</span>
                <span>·</span>
                <span className="font-mono tabular-nums text-emerald-300">Свободно {occupancyStats.free}</span>
                <span>·</span>
                <span className="font-mono tabular-nums text-amber-300">Временно {occupancyStats.temp}</span>
                <button
                  type="button"
                  onClick={() => updateEditorPrefs({ showLegend: false })}
                  className="ml-1 text-[#64748b] hover:text-white"
                  title="Скрыть легенду"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-3 rounded-md border border-[#252e3f] bg-[#141922]/90 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#94a3b8]">
              <span>X: {cursorWorld.x}</span>
              <span>Y: {cursorWorld.y}</span>
              {comparedVariant && (
                <button
                  type="button"
                  onClick={() => setCompareVariantId(null)}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
                >
                  <Eye className="h-3 w-3" />
                  Сравнение: {comparedVariant.name} ×
                </button>
              )}
              {!prefs.showLegend && (
                <button
                  type="button"
                  onClick={() => updateEditorPrefs({ showLegend: true })}
                  className="text-[#64748b] hover:text-white"
                >
                  Легенда
                </button>
              )}
            </div>
          </div>

          {currentFloor.backgroundImage && (
            <button
              type="button"
              onClick={() => upsertLocation({ ...currentFloor, backgroundImage: null })}
              className="no-print absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-[#334057] bg-[#171d27]/90 px-2.5 py-1 text-[11px] text-[#cbd5e1] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Убрать подложку
            </button>
          )}
        </div>

        {/* Right Property Inspector */}
        <aside className="no-print hidden w-64 shrink-0 border-l border-[#252e3f] bg-[#141922] lg:flex lg:flex-col overflow-hidden">
          <ObjectInspector
            selectedObjects={selectedObjects}
            onPatch={patchSelected}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onBringFront={bringFront}
            onSendBack={sendBack}
            onGroup={groupSelected}
            onUngroup={ungroupSelected}
            onAlign={alignSelected}
            onMergeRooms={mergeSelectedRooms}
            onSplitRoom={splitSelectedRoom}
          />
        </aside>
      </div>

      {/* Right-click context menu */}
      {contextMenu && (
        <PlanContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          target={contextMenu.targetId ? floorObjects.find((o) => o.id === contextMenu.targetId) ?? null : null}
          hasClipboard={clipboard.length > 0}
          onClose={() => setContextMenu(null)}
          onDuplicate={duplicateSelected}
          onCopy={() => {
            setClipboard(floorObjects.filter((o) => selectedIds.includes(o.id)));
            notify('Скопировано', 'info');
          }}
          onPaste={() => {
            if (!currentFloor || clipboard.length === 0) return;
            const pasted = clipboard.map((o) => ({
              ...o,
              id: uid('obj'),
              floorId: currentFloor.id,
              x: o.x + 24,
              y: o.y + 24,
              x2: o.x2 !== undefined ? o.x2 + 24 : undefined,
              y2: o.y2 !== undefined ? o.y2 + 24 : undefined,
            }));
            commitFloorObjects('Вставка из буфера', [...floorObjects, ...pasted]);
            setSelectedIds(pasted.map((p) => p.id));
          }}
          onDelete={deleteSelected}
          onRotate90={() => {
            const next = floorObjects.map((o) =>
              selectedIds.includes(o.id) ? { ...o, rotation: ((o.rotation || 0) + 90) % 360 } : o
            );
            commitFloorObjects('Поворот на 90°', next);
          }}
          onFlipDoor={() => {
            const order: ('left-in' | 'right-in' | 'left-out' | 'right-out')[] = [
              'left-in',
              'right-in',
              'right-out',
              'left-out',
            ];
            const next = floorObjects.map((o) => {
              if (!selectedIds.includes(o.id) || o.kind !== 'door') return o;
              const idx = order.indexOf(o.swingDirection ?? 'left-in');
              return { ...o, swingDirection: order[(idx + 1) % order.length] };
            });
            commitFloorObjects('Изменено открывание двери', next);
          }}
          onToggleLock={() => {
            const anyUnlocked = floorObjects.some((o) => selectedIds.includes(o.id) && !o.locked);
            patchSelected(selectedIds, { locked: anyUnlocked }, anyUnlocked ? 'Блокировка объекта' : 'Разблокировка объекта');
          }}
          onBringFront={bringFront}
          onSendBack={sendBack}
          onFocusProperties={() => {}}
          onOpenEmployee={() => {
            const t = floorObjects.find((o) => o.id === contextMenu.targetId);
            if (t?.employeeId) openEmployeeCard(t.employeeId);
          }}
          onSplitRoom={splitSelectedRoom}
        />
      )}

      {/* Variants & Plan Compare Modal */}
      {variantsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" onClick={() => setVariantsOpen(false)}>
          <div className="w-full max-w-lg rounded-xl border border-[#334057] bg-[#141922] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#252e3f] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#e6eaf0]">Варианты планировки — {currentFloor.name}</h3>
              <button type="button" onClick={() => setVariantsOpen(false)} className="text-[#94a3b8] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex gap-2">
                <input
                  value={newVariantName}
                  onChange={(e) => setNewVariantName(e.target.value)}
                  placeholder="Название варианта (например, «Сценарий Q2»)"
                  className="flex-1 rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-1.5 text-xs text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const n = newVariantName.trim() || `Вариант ${floorVariants.length + 1}`;
                    savePlanVariant(currentFloor.id, n, 'Снимок текущей планировки этажа');
                    setNewVariantName('');
                  }}
                  className="rounded-md bg-[#3b82f6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563eb]"
                >
                  Сохранить
                </button>
              </div>

              {floorVariants.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748b]">
                  Сохранённых вариантов для этого этажа пока нет.
                </p>
              ) : (
                <div className="divide-y divide-[#252e3f] rounded-lg border border-[#252e3f]">
                  {floorVariants.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#e6eaf0]">{v.name}</div>
                        <div className="font-mono text-[10.5px] text-[#64748b]">
                          {new Date(v.createdAt).toLocaleString('ru-RU')} · объектов: {v.objects.length}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareVariantId(compareVariantId === v.id ? null : v.id);
                            setVariantsOpen(false);
                          }}
                          className="rounded border border-[#334057] bg-[#1a212e] px-2 py-1 text-[11px] text-[#cbd5e1] hover:text-white"
                        >
                          {compareVariantId === v.id ? 'Скрыть' : 'Сравнить'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            commitFloorObjects(`Восстановлен вариант: ${v.name}`, v.objects);
                            setVariantsOpen(false);
                            notify(`Загружен вариант «${v.name}»`, 'success');
                          }}
                          className="rounded border border-[#3b82f6]/50 bg-[#3b82f6]/15 px-2 py-1 text-[11px] text-[#93c5fd]"
                        >
                          Применить
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePlanVariant(v.id)}
                          className="rounded px-1.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolBtn({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors ${
        active
          ? 'border-[#3b82f6] bg-[#3b82f6]/15 text-[#93c5fd]'
          : 'border-[#252e3f] bg-[#1a212e] text-[#cbd5e1] hover:border-[#334057] hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function renderHandles(
  obj: PlanObject,
  startDrag: (e: React.PointerEvent, type: DragState['type'], targetId?: string) => void
) {
  const cx = obj.x + obj.width / 2;
  return (
    <g>
      {/* Rotate stem & knob */}
      <line x1={cx} y1={obj.y} x2={cx} y2={obj.y - 18} stroke="#60a5fa" strokeWidth={1.2} />
      <circle
        cx={cx}
        cy={obj.y - 20}
        r={5.5}
        fill="#0e1116"
        stroke="#60a5fa"
        strokeWidth={1.8}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => startDrag(e, 'rotate', obj.id)}
      />
      {/* Bottom-right resize handle */}
      <rect
        x={obj.x + obj.width - 5}
        y={obj.y + obj.height - 5}
        width={10}
        height={10}
        rx={2}
        fill="#60a5fa"
        stroke="#0e1116"
        strokeWidth={1.5}
        style={{ cursor: 'nwse-resize' }}
        onPointerDown={(e) => startDrag(e, 'resize', obj.id)}
      />
    </g>
  );
}
