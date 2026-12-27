import type { BgRemovalConfig, OutlineConfig, PageSettings, StickerItem } from '../types';

export interface SavedStickerEntry {
  name: string;
  count: number;
  heightCm: number;
  outline: OutlineConfig;
  bgRemoval: BgRemovalConfig;
  imageDataUrl: string;
}

export interface StmkProjectFile {
  format: 'stickermaker-project';
  version: 1;
  savedAt: string;
  settings: PageSettings;
  stickers: SavedStickerEntry[];
}

function imageToDataUrl(img: HTMLImageElement): string {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, w);
  cv.height = Math.max(1, h);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/png');
}

export function exportProjectFile(stickers: StickerItem[], settings: PageSettings): void {
  const payload: StmkProjectFile = {
    format: 'stickermaker-project',
    version: 1,
    savedAt: new Date().toISOString(),
    settings,
    stickers: stickers.map((st) => ({
      name: st.name,
      count: st.count,
      heightCm: st.heightCm,
      outline: { ...st.outline },
      bgRemoval: { ...st.bgRemoval },
      imageDataUrl: imageToDataUrl(st.sourceImg),
    })),
  };

  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stickermaker_${new Date().toISOString().slice(0, 10)}.stmk`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function parseProjectFile(file: File): Promise<StmkProjectFile> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Geçersiz .stmk proje dosyası (JSON okunamadı).');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as StmkProjectFile).format !== 'stickermaker-project' ||
    !Array.isArray((parsed as StmkProjectFile).stickers) ||
    !(parsed as StmkProjectFile).settings
  ) {
    throw new Error('Bu dosya geçerli bir StickerMaker (.stmk) projesi değil.');
  }

  return parsed as StmkProjectFile;
}
