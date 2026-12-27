# 📘 StickerMaker

Şeffaf PNG stickerlarını **A4'e optimal şekilde dizip baskıya hazır PDF** indiren,
tek dosyalık tarayıcı uygulaması. Sunucu yok — her şey tarayıcında çalışır.

## Özellikler
- Çoklu PNG yükleme (sürükle-bırak veya tıkla)
- Sticker başına outline: açık/kapalı, renk, kalınlık (px + ≈mm karşılığı)
- Sticker başına adet ve yükseklik (cm) girişi
- Optimal yerleşim (shelf-packing): makas payı = ayarlanabilir aralık (mm)
- Taşarsa otomatik çok sayfalama + uyarı bandı
- A4 / Letter, dikey/yatay; kenar boşluğu, 150/300 dpi ve alt bilgi **Gelişmiş Seçenekler** panelinde (varsayılan kapalı)
- Kesim işaretleri (köşe braketleri) + makas kılavuz çizgileri (opsiyonel)
- Alt bilgi satırı (rasterleştirme → Türkçe karakter sorunsuz)
- pdf-lib ile baskıya hazır PDF (300 dpi hedef raster)

## Kullanım
1. PNG'leri sürükle → her kartta adet/yükseklik + outline ayarları
2. Üst barda sayfa yönünü seç; kenar/aralık/dpi/alt bilgi için **Gelişmiş seçenekler**'i aç
3. **PDF indir**

## GitHub Pages'e Yayınlama
```bash
cd smart-sticker
git init && git add . && git commit -m "sticker not defteri"
# github'da boş repo oluştur (ör. sticker-not-defteri) ve:
git remote add origin https://github.com/KULLICI/sticker-not-defteri.git
git branch -M main && git push -u origin main
```
Repo → **Settings → Pages** → Deploy from `main` / root → kaydet.
Site: `https://KULLICI.github.io/sticker-not-defteri/`

*(Alternatif: Vercel'e sürükleyip bırak — build ayarı gerekmez, tek HTML.)*

## Notlar
- Outline, kaynak çözünürlüğünde px olarak tanımlanır; hücreye ölçeklenirken oransal küçülür (≈mm karşılığını arayüzde gösterir).
- Bake için çalışma çözünürlüğü 2000 px'e kadar (çok büyük PNG'ler otomatik küçültülür).
- Test kancaları: `window.__app` ve `window.__computeLayout` konsoldan erişilebilir.

not defterinden çıkan stickerlar için · her şey tarayıcında kalır, sunucuya bir şey gitmez