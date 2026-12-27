import React, { useEffect, useRef } from 'react';
import { Copy, Eraser, Scissors, Sparkles, Trash2 } from 'lucide-react';
import type { BgRemovalConfig, OutlineConfig, StickerItem } from '../types';

const COLOR_PRESETS = [
  { hex: '#ffffff', label: 'Beyaz' },
  { hex: '#fffbf0', label: 'Krem' },
  { hex: '#efe4d2', label: 'Kraft' },
  { hex: '#ffe4e6', label: 'Pastel Pembe' },
  { hex: '#e0f2fe', label: 'Buz Mavisi' },
  { hex: '#1e293b', label: 'Siyah' },
];

interface StickerCardProps {
  sticker: StickerItem;
  totalStickers: number;
  onUpdateMeta: (id: number, patch: Partial<Pick<StickerItem, 'count' | 'heightCm'>>) => void;
  onUpdateOutline: (id: number, patch: Partial<OutlineConfig>) => void;
  onUpdateBgRemoval: (id: number, patch: Partial<BgRemovalConfig>) => void;
  onApplyOutlineToAll: (outline: OutlineConfig) => void;
  onDuplicate: (id: number) => void;
  onRemove: (id: number) => void;
}

export const StickerCard: React.FC<StickerCardProps> = ({
  sticker,
  totalStickers,
  onUpdateMeta,
  onUpdateOutline,
  onUpdateBgRemoval,
  onApplyOutlineToAll,
  onDuplicate,
  onRemove,
}) => {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = thumbRef.current;
    if (!cv || !sticker.bakedCanvas) return;
    const src = sticker.bakedCanvas;
    const maxSide = 152;
    const scale = Math.min(maxSide / src.width, maxSide / src.height, 1);
    cv.width = Math.max(1, Math.round(src.width * scale));
    cv.height = Math.max(1, Math.round(src.height * scale));
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
  }, [sticker.bakedCanvas]);

  const widthCm = (sticker.heightCm * sticker.aspectRatio).toFixed(1);
  const { outline, bgRemoval } = sticker;

  return (
    <article className="sticker-card">
      <div className="card-top">
        <div className="thumb-box" title="Sticker önizleme">
          <canvas ref={thumbRef} />
        </div>

        <div className="card-meta">
          <div className="card-title-row">
            <span className="card-name" title={sticker.name}>
              {sticker.name}
            </span>
            <div className="card-actions">
              <button
                type="button"
                className="icon-btn"
                title="Stickerı çoğalt"
                onClick={() => onDuplicate(sticker.id)}
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                title="Stickerı sil"
                onClick={() => onRemove(sticker.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          <div className="dims-row">
            <div className="mini-input">
              <label>Adet</label>
              <input
                type="number"
                min={1}
                max={999}
                value={sticker.count}
                onChange={(e) =>
                  onUpdateMeta(sticker.id, {
                    count: Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)),
                  })
                }
              />
            </div>

            <div className="mini-input">
              <label>Yükseklik (cm)</label>
              <input
                type="number"
                min={1}
                max={25}
                step={0.5}
                value={sticker.heightCm}
                onChange={(e) =>
                  onUpdateMeta(sticker.id, {
                    heightCm: Math.max(1, Math.min(25, parseFloat(e.target.value) || 1)),
                  })
                }
              />
            </div>

            <span className="calc-size" title="Orantılı hesaplanan genişlik">
              ≈ {widthCm} × {sticker.heightCm.toFixed(1)} cm
            </span>
          </div>
        </div>
      </div>

      {/* Outline Controls */}
      <div className="card-section">
        <div className="section-header">
          <span
            className="switch-label"
            onClick={() => onUpdateOutline(sticker.id, { enabled: !outline.enabled })}
          >
            <span className={`switch ${outline.enabled ? 'on' : ''}`} />
            Die-Cut Outline
          </span>

          {totalStickers > 1 && (
            <button
              type="button"
              className="apply-all-btn"
              onClick={() => onApplyOutlineToAll(outline)}
              title="Bu outline ayarını listedeki tüm stickerlara uygular"
            >
              Tümüne Uygula
            </button>
          )}
        </div>

        {outline.enabled && (
          <div className="outline-controls">
            <div className="color-row">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  className={`swatch ${outline.color.toLowerCase() === p.hex ? 'active' : ''}`}
                  style={{ backgroundColor: p.hex }}
                  title={p.label}
                  onClick={() => onUpdateOutline(sticker.id, { color: p.hex })}
                />
              ))}
              <input
                type="color"
                className="color-picker-btn"
                value={outline.color}
                title="Özel outline rengi"
                onChange={(e) => onUpdateOutline(sticker.id, { color: e.target.value })}
              />

              <div className="slider-row" style={{ marginLeft: 6 }}>
                <input
                  type="range"
                  min={0.5}
                  max={6}
                  step={0.25}
                  value={outline.mm}
                  onChange={(e) =>
                    onUpdateOutline(sticker.id, { mm: parseFloat(e.target.value) })
                  }
                />
                <span className="slider-val">{outline.mm.toFixed(2).replace(/\.?0+$/, '')} mm</span>
              </div>
            </div>

            <div className="sub-toggles">
              <button
                type="button"
                className={`chip-toggle ${outline.fillHoles ? 'on' : ''}`}
                onClick={() => onUpdateOutline(sticker.id, { fillHoles: !outline.fillHoles })}
                title="Sticker içindeki küçük şeffaf boşlukları outline rengiyle doldurur"
              >
                <Sparkles size={12} />
                İç Boşlukları Doldur
              </button>

              <button
                type="button"
                className={`chip-toggle ${outline.cutLine ? 'on' : ''}`}
                onClick={() => onUpdateOutline(sticker.id, { cutLine: !outline.cutLine })}
                title="Beyaz kağıtta makasla kesimi kolaylaştırmak için dış kenara ince kesim çizgisi ekler"
              >
                <Scissors size={12} />
                Kesim Çizgisi
              </button>

              {outline.cutLine && (
                <button
                  type="button"
                  className="chip-toggle on"
                  onClick={() =>
                    onUpdateOutline(sticker.id, {
                      cutLineStyle: outline.cutLineStyle === 'dashed' ? 'solid' : 'dashed',
                    })
                  }
                  title="Kesim çizgisi stilini değiştir"
                >
                  {outline.cutLineStyle === 'dashed' ? 'Kesikli' : 'Düz Çizgi'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Background Removal Controls */}
      <div className="card-section">
        <div className="section-header">
          <span
            className="switch-label"
            onClick={() => onUpdateBgRemoval(sticker.id, { enabled: !bgRemoval.enabled })}
          >
            <span className={`switch ${bgRemoval.enabled ? 'on' : ''}`} />
            <Eraser size={14} style={{ color: 'var(--ink-muted)' }} />
            Arka Planı Sil
          </span>

          {bgRemoval.enabled && (
            <button
              type="button"
              className={`chip-toggle ${bgRemoval.edgeOnly ? 'on' : ''}`}
              onClick={() => onUpdateBgRemoval(sticker.id, { edgeOnly: !bgRemoval.edgeOnly })}
              title="Sadece dış kenarlara bağlı arka planı siler (içerdeki beyazları korur)"
            >
              {bgRemoval.edgeOnly ? 'Sadece Dış Kenar' : 'Tüm Benzer Renkler'}
            </button>
          )}
        </div>

        {bgRemoval.enabled && (
          <div className="slider-row" style={{ marginTop: 8 }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
              Hassasiyet
            </span>
            <input
              type="range"
              min={5}
              max={80}
              step={1}
              value={bgRemoval.tolerance}
              onChange={(e) =>
                onUpdateBgRemoval(sticker.id, { tolerance: parseInt(e.target.value, 10) })
              }
            />
            <span className="slider-val">{bgRemoval.tolerance}%</span>
          </div>
        )}
      </div>
    </article>
  );
};
