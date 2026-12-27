import type { BgRemovalConfig } from '../types';

const MAX_WORK_DIM = 1800;

export function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Görsel yüklenemedi: ${file.name}`));
    };
    img.src = url;
  });
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Örnek görsel yüklenemedi'));
    img.src = dataUrl;
  });
}

/**
 * Prepares a working canvas from source image (capped at MAX_WORK_DIM),
 * optionally removes solid/edge-connected background, and trims transparent margins.
 */
export function prepareStickerCanvas(
  img: HTMLImageElement,
  bgRemoval: BgRemovalConfig
): HTMLCanvasElement {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = Math.min(1, MAX_WORK_DIM / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  if (bgRemoval.enabled) {
    removeBackgroundInPlace(ctx, w, h, bgRemoval.tolerance, bgRemoval.edgeOnly);
  }

  return trimTransparent(work);
}

function removeBackgroundInPlace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tolerance: number,
  edgeOnly: boolean
): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample 4 corners to find the most representative opaque background color
  const cornerCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let sr = 255;
  let sg = 255;
  let sb = 255;
  let count = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;

  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * w + cx) * 4;
    if (d[idx + 3] > 200) {
      rSum += d[idx];
      gSum += d[idx + 1];
      bSum += d[idx + 2];
      count++;
    }
  }
  if (count === 0) {
    // Already transparent at corners
    return;
  }
  sr = Math.round(rSum / count);
  sg = Math.round(gSum / count);
  sb = Math.round(bSum / count);

  // Max Euclidean RGB distance is ~441.67. Map tolerance (0..100) to 0..220
  const maxDist = (tolerance / 100) * 220;
  const featherStart = maxDist * 0.72;
  const maxDistSq = maxDist * maxDist;

  const colorDistSq = (idx: number) => {
    const dr = d[idx] - sr;
    const dg = d[idx + 1] - sg;
    const db = d[idx + 2] - sb;
    return dr * dr + dg * dg + db * db;
  };

  if (!edgeOnly) {
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      if (d[idx + 3] === 0) continue;
      const distSq = colorDistSq(idx);
      if (distSq <= maxDistSq) {
        const dist = Math.sqrt(distSq);
        if (dist <= featherStart) {
          d[idx + 3] = 0;
        } else {
          const factor = (dist - featherStart) / Math.max(1, maxDist - featherStart);
          d[idx + 3] = Math.round(d[idx + 3] * factor);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // Edge-connected flood fill (BFS)
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (d[idx + 3] === 0 || colorDistSq(idx) <= maxDistSq) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    const idx = p * 4;

    if (d[idx + 3] > 0) {
      const dist = Math.sqrt(colorDistSq(idx));
      if (dist <= featherStart) {
        d[idx + 3] = 0;
      } else {
        const factor = (dist - featherStart) / Math.max(1, maxDist - featherStart);
        d[idx + 3] = Math.round(d[idx + 3] * factor);
      }
    }

    if (x > 0) tryPush(x - 1, y);
    if (x < w - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < h - 1) tryPush(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Crops transparent borders tightly so physical sizing and packing are accurate.
 */
export function trimTransparent(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d', { willReadFrequently: true })!;
  const d = ctx.getImageData(0, 0, w, h).data;

  let top = h;
  let bottom = -1;
  let left = w;
  let right = -1;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (d[(row + x) * 4 + 3] > 12) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }

  if (bottom < top || right < left) {
    // Fully transparent fallback
    return src;
  }

  const cw = right - left + 1;
  const ch = bottom - top + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d')!.drawImage(src, left, top, cw, ch, 0, 0, cw, ch);
  return out;
}

/**
 * Generates crisp built-in sample planner stickers so users can try immediately.
 */
export function generateSampleStickers(): Array<{ name: string; dataUrl: string }> {
  const make = (
    draw: (ctx: CanvasRenderingContext2D, s: number) => void
  ): string => {
    const s = 420;
    const cv = document.createElement('canvas');
    cv.width = s;
    cv.height = s;
    const ctx = cv.getContext('2d')!;
    draw(ctx, s);
    return cv.toDataURL('image/png');
  };

  // 1. Coffee Cup
  const coffee = make((ctx, s) => {
    ctx.translate(s / 2, s / 2);
    // Steam
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (const ox of [-36, 0, 36]) {
      ctx.beginPath();
      ctx.moveTo(ox, -95);
      ctx.quadraticCurveTo(ox - 14, -125, ox + 6, -150);
      ctx.stroke();
    }
    // Cup body
    ctx.fillStyle = '#F5EBE0';
    ctx.strokeStyle = '#5C4033';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.roundRect(-85, -65, 170, 155, [14, 14, 65, 65]);
    ctx.fill();
    ctx.stroke();
    // Sleeve
    ctx.fillStyle = '#D5BDAF';
    ctx.beginPath();
    ctx.roundRect(-78, -10, 156, 56, 10);
    ctx.fill();
    ctx.stroke();
    // Handle
    ctx.beginPath();
    ctx.arc(88, 5, 36, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    // Heart on sleeve
    ctx.fillStyle = '#E07A5F';
    ctx.beginPath();
    ctx.arc(-10, 14, 12, 0, Math.PI * 2);
    ctx.arc(10, 14, 12, 0, Math.PI * 2);
    ctx.moveTo(-21, 19);
    ctx.lineTo(0, 40);
    ctx.lineTo(21, 19);
    ctx.fill();
  });

  // 2. Planner Star Badge
  const star = make((ctx, s) => {
    ctx.translate(s / 2, s / 2);
    ctx.fillStyle = '#FCD34D';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 12;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const spikes = 5;
    const outerR = 145;
    const innerR = 68;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute eyes & smile
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.arc(-26, -6, 10, 0, Math.PI * 2);
    ctx.arc(26, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 10, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  });

  // 3. Potted Plant
  const plant = make((ctx, s) => {
    ctx.translate(s / 2, s / 2 + 20);
    // Leaves
    ctx.strokeStyle = '#166534';
    ctx.lineWidth = 10;
    const drawLeaf = (cx: number, cy: number, rot: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -45, 28, 56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawLeaf(-34, -10, -0.55, '#4ADE80');
    drawLeaf(34, -10, 0.55, '#4ADE80');
    drawLeaf(0, -25, 0, '#22C55E');

    // Pot
    ctx.fillStyle = '#E07A5F';
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(-68, 15);
    ctx.lineTo(68, 15);
    ctx.lineTo(50, 118);
    ctx.lineTo(-50, 118);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pot rim
    ctx.fillStyle = '#F29B82';
    ctx.beginPath();
    ctx.roundRect(-78, -8, 156, 30, 10);
    ctx.fill();
    ctx.stroke();
  });

  return [
    { name: 'kahve-molasi', dataUrl: coffee },
    { name: 'yildiz-hedef', dataUrl: star },
    { name: 'masa-bitkisi', dataUrl: plant },
  ];
}
