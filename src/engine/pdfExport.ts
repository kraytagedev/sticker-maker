import { PDFDocument, degrees, rgb } from 'pdf-lib';
import type { LayoutResult, PageSettings, StickerItem } from '../types';
import { getPageDimensionsMm } from './layout';

const MM_TO_PT = 72 / 25.4;

function canvasToPngBuffer(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG oluşturulamadı'));
        return;
      }
      blob.arrayBuffer().then(resolve, reject);
    }, 'image/png');
  });
}

async function renderStickerForPrint(
  st: StickerItem,
  dpi: number
): Promise<ArrayBuffer> {
  const src = st.bakedCanvas;
  const targetH = Math.max(16, Math.round((st.heightCm * 10 * dpi) / 25.4));
  const scale = Math.min(1, targetH / src.height);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(src.width * scale));
  cv.height = Math.max(1, Math.round(src.height * scale));
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, cv.width, cv.height);
  return canvasToPngBuffer(cv);
}

async function buildFooterPng(
  widthMm: number,
  heightMm: number,
  leftText: string,
  rightText: string
): Promise<ArrayBuffer> {
  const scale = 12; // px per mm (~300dpi)
  const cv = document.createElement('canvas');
  cv.width = Math.max(10, Math.round(widthMm * scale));
  cv.height = Math.max(10, Math.round(heightMm * scale));
  const ctx = cv.getContext('2d')!;
  try {
    await document.fonts.load(`600 ${heightMm * 0.65 * scale}px "Plus Jakarta Sans"`);
  } catch {
    // fallback font is fine
  }
  const fs = heightMm * 0.62 * scale;
  ctx.fillStyle = '#64748B';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(leftText, 2, cv.height / 2);
  ctx.textAlign = 'right';
  ctx.fillText(rightText, cv.width - 2, cv.height / 2);
  return canvasToPngBuffer(cv);
}

function drawDashedRectPt(
  page: ReturnType<PDFDocument['addPage']>,
  xMm: number,
  yBottomMm: number,
  wMm: number,
  hMm: number
) {
  const color = rgb(0.68, 0.77, 0.86);
  const thick = 0.45;
  const dash = 2 * MM_TO_PT;
  const gap = 1.6 * MM_TO_PT;

  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.1) return;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    let d = 0;
    while (d < len) {
      const e = Math.min(d + dash, len);
      page.drawLine({
        start: { x: x1 + ux * d, y: y1 + uy * d },
        end: { x: x1 + ux * e, y: y1 + uy * e },
        thickness: thick,
        color,
      });
      d = e + gap;
    }
  };

  const x = xMm * MM_TO_PT;
  const y = yBottomMm * MM_TO_PT;
  const w = wMm * MM_TO_PT;
  const h = hMm * MM_TO_PT;

  seg(x, y, x + w, y);
  seg(x + w, y, x + w, y + h);
  seg(x + w, y + h, x, y + h);
  seg(x, y + h, x, y);
}

export async function exportStickerPdf(
  stickers: StickerItem[],
  layout: LayoutResult,
  settings: PageSettings
): Promise<void> {
  await document.fonts.ready;
  const dims = getPageDimensionsMm(settings.pageSize, settings.orientation);
  const pdfDoc = await PDFDocument.create();
  const pageWpt = dims.w * MM_TO_PT;
  const pageHpt = dims.h * MM_TO_PT;

  // Embed each unique sticker image once
  const embeddedMap = new Map<number, Awaited<ReturnType<PDFDocument['embedPng']>>>();
  for (const st of stickers) {
    const bytes = await renderStickerForPrint(st, settings.dpi);
    const png = await pdfDoc.embedPng(bytes);
    embeddedMap.set(st.id, png);
  }

  for (const pageData of layout.pages) {
    const pg = pdfDoc.addPage([pageWpt, pageHpt]);

    // 1. Draw stickers
    for (const it of pageData.items) {
      const png = embeddedMap.get(it.stickerId);
      if (!png) continue;

      if (it.rotated) {
        // 90 deg CCW around (x, y) shifts drawn rect to [x - h_draw, x] x [y, y + w_draw]
        pg.drawImage(png, {
          x: (it.x + it.w) * MM_TO_PT,
          y: (dims.h - it.y - it.h) * MM_TO_PT,
          width: it.h * MM_TO_PT,
          height: it.w * MM_TO_PT,
          rotate: degrees(90),
        });
      } else {
        pg.drawImage(png, {
          x: it.x * MM_TO_PT,
          y: (dims.h - it.y - it.h) * MM_TO_PT,
          width: it.w * MM_TO_PT,
          height: it.h * MM_TO_PT,
        });
      }
    }

    // 2. Optional cell bounding guides
    if (settings.cellGuides) {
      for (const it of pageData.items) {
        drawDashedRectPt(pg, it.x, dims.h - it.y - it.h, it.w, it.h);
      }
    }

    // 3. Optional corner crop marks
    if (settings.cropMarks) {
      const m = settings.marginMm;
      const arm = Math.min(8, m * 0.85);
      const col = rgb(0.55, 0.65, 0.76);
      const corners: Array<[number, number, number, number]> = [
        [m, dims.h - m, 1, -1],
        [dims.w - m, dims.h - m, -1, -1],
        [m, m, 1, 1],
        [dims.w - m, m, -1, 1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        pg.drawLine({
          start: { x: (cx + dx * arm) * MM_TO_PT, y: cy * MM_TO_PT },
          end: { x: cx * MM_TO_PT, y: cy * MM_TO_PT },
          thickness: 0.6,
          color: col,
        });
        pg.drawLine({
          start: { x: cx * MM_TO_PT, y: cy * MM_TO_PT },
          end: { x: cx * MM_TO_PT, y: (cy + dy * arm) * MM_TO_PT },
          thickness: 0.6,
          color: col,
        });
      }
    }

    // 4. Optional footer (custom text and/or page number, without sticker count)
    const leftFooter = settings.footerText.trim();
    const rightFooter = settings.showPageNumbers
      ? `Sayfa ${pageData.pageNumber}/${layout.pages.length}`
      : '';
    if ((leftFooter || rightFooter) && pageData.items.length > 0) {
      const fh = Math.min(8, Math.max(3.2, settings.marginMm * 0.55));
      const usableW = dims.w - 2 * settings.marginMm;
      const fBytes = await buildFooterPng(usableW, fh, leftFooter, rightFooter);
      const fImg = await pdfDoc.embedPng(fBytes);
      const footerY = Math.max(1.5, (settings.marginMm - fh) / 2);
      pg.drawImage(fImg, {
        x: settings.marginMm * MM_TO_PT,
        y: footerY * MM_TO_PT,
        width: usableW * MM_TO_PT,
        height: fh * MM_TO_PT,
      });
    }
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stickermaker_${settings.pageSize}_${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
