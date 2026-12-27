import type { LayoutPage, LayoutResult, Orientation, PackedItem, PageSizeId, StickerItem } from '../types';

export function getPageDimensionsMm(
  pageSize: PageSizeId,
  orientation: Orientation
): { w: number; h: number } {
  const base =
    pageSize === 'a4'
      ? [210, 297]
      : pageSize === 'a5'
        ? [148, 210]
        : pageSize === 'a6'
          ? [105, 148]
          : pageSize === 'b6'
            ? [125, 176]
            : [215.9, 279.4];

  return orientation === 'portrait'
    ? { w: base[0], h: base[1] }
    : { w: base[1], h: base[0] };
}

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

class MaxRectsBin {
  private freeRects: FreeRect[];
  private readonly gap: number;

  constructor(x: number, y: number, w: number, h: number, gap: number) {
    this.freeRects = [{ x, y, w, h }];
    this.gap = gap;
  }

  insert(
    w: number,
    h: number,
    allowRotate: boolean
  ): { x: number; y: number; w: number; h: number; rotated: boolean } | null {
    let bestScore1 = Infinity;
    let bestScore2 = Infinity;
    let bestRect: { x: number; y: number; w: number; h: number; rotated: boolean } | null = null;

    for (const fr of this.freeRects) {
      // Try normal orientation
      if (w <= fr.w + 1e-6 && h <= fr.h + 1e-6) {
        const leftoverH = Math.abs(fr.w - w);
        const leftoverV = Math.abs(fr.h - h);
        const shortSide = Math.min(leftoverH, leftoverV);
        const longSide = Math.max(leftoverH, leftoverV);
        if (shortSide < bestScore1 || (shortSide === bestScore1 && longSide < bestScore2)) {
          bestScore1 = shortSide;
          bestScore2 = longSide;
          bestRect = { x: fr.x, y: fr.y, w, h, rotated: false };
        }
      }
      // Try 90 deg rotated orientation
      if (allowRotate && Math.abs(w - h) > 0.1 && h <= fr.w + 1e-6 && w <= fr.h + 1e-6) {
        const leftoverH = Math.abs(fr.w - h);
        const leftoverV = Math.abs(fr.h - w);
        const shortSide = Math.min(leftoverH, leftoverV);
        const longSide = Math.max(leftoverH, leftoverV);
        if (shortSide < bestScore1 || (shortSide === bestScore1 && longSide < bestScore2)) {
          bestScore1 = shortSide;
          bestScore2 = longSide;
          bestRect = { x: fr.x, y: fr.y, w: h, h: w, rotated: true };
        }
      }
    }

    if (!bestRect) return null;

    // Reserve gap around placed item when splitting free rectangles
    const used: FreeRect = {
      x: bestRect.x,
      y: bestRect.y,
      w: bestRect.w + this.gap,
      h: bestRect.h + this.gap,
    };

    const nextFree: FreeRect[] = [];
    for (const fr of this.freeRects) {
      if (!this.intersects(fr, used)) {
        nextFree.push(fr);
        continue;
      }
      // Split horizontally & vertically
      if (used.x > fr.x && used.x < fr.x + fr.w) {
        nextFree.push({ x: fr.x, y: fr.y, w: used.x - fr.x, h: fr.h });
      }
      if (used.x + used.w < fr.x + fr.w) {
        nextFree.push({
          x: used.x + used.w,
          y: fr.y,
          w: fr.x + fr.w - (used.x + used.w),
          h: fr.h,
        });
      }
      if (used.y > fr.y && used.y < fr.y + fr.h) {
        nextFree.push({ x: fr.x, y: fr.y, w: fr.w, h: used.y - fr.y });
      }
      if (used.y + used.h < fr.y + fr.h) {
        nextFree.push({
          x: fr.x,
          y: used.y + used.h,
          w: fr.w,
          h: fr.y + fr.h - (used.y + used.h),
        });
      }
    }

    this.freeRects = this.pruneContained(nextFree);
    return bestRect;
  }

  private intersects(a: FreeRect, b: FreeRect): boolean {
    return !(
      b.x >= a.x + a.w - 1e-6 ||
      b.x + b.w <= a.x + 1e-6 ||
      b.y >= a.y + a.h - 1e-6 ||
      b.y + b.h <= a.y + 1e-6
    );
  }

  private pruneContained(rects: FreeRect[]): FreeRect[] {
    const out: FreeRect[] = [];
    for (let i = 0; i < rects.length; i++) {
      const a = rects[i];
      if (a.w <= 0.5 || a.h <= 0.5) continue;
      let contained = false;
      for (let j = 0; j < rects.length; j++) {
        if (i === j) continue;
        const b = rects[j];
        if (
          a.x >= b.x - 1e-6 &&
          a.y >= b.y - 1e-6 &&
          a.x + a.w <= b.x + b.w + 1e-6 &&
          a.y + a.h <= b.y + b.h + 1e-6
        ) {
          if (
            j < i ||
            Math.abs(a.w - b.w) > 1e-5 ||
            Math.abs(a.h - b.h) > 1e-5
          ) {
            contained = true;
            break;
          }
        }
      }
      if (!contained) out.push(a);
    }
    return out;
  }
}

export function computeLayout(
  stickers: StickerItem[],
  pageWmm: number,
  pageHmm: number,
  marginMm: number,
  gapMm: number,
  autoRotate: boolean
): LayoutResult {
  const usableW = Math.max(10, pageWmm - marginMm * 2);
  const usableH = Math.max(10, pageHmm - marginMm * 2);
  const usableArea = usableW * usableH;

  interface DemandItem {
    stickerId: number;
    name: string;
    w: number;
    h: number;
  }

  const demands: DemandItem[] = [];
  const skippedSet = new Set<string>();

  for (const st of stickers) {
    const hMm = st.heightCm * 10;
    const wMm = hMm * st.aspectRatio;
    const fitsNormal = wMm <= usableW + 1e-6 && hMm <= usableH + 1e-6;
    const fitsRotated = autoRotate && hMm <= usableW + 1e-6 && wMm <= usableH + 1e-6;

    if (!fitsNormal && !fitsRotated) {
      skippedSet.add(st.name);
      continue;
    }

    for (let i = 0; i < st.count; i++) {
      demands.push({ stickerId: st.id, name: st.name, w: wMm, h: hMm });
    }
  }

  // Sort largest dimension descending for tightest packing
  demands.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);

  const bins: Array<{ bin: MaxRectsBin; items: PackedItem[] }> = [];
  const addBin = () => {
    const b = {
      bin: new MaxRectsBin(marginMm, marginMm, usableW, usableH, gapMm),
      items: [] as PackedItem[],
    };
    bins.push(b);
    return b;
  };

  if (demands.length > 0) {
    addBin();
  }

  for (const d of demands) {
    let placed = false;
    for (const entry of bins) {
      const res = entry.bin.insert(d.w, d.h, autoRotate);
      if (res) {
        entry.items.push({
          stickerId: d.stickerId,
          name: d.name,
          x: res.x,
          y: res.y,
          w: res.w,
          h: res.h,
          rotated: res.rotated,
        });
        placed = true;
        break;
      }
    }
    if (!placed) {
      const fresh = addBin();
      const res = fresh.bin.insert(d.w, d.h, autoRotate);
      if (res) {
        fresh.items.push({
          stickerId: d.stickerId,
          name: d.name,
          x: res.x,
          y: res.y,
          w: res.w,
          h: res.h,
          rotated: res.rotated,
        });
      } else {
        skippedSet.add(d.name);
      }
    }
  }

  const pages: LayoutPage[] = bins.map((b, idx) => {
    const usedArea = b.items.reduce((sum, it) => sum + it.w * it.h, 0);
    return {
      pageNumber: idx + 1,
      items: b.items,
      utilization: Math.min(1, usedArea / usableArea),
    };
  });

  const totalPlaced = pages.reduce((sum, p) => sum + p.items.length, 0);
  return {
    pages,
    skipped: [...skippedSet],
    totalPlaced,
  };
}
