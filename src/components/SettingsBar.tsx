import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crop,
  Grid,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { Orientation, PageSettings, PageSizeId } from '../types';

interface SettingsBarProps {
  settings: PageSettings;
  onChange: (patch: Partial<PageSettings>) => void;
}

export const SettingsBar: React.FC<SettingsBarProps> = ({ settings, onChange }) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <section className="settings-bar" aria-label="Sayfa ve baskı ayarları">
      <div className="settings-row">
        <div className="field">
          <span className="field-label">Kağıt Boyutu</span>
          <select
            className="select-ctrl"
            value={settings.pageSize}
            onChange={(e) => onChange({ pageSize: e.target.value as PageSizeId })}
          >
            <option value="a4">A4 (210 × 297 mm)</option>
            <option value="a5">A5 (148 × 210 mm)</option>
            <option value="a6">A6 (105 × 148 mm)</option>
            <option value="b6">B6 (125 × 176 mm)</option>
            <option value="letter">Letter (215.9 × 279.4 mm)</option>
          </select>
        </div>

        <div className="field">
          <span className="field-label">Yönelim</span>
          <div className="seg-group">
            {(['portrait', 'landscape'] as Orientation[]).map((ori) => (
              <button
                key={ori}
                type="button"
                className={`seg-btn ${settings.orientation === ori ? 'active' : ''}`}
                onClick={() => onChange({ orientation: ori })}
              >
                {ori === 'portrait' ? 'Dikey' : 'Yatay'}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Yerleşim &amp; Kesim</span>
          <div className="toggle-pills">
            <label
              className={`pill-check ${settings.autoRotate ? 'checked' : ''}`}
              title="Kağıda daha fazla sticker sığdırmak için 90° döndürür"
            >
              <input
                type="checkbox"
                checked={settings.autoRotate}
                onChange={(e) => onChange({ autoRotate: e.target.checked })}
              />
              <RefreshCw size={14} />
              90° Akıllı Döndür
            </label>

            <label
              className={`pill-check ${settings.cropMarks ? 'checked' : ''}`}
              title="Sayfa köşelerine kesim hizalama işaretleri ekler"
            >
              <input
                type="checkbox"
                checked={settings.cropMarks}
                onChange={(e) => onChange({ cropMarks: e.target.checked })}
              />
              <Crop size={14} />
              Köşe İşaretleri
            </label>

            <label
              className={`pill-check ${settings.cellGuides ? 'checked' : ''}`}
              title="Her sticker kutusunun etrafına kesikli kılavuz çizer"
            >
              <input
                type="checkbox"
                checked={settings.cellGuides}
                onChange={(e) => onChange({ cellGuides: e.target.checked })}
              />
              <Grid size={14} />
              Kutu Kılavuzu
            </label>
          </div>
        </div>

        <button
          type="button"
          className="adv-toggle"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <SlidersHorizontal size={14} />
          Gelişmiş
          {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {showAdvanced && (
        <div className="adv-drawer">
          <div className="field">
            <span className="field-label">Sayfa Kenar Boşluğu (mm)</span>
            <input
              type="number"
              className="input-ctrl"
              style={{ width: 92 }}
              min={2}
              max={35}
              step={1}
              value={settings.marginMm}
              onChange={(e) =>
                onChange({
                  marginMm: Math.max(2, Math.min(35, Number(e.target.value) || 8)),
                })
              }
            />
          </div>

          <div className="field">
            <span className="field-label">Makas Payı / Aralık (mm)</span>
            <input
              type="number"
              className="input-ctrl"
              style={{ width: 92 }}
              min={0}
              max={25}
              step={0.5}
              value={settings.gapMm}
              onChange={(e) =>
                onChange({
                  gapMm: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                })
              }
            />
          </div>

          <div className="field">
            <span className="field-label">Baskı Çözünürlüğü</span>
            <select
              className="select-ctrl"
              value={settings.dpi}
              onChange={(e) => onChange({ dpi: Number(e.target.value) as 150 | 300 })}
            >
              <option value={300}>300 DPI (Yüksek Baskı Kalitesi)</option>
              <option value={150}>150 DPI (Hızlı Taslak)</option>
            </select>
          </div>

          <div className="field" style={{ flex: 1, minWidth: 180 }}>
            <span className="field-label">Sayfa Alt Bilgisi (Opsiyonel)</span>
            <input
              type="text"
              className="input-ctrl"
              placeholder="Örn: Ajanda Stickerlarım"
              value={settings.footerText}
              onChange={(e) => onChange({ footerText: e.target.value })}
            />
          </div>

          <div className="field">
            <span className="field-label">Sayfa Numarası</span>
            <label className={`pill-check ${settings.showPageNumbers ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={settings.showPageNumbers}
                onChange={(e) => onChange({ showPageNumbers: e.target.checked })}
              />
              Sayfa No Yazdır
            </label>
          </div>
        </div>
      )}
    </section>
  );
};
