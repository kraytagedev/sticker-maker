import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import type { LayoutPage, LayoutResult, PageSettings, StickerItem } from '../types';
import { getPageDimensionsMm } from '../engine/layout';

interface PreviewPaneProps {
  stickers: StickerItem[];
  layout: LayoutResult;
  settings: PageSettings;
}

const SheetCanvas: React.FC<{
  page: LayoutPage;
  dims: { w: number; h: number };
  stickerMap: Map<number, StickerItem>;
  settings: PageSettings;
}> = ({ page, dims, stickerMap, settings }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const targetPxW = 920;
    const scale = targetPxW / dims.w;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    cv.width = Math.round(dims.w * scale * dpr);
    cv.height = Math.round(dims.h * scale * dpr);

    const ctx = cv.getContext('2d')!;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);

    // Paper sheet background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dims.w, dims.h);

    // Usable area subtle guide
    const m = settings.marginMm;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = 0.25;
    ctx.setLineDash([1.5, 1.5]);
    ctx.strokeRect(m, m, dims.w - 2 * m, dims.h - 2 * m);
    ctx.setLineDash([]);

    // Draw stickers with subtle preview drop-shadow so white outlines pop on white paper
    for (const it of page.items) {
      const st = stickerMap.get(it.stickerId);
      if (!st) continue;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;

      if (it.rotated) {
        ctx.translate(it.x + it.w / 2, it.y + it.h / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(st.bakedCanvas, -it.h / 2, -it.w / 2, it.h, it.w);
      } else {
        ctx.drawImage(st.bakedCanvas, it.x, it.y, it.w, it.h);
      }
      ctx.restore();
    }

    // Optional cell guides
    if (settings.cellGuides) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
      ctx.lineWidth = 0.28;
      ctx.setLineDash([2, 1.5]);
      for (const it of page.items) {
        ctx.strokeRect(it.x, it.y, it.w, it.h);
      }
      ctx.setLineDash([]);
    }

    // Optional crop marks
    if (settings.cropMarks) {
      const arm = Math.min(8, m * 0.85);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.4;
      ctx.lineCap = 'round';
      const corners: Array<[number, number, number, number]> = [
        [m, m, 1, 1],
        [dims.w - m, m, -1, 1],
        [m, dims.h - m, 1, -1],
        [dims.w - m, dims.h - m, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * arm, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * arm);
        ctx.stroke();
      }
    }

    // Footer preview (optional text & optional page number, no sticker count)
    const leftFooter = settings.footerText.trim();
    const rightFooter = settings.showPageNumbers ? `Sayfa ${page.pageNumber}` : '';
    if ((leftFooter || rightFooter) && page.items.length > 0) {
      const fs = Math.min(4.2, Math.max(2.6, m * 0.42));
      ctx.fillStyle = '#64748B';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const fy = dims.h - m / 2;
      if (leftFooter) {
        ctx.textAlign = 'left';
        ctx.fillText(leftFooter, m, fy);
      }
      if (rightFooter) {
        ctx.textAlign = 'right';
        ctx.fillText(rightFooter, dims.w - m, fy);
      }
    }
  }, [page, dims, stickerMap, settings]);

  return (
    <div className="sheet-card" id={`sheet-page-${page.pageNumber}`}>
      <canvas ref={canvasRef} />
    </div>
  );
};

export const PreviewPane: React.FC<PreviewPaneProps> = ({ stickers, layout, settings }) => {
  const [activePage, setActivePage] = useState(1);
  const dims = getPageDimensionsMm(settings.pageSize, settings.orientation);
  const stickerMap = new Map(stickers.map((s) => [s.id, s]));

  const scrollToPage = (pageNum: number) => {
    setActivePage(pageNum);
    const el = document.getElementById(`sheet-page-${pageNum}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (stickers.length === 0) {
    return (
      <section className="preview-col">
        <div className="col-header">
          <h2 className="col-title">
            <Layers size={18} /> Baskı Önizleme
          </h2>
        </div>
        <div className="empty-sheet">
          <div className="hand">sayfa şu an boş</div>
          <p style={{ fontSize: '0.88rem' }}>
            Soldan PNG/JPG görselleri sürükleyip bırakın ya da örnek stickerlarla deneyin.
            <br />
            Yerleşim, outline ve kesim çizgileri burada anında güncellenir.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="preview-col">
      <div className="col-header">
        <h2 className="col-title">
          <Layers size={18} /> Baskı Önizleme
        </h2>
        <span className="col-subtitle">
          {dims.w} × {dims.h} mm · {settings.dpi} DPI
        </span>
      </div>

      {layout.skipped.length > 0 ? (
        <div className="banner warn">
          <AlertTriangle size={16} />
          <span>
            Sayfaya sığmayan stickerlar var ({layout.skipped.slice(0, 3).join(', ')}). Yüksekliği
            küçültün.
          </span>
        </div>
      ) : layout.pages.length > 1 ? (
        <div className="banner warn">
          <AlertTriangle size={16} />
          <span>
            {layout.totalPlaced} sticker için {layout.pages.length} sayfa gerekiyor.
          </span>
        </div>
      ) : (
        <div className="banner">
          <CheckCircle2 size={16} />
          <span>
            Tüm stickerlar tek sayfaya sığdı! ({layout.totalPlaced} adet · %
            {Math.round((layout.pages[0]?.utilization ?? 0) * 100)} alan kullanımı)
          </span>
        </div>
      )}

      {layout.pages.length > 1 && (
        <div className="page-tabs">
          {layout.pages.map((pg) => (
            <button
              key={pg.pageNumber}
              type="button"
              className={`page-tab ${activePage === pg.pageNumber ? 'active' : ''}`}
              onClick={() => scrollToPage(pg.pageNumber)}
            >
              Sayfa {pg.pageNumber} · {pg.items.length} adet (%{Math.round(pg.utilization * 100)})
            </button>
          ))}
        </div>
      )}

      <div className="sheets-scroll">
        {layout.pages.map((pg) => (
          <SheetCanvas
            key={pg.pageNumber}
            page={pg}
            dims={dims}
            stickerMap={stickerMap}
            settings={settings}
          />
        ))}
      </div>
    </section>
  );
};
