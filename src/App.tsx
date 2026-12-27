import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileImage,
  FolderOpen,
  Moon,
  Save,
  Sparkles,
  Sticker,
  Sun,
  Upload,
} from 'lucide-react';
import type { BgRemovalConfig, OutlineConfig, PageSettings, StickerItem } from './types';
import {
  generateSampleStickers,
  loadImageFromDataUrl,
  loadImageFromFile,
  prepareStickerCanvas,
} from './engine/imagePrep';
import { bakeStickerOutline } from './engine/outline';
import { computeLayout, getPageDimensionsMm } from './engine/layout';
import { exportStickerPdf } from './engine/pdfExport';
import { exportProjectFile, parseProjectFile } from './engine/projectFile';
import { SettingsBar } from './components/SettingsBar';
import { StickerCard } from './components/StickerCard';
import { PreviewPane } from './components/PreviewPane';

const DEFAULT_OUTLINE: OutlineConfig = {
  enabled: true,
  color: '#ffffff',
  mm: 2.25,
  fillHoles: true,
  cutLine: true,
  cutLineColor: '#cbd5e1',
  cutLineStyle: 'dashed',
};

const DEFAULT_BG_REMOVAL: BgRemovalConfig = {
  enabled: false,
  tolerance: 22,
  edgeOnly: true,
};

const DEFAULT_SETTINGS: PageSettings = {
  pageSize: 'a4',
  orientation: 'portrait',
  marginMm: 10,
  gapMm: 4,
  dpi: 300,
  autoRotate: true,
  cropMarks: true,
  cellGuides: false,
  showPageNumbers: false,
  footerText: '',
};

export const App: React.FC = () => {
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [settings, setSettings] = useState<PageSettings>(DEFAULT_SETTINGS);
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('stickermaker-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    try {
      localStorage.setItem('stickermaker-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const seqRef = useRef(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const createStickerItem = useCallback(
    (
      name: string,
      sourceImg: HTMLImageElement,
      sourceUrl: string,
      outline: OutlineConfig = { ...DEFAULT_OUTLINE },
      bgRemoval: BgRemovalConfig = { ...DEFAULT_BG_REMOVAL },
      count = 1,
      heightCm = 4.5
    ): StickerItem => {
      const trimmedCanvas = prepareStickerCanvas(sourceImg, bgRemoval);
      const bakedCanvas = bakeStickerOutline(trimmedCanvas, heightCm, outline);
      const aspectRatio = bakedCanvas.width / Math.max(1, bakedCanvas.height);

      return {
        id: seqRef.current++,
        name,
        sourceImg,
        sourceUrl,
        trimmedCanvas,
        bakedCanvas,
        aspectRatio,
        count,
        heightCm,
        outline,
        bgRemoval,
      };
    },
    []
  );

  const handleImportProject = useCallback(
    async (file: File) => {
      setStatusError(null);
      try {
        const data = await parseProjectFile(file);
        const restored: StickerItem[] = [];
        for (const entry of data.stickers) {
          const img = await loadImageFromDataUrl(entry.imageDataUrl);
          restored.push(
            createStickerItem(
              entry.name,
              img,
              entry.imageDataUrl,
              { ...DEFAULT_OUTLINE, ...entry.outline },
              { ...DEFAULT_BG_REMOVAL, ...entry.bgRemoval },
              entry.count,
              entry.heightCm
            )
          );
        }
        setSettings((prev) => ({ ...prev, ...data.settings }));
        setStickers(restored);
      } catch (err) {
        setStatusError(
          err instanceof Error ? err.message : 'Proje dosyası (.stmk) yüklenemedi.'
        );
      }
    },
    [createStickerItem]
  );

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList) return;
      const allFiles = Array.from(fileList);
      const stmkFile = allFiles.find((f) => f.name.toLowerCase().endsWith('.stmk'));
      if (stmkFile) {
        await handleImportProject(stmkFile);
        return;
      }

      const files = allFiles.filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;

      setStatusError(null);
      const added: StickerItem[] = [];
      for (const file of files) {
        try {
          const { img, url } = await loadImageFromFile(file);
          const cleanName = file.name.replace(/\.[a-z0-9]+$/i, '');
          added.push(createStickerItem(cleanName, img, url));
        } catch (err) {
          setStatusError(err instanceof Error ? err.message : 'Görsel yüklenirken hata oluştu.');
        }
      }
      if (added.length > 0) {
        setStickers((prev) => [...prev, ...added]);
      }
    },
    [createStickerItem, handleImportProject]
  );

  const handleLoadSamples = useCallback(async () => {
    setStatusError(null);
    const samples = generateSampleStickers();
    const added: StickerItem[] = [];
    for (const sample of samples) {
      const img = await loadImageFromDataUrl(sample.dataUrl);
      added.push(createStickerItem(sample.name, img, sample.dataUrl));
    }
    setStickers((prev) => [...prev, ...added]);
  }, [createStickerItem]);

  const updateMeta = useCallback(
    (id: number, patch: Partial<Pick<StickerItem, 'count' | 'heightCm'>>) => {
      setStickers((prev) =>
        prev.map((st) => {
          if (st.id !== id) return st;
          const nextHeight = patch.heightCm ?? st.heightCm;
          // Re-bake outline if height changed so mm thickness stays print-accurate
          if (patch.heightCm !== undefined && patch.heightCm !== st.heightCm && st.outline.enabled) {
            const bakedCanvas = bakeStickerOutline(st.trimmedCanvas, nextHeight, st.outline);
            return {
              ...st,
              ...patch,
              bakedCanvas,
              aspectRatio: bakedCanvas.width / Math.max(1, bakedCanvas.height),
            };
          }
          return { ...st, ...patch };
        })
      );
    },
    []
  );

  const updateOutline = useCallback((id: number, patch: Partial<OutlineConfig>) => {
    setStickers((prev) =>
      prev.map((st) => {
        if (st.id !== id) return st;
        const nextOutline = { ...st.outline, ...patch };
        const bakedCanvas = bakeStickerOutline(st.trimmedCanvas, st.heightCm, nextOutline);
        return {
          ...st,
          outline: nextOutline,
          bakedCanvas,
          aspectRatio: bakedCanvas.width / Math.max(1, bakedCanvas.height),
        };
      })
    );
  }, []);

  const updateBgRemoval = useCallback((id: number, patch: Partial<BgRemovalConfig>) => {
    setStickers((prev) =>
      prev.map((st) => {
        if (st.id !== id) return st;
        const nextBg = { ...st.bgRemoval, ...patch };
        const trimmedCanvas = prepareStickerCanvas(st.sourceImg, nextBg);
        const bakedCanvas = bakeStickerOutline(trimmedCanvas, st.heightCm, st.outline);
        return {
          ...st,
          bgRemoval: nextBg,
          trimmedCanvas,
          bakedCanvas,
          aspectRatio: bakedCanvas.width / Math.max(1, bakedCanvas.height),
        };
      })
    );
  }, []);

  const applyOutlineToAll = useCallback((sourceOutline: OutlineConfig) => {
    setStickers((prev) =>
      prev.map((st) => {
        const nextOutline = { ...sourceOutline };
        const bakedCanvas = bakeStickerOutline(st.trimmedCanvas, st.heightCm, nextOutline);
        return {
          ...st,
          outline: nextOutline,
          bakedCanvas,
          aspectRatio: bakedCanvas.width / Math.max(1, bakedCanvas.height),
        };
      })
    );
  }, []);

  const duplicateSticker = useCallback(
    (id: number) => {
      setStickers((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        if (idx < 0) return prev;
        const orig = prev[idx];
        const copy = createStickerItem(
          `${orig.name} (kopya)`,
          orig.sourceImg,
          orig.sourceUrl,
          { ...orig.outline },
          { ...orig.bgRemoval },
          orig.count,
          orig.heightCm
        );
        const next = [...prev];
        next.splice(idx + 1, 0, copy);
        return next;
      });
    },
    [createStickerItem, handleImportProject]
  );

  const removeSticker = useCallback((id: number) => {
    setStickers((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target && target.sourceUrl.startsWith('blob:')) {
        const stillUsed = prev.some((s) => s.id !== id && s.sourceUrl === target.sourceUrl);
        if (!stillUsed) URL.revokeObjectURL(target.sourceUrl);
      }
      return prev.filter((s) => s.id !== id);
    });
  }, []);

  const layout = useMemo(() => {
    const dims = getPageDimensionsMm(settings.pageSize, settings.orientation);
    return computeLayout(
      stickers,
      dims.w,
      dims.h,
      settings.marginMm,
      settings.gapMm,
      settings.autoRotate
    );
  }, [stickers, settings]);

  const handleExport = async () => {
    if (stickers.length === 0 || layout.totalPlaced === 0) return;
    setIsExporting(true);
    setStatusError(null);
    try {
      await exportStickerPdf(stickers, layout, settings);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'PDF oluşturulurken beklenmeyen bir hata oluştu.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const totalCount = stickers.reduce((acc, s) => acc + s.count, 0);

  return (
    <>
      <header className="studio-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-mark">
              <Sticker size={20} />
            </div>
            <div>
              <div className="brand-title">StickerMaker</div>
            </div>
          </div>

          <div className="header-stats">
            {stickers.length > 0 && (
              <div className="stat-pill">
                <span>
                  <strong>{stickers.length}</strong> çeşit
                </span>
                <span>·</span>
                <span>
                  <strong>{totalCount}</strong> adet
                </span>
                <span>·</span>
                <span>
                  <strong>{layout.pages.length}</strong> sayfa
                </span>
              </div>
            )}

            <button
              type="button"
              className="btn-secondary"
              onClick={() => projectInputRef.current?.click()}
              title="Kaydedilmiş .stmk proje dosyasını aç"
            >
              <FolderOpen size={15} />
              Aç (.stmk)
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={stickers.length === 0}
              onClick={() => exportProjectFile(stickers, settings)}
              title="Tüm stickerları ve ayarları .stmk dosyası olarak kaydet"
            >
              <Save size={15} />
              Kaydet
            </button>

            <input
              ref={projectInputRef}
              type="file"
              accept=".stmk,application/json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportProject(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              className="theme-btn"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Açık temaya geç' : 'Koyu temaya geç'}
              aria-label={darkMode ? 'Açık temaya geç' : 'Koyu temaya geç'}
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              className="btn-primary"
              disabled={stickers.length === 0 || layout.totalPlaced === 0 || isExporting}
              onClick={handleExport}
            >
              <Download size={16} />
              {isExporting ? 'PDF Hazırlanıyor...' : 'Baskı PDF İndir'}
            </button>
          </div>
        </div>
      </header>

      <main className="studio-wrap">
        <SettingsBar
          settings={settings}
          onChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        />

        {statusError && (
          <div className="banner warn" style={{ marginBottom: 16 }}>
            {statusError}
          </div>
        )}

        <div className="workspace">
          <section>
            <div className="col-header">
              <h2 className="col-title">
                <FileImage size={18} /> Stickerlarım
              </h2>
              {stickers.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} /> Görsel Ekle
                </button>
              )}
            </div>

            <div
              className={`dropzone ${isDragging ? 'dragging' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragEnter={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
            >
              <div className="dropzone-icon">
                <Upload size={20} />
              </div>
              <h3>PNG, JPG veya WebP görselleri sürükleyin</h3>
              <p>Şeffaf PNG doğrudan kesilir; düz arka planlı görselleri tek tıkla silebilirsiniz.</p>

              <div className="dropzone-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Dosya Seç
                </button>
                <button type="button" className="btn-secondary" onClick={handleLoadSamples}>
                  <Sparkles size={14} /> Örneklerle Dene
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                hidden
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="sticker-list">
              {stickers.map((st) => (
                <StickerCard
                  key={st.id}
                  sticker={st}
                  totalStickers={stickers.length}
                  onUpdateMeta={updateMeta}
                  onUpdateOutline={updateOutline}
                  onUpdateBgRemoval={updateBgRemoval}
                  onApplyOutlineToAll={applyOutlineToAll}
                  onDuplicate={duplicateSticker}
                  onRemove={removeSticker}
                />
              ))}
            </div>
          </section>

          <PreviewPane stickers={stickers} layout={layout} settings={settings} />
        </div>
      </main>
    </>
  );
};
