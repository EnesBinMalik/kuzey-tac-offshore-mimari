# Kuzey Taç: Offshore Mimari

Anatolia-Alpha açık deniz platformunda geçen, Three.js tabanlı 3D kriz yönetimi ve mühendislik simülasyonu.

## Özellikler

- Açık deniz platformu ortamı, gece/fırtına atmosferi ve etkileyici ışıklandırma
- Görev odaklı kriz yönetimi ve platform sistemleriyle etkileşim
- HUD üzerinden durum, görev ve uyarı takibi
- Three.js ile modüler sahne kurulumları (deniz, yapı, atmosfer, efektler)
- TypeScript ile ayrılmış motor, sistem ve durum modülleri

## Teknoloji Yığını

- React 19
- TypeScript
- Three.js
- Vite
- Tailwind CSS

## Kurulum

```bash
npm install
```

## Geliştirme

```bash
npm run dev
```

## Üretim Derlemesi

```bash
npm run build
npm run preview
```

## Proje Yapısı

- `src/game/OffshoreEngine.ts`: Ana motor ve sahne yönetimi
- `src/game/scene/`: Deniz, platform, atmosfer ve çevre bileşenleri
- `src/game/systems/`: Oynanış ve görev sistemleri
- `src/game/HUD.tsx`: Kullanıcı arayüzü
- `src/game/state.ts`: Durum ve görev yönetimi

## Not

Bu proje eğitim/simülasyon amaçlıdır; gerçek açık deniz operasyon güvenliği için sahada geçerli prosedürler esas alınmalıdır.

## Lisans

Bu proje MIT Lisansı ile sunulur. Ayrıntılar için `LICENSE` dosyasına bakın.

## Sahiplik ve Haklar

Telif Hakkı (c) 2026 Enes Ozturk. Tum haklari saklidir.
Bu depodaki icerik, tasarim ve uygulama varliklari Enes Ozturk'e aittir.
Izinsiz kopyalama, dagitim veya ticari kullanim icin yazar izni gerekir.

---
Hazirlayan: Enes Ozturk
