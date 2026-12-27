export type PageSizeId = 'a4' | 'a5' | 'a6' | 'b6' | 'letter';
export type Orientation = 'portrait' | 'landscape';

export interface OutlineConfig {
  enabled: boolean;
  color: string;
  /** Thickness in print millimeters */
  mm: number;
  /** Fill enclosed transparent holes inside the silhouette */
  fillHoles: boolean;
  /** Add a thin outer cut hairline around the outline for hand-cutting on white paper */
  cutLine: boolean;
  cutLineColor: string;
  cutLineStyle: 'solid' | 'dashed';
}

export interface BgRemovalConfig {
  enabled: boolean;
  /** Color distance tolerance (0-100) */
  tolerance: number;
  /** Only remove background connected to image borders (preserves interior whites) */
  edgeOnly: boolean;
}

export interface StickerItem {
  id: number;
  name: string;
  sourceImg: HTMLImageElement;
  sourceUrl: string;
  /** Trimmed & optionally background-removed canvas (tightly cropped to artwork + 0 pad) */
  trimmedCanvas: HTMLCanvasElement;
  /** Final baked canvas with padding, die-cut outline, and optional cut hairline */
  bakedCanvas: HTMLCanvasElement;
  /** Physical width/height ratio of the baked sticker */
  aspectRatio: number;
  count: number;
  /** Target print height in cm (includes outline if enabled) */
  heightCm: number;
  outline: OutlineConfig;
  bgRemoval: BgRemovalConfig;
}

export interface PageSettings {
  pageSize: PageSizeId;
  orientation: Orientation;
  marginMm: number;
  gapMm: number;
  dpi: 150 | 300;
  autoRotate: boolean;
  cropMarks: boolean;
  cellGuides: boolean;
  showPageNumbers: boolean;
  footerText: string;
}

export interface PackedItem {
  stickerId: number;
  name: string;
  /** Top-left position in mm */
  x: number;
  y: number;
  /** Placed dimensions in mm (swapped if rotated 90 deg) */
  w: number;
  h: number;
  rotated: boolean;
}

export interface LayoutPage {
  pageNumber: number;
  items: PackedItem[];
  utilization: number; // 0..1
}

export interface LayoutResult {
  pages: LayoutPage[];
  skipped: string[];
  totalPlaced: number;
}
