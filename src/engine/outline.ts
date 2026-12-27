import type { OutlineConfig } from '../types';

const INF = 1e20;

/**
 * 1D Squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher, 2012).
 * Runs in O(n) time.
 */
function edt1d(
  f: Float32Array,
  n: number,
  d: Float32Array,
  v: Int32Array,
  z: Float32Array
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

/**
 * Computes exact 2D Euclidean distance (in pixels) from every pixel to the nearest foreground pixel.
 */
function computeDistanceField(mask: Uint8Array, w: number, h: number): Float32Array {
  const maxDim = Math.max(w, h);
  const f = new Float32Array(maxDim);
  const d = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  const grid = new Float32Array(w * h);

  // Column pass
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      f[y] = mask[y * w + x] ? 0 : INF;
    }
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) {
      grid[y * w + x] = d[y];
    }
  }

  // Row pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      f[x] = grid[row + x];
    }
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) {
      grid[row + x] = Math.sqrt(d[x]);
    }
  }

  return grid;
}

/**
 * Fills enclosed transparent holes inside a binary mask using border flood-fill.
 */
function fillEnclosedHoles(binary: Uint8Array, w: number, h: number): void {
  const total = w * h;
  const outside = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfZero = (p: number) => {
    if (!binary[p] && !outside[p]) {
      outside[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfZero(x);
    pushIfZero((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    pushIfZero(y * w);
    pushIfZero(y * w + w - 1);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pushIfZero(p - 1);
    if (x < w - 1) pushIfZero(p + 1);
    if (y > 0) pushIfZero(p - w);
    if (y < h - 1) pushIfZero(p + w);
  }

  for (let i = 0; i < total; i++) {
    if (!outside[i]) {
      binary[i] = 1;
    }
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Renders a smooth, print-accurate die-cut outline (and optional cut hairline) around a trimmed canvas.
 */
export function bakeStickerOutline(
  trimmed: HTMLCanvasElement,
  heightCm: number,
  outline: OutlineConfig
): HTMLCanvasElement {
  const artW = trimmed.width;
  const artH = trimmed.height;

  if (!outline.enabled || outline.mm <= 0) {
    const copy = document.createElement('canvas');
    copy.width = artW;
    copy.height = artH;
    copy.getContext('2d')!.drawImage(trimmed, 0, 0);
    return copy;
  }

  // Exact print-true mm -> px conversion based on target heightCm
  const totalMm = Math.max(4, heightCm * 10);
  // Clamp outline so artwork remains at least 20% of total height
  const effectiveOutlineMm = Math.min(outline.mm, totalMm * 0.4);
  const artMm = totalMm - 2 * effectiveOutlineMm;
  const pxPerMm = artH / artMm;

  const outlinePx = Math.max(1, effectiveOutlineMm * pxPerMm);
  const cutLinePx = outline.cutLine ? Math.max(1.2, 0.25 * pxPerMm) : 0;
  const pad = Math.ceil(outlinePx + cutLinePx + 4);

  const w = artW + pad * 2;
  const h = artH + pad * 2;

  // Draw artwork centered with padding
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d', { willReadFrequently: true })!;
  wCtx.drawImage(trimmed, pad, pad);

  const srcData = wCtx.getImageData(0, 0, w, h).data;
  const total = w * h;
  const mask = new Uint8Array(total);
  let hasOpaque = false;

  for (let i = 0; i < total; i++) {
    if (srcData[i * 4 + 3] >= 96) {
      mask[i] = 1;
      hasOpaque = true;
    }
  }

  if (!hasOpaque) {
    return work;
  }

  // Compute exact Euclidean distance field
  const dist = computeDistanceField(mask, w, h);

  // Build binary dilated silhouette for hole-filling if enabled
  if (outline.fillHoles) {
    const dilated = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      if (dist[i] <= outlinePx) dilated[i] = 1;
    }
    fillEnclosedHoles(dilated, w, h);
    // Re-clamp distances inside filled holes to 0 so they get full outline fill
    for (let i = 0; i < total; i++) {
      if (dilated[i] && dist[i] > outlinePx) {
        dist[i] = 0;
      }
    }
  }

  const [or, og, ob] = hexToRgb(outline.color);
  const [cr, cg, cb] = hexToRgb(outline.cutLineColor || '#94A3B8');

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const outImg = oCtx.createImageData(w, h);
  const od = outImg.data;

  const aa = 1.15;
  const outerEdge = outlinePx;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const d = dist[i];

      if (d > outerEdge + cutLinePx + aa) continue;

      // Base outline alpha (smooth anti-aliased outer edge)
      const baseAlpha = 1 - smoothstep(outerEdge - aa * 0.5, outerEdge + aa * 0.5, d);
      const p = i * 4;

      if (outline.cutLine && d >= outerEdge - cutLinePx * 0.5 - aa && d <= outerEdge + cutLinePx * 0.5 + aa) {
        // Optional dashed pattern using diagonal/grid phase
        let dashOn = true;
        if (outline.cutLineStyle === 'dashed') {
          const dashPeriod = Math.max(8, Math.round(pxPerMm * 2.5));
          dashOn = ((x + y) % dashPeriod) < dashPeriod * 0.58;
        }
        if (dashOn) {
          const lineCov =
            smoothstep(outerEdge - cutLinePx * 0.5 - aa, outerEdge - cutLinePx * 0.5, d) *
            (1 - smoothstep(outerEdge + cutLinePx * 0.5, outerEdge + cutLinePx * 0.5 + aa, d));
          const alpha = Math.max(baseAlpha, lineCov);
          const blend = lineCov;
          od[p] = Math.round(or * (1 - blend) + cr * blend);
          od[p + 1] = Math.round(og * (1 - blend) + cg * blend);
          od[p + 2] = Math.round(ob * (1 - blend) + cb * blend);
          od[p + 3] = Math.round(alpha * 255);
          continue;
        }
      }

      if (baseAlpha > 0.004) {
        od[p] = or;
        od[p + 1] = og;
        od[p + 2] = ob;
        od[p + 3] = Math.round(baseAlpha * 255);
      }
    }
  }

  oCtx.putImageData(outImg, 0, 0);
  // Composite original artwork cleanly on top of the outline
  oCtx.drawImage(work, 0, 0);
  return outCanvas;
}
