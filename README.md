# Kuzey Taç: Offshore Mimari

<div align="center">

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-111111?logo=threedotjs&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-2ea44f) ![Durum-Tamamlandı](https://img.shields.io/badge/Durum-Tamamland%C4%B1-2ea44f)

**3D Açık Deniz Platformu ve Kriz Simülasyonu**

[Canlı Depo](https://github.com/EnesBinMalik/kuzey-tac-offshore-mimari) • [Sorun Bildir](https://github.com/EnesBinMalik/kuzey-tac-offshore-mimari/issues) • [Lisans](#lisans)

</div>

Anatolia-Alpha açık deniz platformunda geçen, Three.js tabanlı 3D kriz yönetimi ve mühendislik simülasyonu.

## Oyun / Uygulama Görselleri

| Giriş ekranı | Platform vardiya görünümü |
|---|---|
| ![Giriş ekranı](docs/ekran-1-giris-ekrani.png) | ![Platform vardiya görünümü](docs/ekran-2-platform-vardiya.png) |

| Görev alanı görünümü | Müdahale ve operasyon görünümü |
|---|---|
| ![Görev alanı görünümü](docs/ekran-3-gorev-alani.png) | ![Müdahale ve operasyon görünümü](docs/ekran-4-mudahale-gorunumu.png) |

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

Telif Hakkı (c) 2026 Enes Ozturk. Tüm hakları saklıdır.
Bu depodaki içerik, tasarım ve uygulama varlıkları Enes Ozturk'e aittir.
İzinsiz kopyalama, dağıtım veya ticari kullanım için yazar izni gerekir.

---
Hazırlayan: Enes Ozturk
