import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Heavy steel deck grating texture */
export function createSteelGratingTexture(anisotropy: number, repX = 8, repY = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, 512, 512);

  // Grating recess cells
  ctx.fillStyle = '#0e131a';
  const step = 32;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
    }
  }

  // Brushed wet highlights & subtle rust variation
  ctx.strokeStyle = 'rgba(130, 152, 175, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i + 2, 0);
    ctx.lineTo(i + 2, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 2);
    ctx.lineTo(512, i + 2);
    ctx.stroke();
  }

  // Subtle welded seam plates
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 506);

  // Subtle weathered salt/rust flecks
  for (let i = 0; i < 160; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(rx) * 512;
    const py = Math.abs(ry) * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(120, 62, 28, 0.18)' : 'rgba(180, 200, 220, 0.08)';
    ctx.fillRect(px, py, 10, 4);
  }

  return finalizeColorTexture(c, anisotropy, repX, repY);
}

/** Riveted weathered offshore steel panel texture */
export function createSteelPlateTexture(
  baseHex: string,
  anisotropy: number,
  repX = 2,
  repY = 2,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeRect(258, 2, 252, 252);
  ctx.strokeRect(2, 258, 252, 252);
  ctx.strokeRect(258, 258, 252, 252);

  // Vertical salt/rain streaks
  for (let i = 0; i < 64; i++) {
    const x = ((i * 73) % 512);
    const h = 80 + ((i * 41) % 300);
    const y = ((i * 29) % 240);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, i % 4 === 0 ? 'rgba(110,55,22,0.22)' : 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 4 + (i % 5), h);
  }

  // Rivets along panel edges
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let p = 20; p < 500; p += 32) {
    ctx.beginPath();
    ctx.arc(p, 14, 3, 0, Math.PI * 2);
    ctx.arc(p, 242, 3, 0, Math.PI * 2);
    ctx.arc(p, 270, 3, 0, Math.PI * 2);
    ctx.arc(p, 498, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(c, anisotropy, repX, repY);
}

/** Yellow & black offshore hazard striping */
export function createHazardStripeTexture(anisotropy: number, repX = 4, repY = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d99a1e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#14171c';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 + 256, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeColorTexture(c, anisotropy, repX, repY);
}

/** Crisp octagonal Helideck 'H' pad marking */
export function createHelideckTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  // Dark slate non-skid anti-slip deck surface
  ctx.fillStyle = '#1f2933';
  ctx.fillRect(0, 0, 1024, 1024);

  // Radial wear sheen
  const rad = ctx.createRadialGradient(512, 512, 80, 512, 512, 500);
  rad.addColorStop(0, 'rgba(55, 72, 88, 0.35)');
  rad.addColorStop(1, 'rgba(10, 14, 18, 0.5)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Outer perimeter white line
  ctx.strokeStyle = '#d6dde4';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(512, 512, 452, 0, Math.PI * 2);
  ctx.stroke();

  // Aiming circle in high-visibility amber-yellow
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 36;
  ctx.beginPath();
  ctx.arc(512, 512, 320, 0, Math.PI * 2);
  ctx.stroke();

  // Bold white 'H'
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(362, 312, 56, 400);
  ctx.fillRect(606, 312, 56, 400);
  ctx.fillRect(362, 484, 300, 56);

  // Exact platform identity stencil
  ctx.fillStyle = '#eab308';
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ANATOLIA-ALPHA', 512, 138);
  ctx.fillStyle = 'rgba(226,232,240,0.78)';
  ctx.font = 'bold 30px "Barlow Condensed", sans-serif';
  ctx.fillText('24T  •  ENES ÖZTÜRK', 512, 916);

  return finalizeColorTexture(c, anisotropy);
}

/** Stencil bulkhead signage for ANATOLIA-ALPHA */
export function createSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 1000, 232);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 92px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, subtitle ? 105 : 128);

  if (subtitle) {
    ctx.fillStyle = accentHex;
    ctx.font = '600 40px "Barlow Condensed", sans-serif';
    ctx.fillText(subtitle, 512, 192);
  }

  return finalizeColorTexture(c, anisotropy);
}

/** Live-updating diegetic analog pressure manometer dial */
export class LiveManometerTexture {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastValue = -1;

  constructor(anisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = anisotropy;
    this.update(0.85);
  }

  public update(value01: number): void {
    const clamped = Math.max(0, Math.min(1, value01));
    if (Math.abs(clamped - this.lastValue) < 0.015) return;
    this.lastValue = clamped;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 256, 256);

    // Cream/dark industrial dial face
    ctx.fillStyle = '#0d131a';
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();

    // Zones arc (green -> amber -> red)
    const startA = Math.PI * 0.75;
    const span = Math.PI * 1.5;
    ctx.lineWidth = 18;

    ctx.strokeStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(128, 128, 94, startA, startA + span * 0.45);
    ctx.stroke();

    ctx.strokeStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(128, 128, 94, startA + span * 0.45, startA + span * 0.72);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(128, 128, 94, startA + span * 0.72, startA + span);
    ctx.stroke();

    // Tick marks
    ctx.strokeStyle = '#e2e8f0';
    for (let i = 0; i <= 12; i++) {
      const a = startA + (span * i) / 12;
      const inner = i % 3 === 0 ? 68 : 78;
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
      ctx.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106);
      ctx.stroke();
    }

    // Label
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAR', 128, 178);
    ctx.fillStyle = clamped > 0.7 ? '#ef4444' : clamped > 0.45 ? '#f59e0b' : '#22c55e';
    ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
    ctx.fillText(Math.round(clamped * 420).toString(), 128, 206);

    // Needle
    const na = startA + span * clamped;
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128 - Math.cos(na) * 18, 128 - Math.sin(na) * 18);
    ctx.lineTo(128 + Math.cos(na) * 86, 128 + Math.sin(na) * 86);
    ctx.stroke();

    // Center cap
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(128, 128, 12, 0, Math.PI * 2);
    ctx.fill();

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/** Live-updating Command Deck main wall schematic screen */
export class LiveSchematicDisplay {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(anisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = anisotropy;
  }

  public update(
    time: number,
    deckStatus: Array<{ name: string; active: number; total: number }>,
    globalPressure: number,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, 1024, 512);

    // Blueprint grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1024; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y < 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }

    // Header bar
    ctx.fillStyle = '#0f2233';
    ctx.fillRect(0, 0, 1024, 64);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 32px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ANATOLIA-ALPHA  —  ANA BASINÇ VE KRİZ ŞEMASI', 28, 43);

    // Cross-section platform diagram (left side)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    // Derrick silhouette
    ctx.beginPath();
    ctx.moveTo(210, 220);
    ctx.lineTo(240, 100);
    ctx.lineTo(270, 220);
    ctx.stroke();
    // Deck bands
    const bandY = [130, 185, 240, 305, 385];
    deckStatus.forEach((d, idx) => {
      const y = bandY[idx] ?? 380;
      const critical = d.active > 0;
      const pulse = critical ? 0.55 + 0.45 * Math.sin(time * 6 + idx) : 1;
      ctx.fillStyle = critical
        ? `rgba(239, 68, 68, ${0.28 * pulse})`
        : 'rgba(34, 197, 94, 0.22)';
      ctx.strokeStyle = critical ? '#ef4444' : '#22c55e';
      ctx.lineWidth = 2.5;
      ctx.fillRect(90, y, 300, 42);
      ctx.strokeRect(90, y, 300, 42);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 22px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(d.name, 106, y + 28);

      ctx.textAlign = 'right';
      ctx.fillStyle = critical ? '#fca5a5' : '#86efac';
      ctx.fillText(critical ? `${d.active} ALARM` : 'NORMAL', 376, y + 28);
    });

    // Right side: Storm Radar & Total Pressure Arc
    const rcx = 760;
    const rcy = 275;
    const rr = 148;
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.lineWidth = 2;
    for (const frac of [0.33, 0.66, 1]) {
      ctx.beginPath();
      ctx.arc(rcx, rcy, rr * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Sweep arm
    const sweep = (time * 1.4) % (Math.PI * 2);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(sweep) * rr, rcy + Math.sin(sweep) * rr);
    ctx.stroke();

    // Global pressure meter bar (bottom)
    ctx.fillStyle = '#0d1b28';
    ctx.fillRect(450, 445, 530, 34);
    ctx.fillStyle = globalPressure > 0.7 ? '#ef4444' : globalPressure > 0.45 ? '#f59e0b' : '#22c55e';
    ctx.fillRect(450, 445, 530 * Math.max(0.05, Math.min(1, globalPressure)), 34);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(450, 445, 530, 34);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 24px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`KUYU BASINCI: ${Math.round(globalPressure * 420)} BAR`, 450, 434);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
