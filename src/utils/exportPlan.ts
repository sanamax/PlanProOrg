import { jsPDF } from 'jspdf';
import type { AppData } from '../types/models';
import { FULL_NAME } from '../types/models';
import { saveFile, type SaveFileResult } from './fileDownload';

export async function exportSvgString(svgEl: SVGSVGElement, fileName: string): Promise<SaveFileResult> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  return saveFile(blob, `${fileName}.svg`);
}

async function svgToCanvas(svgEl: SVGSVGElement, scale = 2, bgColor = '#0e1116'): Promise<HTMLCanvasElement> {
  const rect = svgEl.getBoundingClientRect();
  const vb = svgEl.viewBox.baseVal;
  const width = vb && vb.width > 0 ? vb.width : Math.max(rect.width, 1200);
  const height = vb && vb.height > 0 ? vb.height : Math.max(rect.height, 760);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportSvgAsRaster(
  svgEl: SVGSVGElement,
  fileName: string,
  format: 'png' | 'jpeg'
): Promise<SaveFileResult> {
  const canvas = await svgToCanvas(svgEl, 2, format === 'jpeg' ? '#11161f' : '#0e1116');
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
  if (!blob) throw new Error('Не удалось сформировать изображение');
  return saveFile(blob, `${fileName}.${ext}`);
}

export async function exportSvgAsPdf(
  svgEl: SVGSVGElement,
  fileName: string,
  title: string,
  orientation: 'landscape' | 'portrait' = 'landscape',
  format: 'a4' | 'a3' = 'a4'
): Promise<SaveFileResult> {
  const canvas = await svgToCanvas(svgEl, 2, '#11161f');
  const imgData = canvas.toDataURL('image/png');
  const doc = new jsPDF({ orientation, unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Header rendered via canvas image to guarantee crisp Cyrillic text
  const headerCanvas = document.createElement('canvas');
  headerCanvas.width = 1600;
  headerCanvas.height = 84;
  const hctx = headerCanvas.getContext('2d');
  if (hctx) {
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(0, 0, headerCanvas.width, headerCanvas.height);
    hctx.fillStyle = '#0f172a';
    hctx.font = 'bold 34px Manrope, sans-serif';
    hctx.fillText(title, 16, 44);
    hctx.fillStyle = '#64748b';
    hctx.font = '20px Manrope, sans-serif';
    hctx.fillText(`ПланПро · Экспорт от ${new Date().toLocaleString('ru-RU')}`, 16, 72);
    doc.addImage(headerCanvas.toDataURL('image/png'), 'PNG', 10, 6, pageW - 20, 12);
  }

  const availW = pageW - 20;
  const availH = pageH - 28;
  const ratio = Math.min(availW / canvas.width, availH / canvas.height);
  const drawW = canvas.width * ratio;
  const drawH = canvas.height * ratio;
  doc.addImage(imgData, 'PNG', 10 + (availW - drawW) / 2, 20, drawW, drawH);
  return saveFile(doc.output('blob'), `${fileName}.pdf`);
}

const ORG_LEVEL_COLORS: Record<string, string> = {
  organization: '#3b82f6',
  branch: '#06b6d4',
  directorate: '#6366f1',
  department: '#8b5cf6',
  management: '#10b981',
  division: '#f59e0b',
  group: '#64748b',
};

const ORG_LEVEL_LABELS: Record<string, string> = {
  organization: 'Организация',
  branch: 'Филиал',
  directorate: 'Дирекция',
  department: 'Департамент',
  management: 'Управление',
  division: 'Отдел',
  group: 'Группа',
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        let tail = words.slice(i).join(' ');
        while (tail.length > 1 && ctx.measureText(`${tail}…`).width > maxWidth) {
          tail = tail.slice(0, -1);
        }
        lines.push(tail === words.slice(i).join(' ') ? tail : `${tail}…`);
        return lines;
      }
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export async function exportOrgChartToPdf(data: AppData): Promise<SaveFileResult> {
  const activeDepts = data.departments.filter((d) => !d.archived);
  const activeEmps = data.employees.filter((e) => !e.archived);
  const empById = new Map(activeEmps.map((e) => [e.id, e]));
  const deptIds = new Set(activeDepts.map((d) => d.id));

  // Recursive headcount map with cycle guard
  const directCount = new Map<string, number>();
  for (const e of activeEmps) {
    if (e.departmentId && e.status !== 'vacant') {
      directCount.set(e.departmentId, (directCount.get(e.departmentId) ?? 0) + 1);
    }
  }
  const totalCountCache = new Map<string, number>();
  const calcCount = (id: string, stack = new Set<string>()): number => {
    if (totalCountCache.has(id)) return totalCountCache.get(id)!;
    if (stack.has(id)) return directCount.get(id) ?? 0;
    stack.add(id);
    const kids = activeDepts.filter((d) => d.parentId === id);
    const sum = (directCount.get(id) ?? 0) + kids.reduce((s, k) => s + calcCount(k.id, stack), 0);
    stack.delete(id);
    totalCountCache.set(id, sum);
    return sum;
  };
  activeDepts.forEach((d) => calcCount(d.id));

  interface PdfNode {
    id: string;
    name: string;
    code: string;
    level: string;
    headLabel: string;
    count: number;
    vacant: number;
    children: PdfNode[];
    x: number;
    y: number;
    subtreeW: number;
  }

  const NODE_W = 248;
  const NODE_H = 114;
  const GAP_X = 32;
  const GAP_Y = 72;

  const seen = new Set<string>();
  const build = (dept: AppData['departments'][number]): PdfNode => {
    seen.add(dept.id);
    const head = dept.headEmployeeId ? empById.get(dept.headEmployeeId) : undefined;
    const acting = dept.actingHeadEmployeeId ? empById.get(dept.actingHeadEmployeeId) : undefined;
    const short = (e: NonNullable<typeof head>) =>
      `${e.lastName} ${e.firstName ? e.firstName[0] + '.' : ''}${e.middleName ? e.middleName[0] + '.' : ''}`.trim();
    const headLabel = head
      ? `Рук.: ${short(head)}`
      : acting
      ? `И.О.: ${short(acting)}`
      : 'Руководитель не назначен';
    const children = activeDepts
      .filter((d) => d.parentId === dept.id && !seen.has(d.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      .map(build);
    return {
      id: dept.id,
      name: dept.name,
      code: dept.code ?? '',
      level: dept.level,
      headLabel,
      count: totalCountCache.get(dept.id) ?? 0,
      vacant: dept.vacantCount ?? 0,
      children,
      x: 0,
      y: 0,
      subtreeW: NODE_W,
    };
  };

  const rootDepts = activeDepts
    .filter((d) => !d.parentId || !deptIds.has(d.parentId))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const roots: PdfNode[] = [];
  for (const r of rootDepts) {
    if (!seen.has(r.id)) roots.push(build(r));
  }
  // Attach any disconnected cycle components as roots so nothing is dropped
  for (const d of activeDepts) {
    if (!seen.has(d.id)) roots.push(build(d));
  }

  const measure = (n: PdfNode): number => {
    if (n.children.length === 0) {
      n.subtreeW = NODE_W;
      return NODE_W;
    }
    const kidsW = n.children.reduce((s, c) => s + measure(c), 0) + GAP_X * (n.children.length - 1);
    n.subtreeW = Math.max(NODE_W, kidsW);
    return n.subtreeW;
  };
  const place = (n: PdfNode, left: number, top: number) => {
    n.x = left + (n.subtreeW - NODE_W) / 2;
    n.y = top;
    const kidsW =
      n.children.length > 0
        ? n.children.reduce((s, c) => s + c.subtreeW, 0) + GAP_X * (n.children.length - 1)
        : 0;
    let cur = left + (n.subtreeW - kidsW) / 2;
    for (const c of n.children) {
      place(c, cur, top + NODE_H + GAP_Y);
      cur += c.subtreeW + GAP_X;
    }
  };

  let curX = 0;
  for (const r of roots) {
    measure(r);
    place(r, curX, 0);
    curX += r.subtreeW + GAP_X * 1.5;
  }

  const flat: PdfNode[] = [];
  const edges: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const collect = (n: PdfNode) => {
    flat.push(n);
    for (const c of n.children) {
      edges.push({
        x1: n.x + NODE_W / 2,
        y1: n.y + NODE_H,
        x2: c.x + NODE_W / 2,
        y2: c.y,
      });
      collect(c);
    }
  };
  roots.forEach(collect);

  const PAD = 48;
  const HEADER_H = 104;
  let maxX = NODE_W;
  let maxY = NODE_H;
  for (const n of flat) {
    maxX = Math.max(maxX, n.x + NODE_W);
    maxY = Math.max(maxY, n.y + NODE_H);
  }

  const logicalW = Math.max(960, maxX + PAD * 2);
  const logicalH = Math.max(520, HEADER_H + maxY + PAD * 2);
  // Keep canvas safely inside browser/WebView2 max pixel dimensions
  const maxDim = 4096;
  const scale = Math.min(2, maxDim / logicalW, maxDim / logicalH);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Не удалось сформировать PDF');
  ctx.scale(scale, scale);

  // Clean paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Manrope, system-ui, sans-serif';
  ctx.fillText('Организационная структура', PAD, 46);
  ctx.fillStyle = '#64748b';
  ctx.font = '15px Manrope, system-ui, sans-serif';
  ctx.fillText(
    `${data.settings.organizationName} · Подразделений: ${activeDepts.length} · ${new Date().toLocaleString('ru-RU')}`,
    PAD,
    74
  );
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 92);
  ctx.lineTo(logicalW - PAD, 92);
  ctx.stroke();

  const offsetX = PAD + (logicalW - PAD * 2 - maxX) / 2;
  const offsetY = HEADER_H + PAD / 2;

  // Orthogonal connector lines
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  for (const ed of edges) {
    const x1 = ed.x1 + offsetX;
    const y1 = ed.y1 + offsetY;
    const x2 = ed.x2 + offsetX;
    const y2 = ed.y2 + offsetY;
    const midY = (y1 + y2) / 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1, midY);
    ctx.lineTo(x2, midY);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Empty state guard
  if (flat.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '18px Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Нет активных подразделений для отображения', logicalW / 2, logicalH / 2);
    ctx.textAlign = 'left';
  }

  // Rounded helper
  const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  for (const n of flat) {
    const nx = n.x + offsetX;
    const ny = n.y + offsetY;
    const accent = ORG_LEVEL_COLORS[n.level] ?? '#64748b';
    const levelLabel = ORG_LEVEL_LABELS[n.level] ?? n.level;

    // Subtle card fill + border
    roundRectPath(nx, ny, NODE_W, NODE_H, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Accent top stripe
    ctx.save();
    roundRectPath(nx, ny, NODE_W, NODE_H, 8);
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(nx, ny, NODE_W, 4);
    ctx.restore();

    // Level label & code
    ctx.font = '600 10.5px Manrope, system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(levelLabel, nx + 12, ny + 22);

    if (n.code) {
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'right';
      ctx.fillText(n.code, nx + NODE_W - 12, ny + 22);
      ctx.textAlign = 'left';
    }

    // Department name (wrapped up to 2 lines)
    ctx.font = '700 12.5px Manrope, system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    const nameLines = wrapCanvasText(ctx, n.name, NODE_W - 24, 2);
    nameLines.forEach((line, idx) => {
      ctx.fillText(line, nx + 12, ny + 42 + idx * 15);
    });

    // Head / Acting head
    const headY = ny + (nameLines.length > 1 ? 76 : 64);
    ctx.font = '400 11px Manrope, system-ui, sans-serif';
    ctx.fillStyle = '#475569';
    const headClipped = n.headLabel.length > 32 ? n.headLabel.slice(0, 31) + '…' : n.headLabel;
    ctx.fillText(headClipped, nx + 12, headY);

    // Footer: total headcount + vacancies
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText(`Штат: ${n.count}`, nx + 12, ny + NODE_H - 12);
    if (n.vacant > 0) {
      ctx.fillStyle = '#b45309';
      ctx.textAlign = 'right';
      ctx.fillText(`+${n.vacant} вак.`, nx + NODE_W - 12, ny + NODE_H - 12);
      ctx.textAlign = 'left';
    }
  }

  const format = logicalW > 1500 ? 'a3' : 'a4';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const ratio = Math.min((pageW - margin * 2) / logicalW, (pageH - margin * 2) / logicalH);
  const drawW = logicalW * ratio;
  const drawH = logicalH * ratio;
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  doc.addImage(imgData, 'JPEG', (pageW - drawW) / 2, (pageH - drawH) / 2, drawW, drawH);

  const stamp = new Date().toISOString().slice(0, 10);
  return saveFile(doc.output('blob'), `PlanPro_OrgChart_${stamp}.pdf`);
}

export async function exportDirectoryToPdf(data: AppData, mode: 'employees' | 'org'): Promise<SaveFileResult> {
  if (mode === 'org') {
    return exportOrgChartToPdf(data);
  }

  const deptById = new Map(data.departments.map((d) => [d.id, d]));
  const locById = new Map(data.locations.map((l) => [l.id, l]));

  const rows: string[][] = data.employees
    .filter((e) => !e.archived)
    .map((e) => [
      e.staffNumber,
      FULL_NAME(e),
      e.position,
      e.departmentId ? deptById.get(e.departmentId)?.name ?? '—' : '—',
      e.roomId ? `каб. ${locById.get(e.roomId)?.code ?? locById.get(e.roomId)?.name}` : '—',
      e.workplaceCode || '—',
    ]);

  const headers = ['Таб. №', 'ФИО', 'Должность', 'Подразделение', 'Кабинет', 'РМ'];

  // Render clean high-DPI table on canvas so Cyrillic always exports perfectly without broken fonts
  const colWidths = [130, 340, 320, 320, 150, 160];
  const rowH = 38;
  const width = colWidths.reduce((a, b) => a + b, 0) + 64;
  const height = Math.max(400, 140 + (rows.length + 1) * rowH);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Не удалось сформировать PDF');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px Manrope, sans-serif';
  ctx.fillText('Реестр сотрудников — ПланПро', 32, 52);
  ctx.fillStyle = '#64748b';
  ctx.font = '18px Manrope, sans-serif';
  ctx.fillText(`${data.settings.organizationName} · ${new Date().toLocaleString('ru-RU')}`, 32, 82);

  let y = 112;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(32, y, width - 64, rowH);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Manrope, sans-serif';
  let x = 44;
  headers.forEach((h, i) => {
    ctx.fillText(h, x, y + 25);
    x += colWidths[i];
  });

  y += rowH;
  ctx.font = '15px Manrope, sans-serif';
  rows.forEach((r, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(32, y, width - 64, rowH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(32, y + rowH);
    ctx.lineTo(width - 32, y + rowH);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    let rx = 44;
    r.forEach((cell, i) => {
      const clipped = cell.length > 34 ? cell.slice(0, 33) + '…' : cell;
      ctx.fillText(clipped, rx, y + 24);
      rx += colWidths[i];
    });
    y += rowH;
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const ratio = Math.min((pageW - 16) / width, (pageH - 16) / height);
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, width * ratio, height * ratio);
  return saveFile(doc.output('blob'), `PlanPro_Employees_${new Date().toISOString().slice(0, 10)}.pdf`);
}
