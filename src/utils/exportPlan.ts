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

export async function exportDirectoryToPdf(data: AppData, mode: 'employees' | 'org'): Promise<SaveFileResult> {
  const deptById = new Map(data.departments.map((d) => [d.id, d]));
  const locById = new Map(data.locations.map((l) => [l.id, l]));

  const rows: string[][] =
    mode === 'employees'
      ? data.employees
          .filter((e) => !e.archived)
          .map((e) => [
            e.staffNumber,
            FULL_NAME(e),
            e.position,
            e.departmentId ? deptById.get(e.departmentId)?.name ?? '—' : '—',
            e.roomId ? `каб. ${locById.get(e.roomId)?.code ?? locById.get(e.roomId)?.name}` : '—',
            e.workplaceCode || '—',
          ])
      : data.departments
          .filter((d) => !d.archived)
          .map((d) => {
            const count = data.employees.filter((e) => !e.archived && e.departmentId === d.id).length;
            const head = d.headEmployeeId ? data.employees.find((e) => e.id === d.headEmployeeId) : undefined;
            return [
              d.code ?? '—',
              d.name,
              d.level,
              head ? FULL_NAME(head) : '—',
              String(count),
              String(d.vacantCount ?? 0),
            ];
          });

  const headers =
    mode === 'employees'
      ? ['Таб. №', 'ФИО', 'Должность', 'Подразделение', 'Кабинет', 'РМ']
      : ['Код', 'Подразделение', 'Уровень', 'Руководитель', 'Штат', 'Вакансии'];

  // Render clean high-DPI table on canvas so Cyrillic always exports perfectly without broken fonts
  const colWidths = mode === 'employees' ? [130, 340, 320, 320, 150, 160] : [130, 360, 180, 390, 160, 160];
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
  ctx.fillText(
    mode === 'employees' ? 'Реестр сотрудников — ПланПро' : 'Организационная структура — ПланПро',
    32,
    52
  );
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
  const filename =
    mode === 'employees'
      ? `PlanPro_Employees_${new Date().toISOString().slice(0, 10)}.pdf`
      : `PlanPro_OrgChart_${new Date().toISOString().slice(0, 10)}.pdf`;
  return saveFile(doc.output('blob'), filename);
}
