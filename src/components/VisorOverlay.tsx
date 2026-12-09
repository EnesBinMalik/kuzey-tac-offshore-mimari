import { useEffect, useRef } from 'react';

interface VisorOverlayProps {
  rainExposure: number;
  heatIntensity: number;
  strainIntensity: number;
  sprayFlash: number;
  active: boolean;
}

interface Droplet {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
}

/**
 * Pure diegetic helmet visor layer: renders rolling storm rain droplets,
 * sea spray flashes, flame heat edge glow, and subtle exhaustion vignette
 * without any artificial HUD bars or boxes.
 */
export function VisorOverlay({
  rainExposure,
  heatIntensity,
  strainIntensity,
  sprayFlash,
  active,
}: VisorOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ rainExposure, heatIntensity, strainIntensity, sprayFlash, active });
  stateRef.current = { rainExposure, heatIntensity, strainIntensity, sprayFlash, active };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const droplets: Droplet[] = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.8 + Math.random() * 4.2,
      vy: 0.04 + Math.random() * 0.14,
      vx: (Math.random() - 0.35) * 0.015,
      alpha: 0,
    }));

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const s = stateRef.current;
      const rain = s.active ? s.rainExposure : 0.25;

      // Rolling helmet visor droplets
      if (rain > 0.02 || s.sprayFlash > 0.05) {
        const targetAlpha = Math.min(0.42, rain * 0.32 + s.sprayFlash * 0.35);
        for (const d of droplets) {
          d.y += d.vy * dt * (0.6 + rain * 1.4);
          d.x += d.vx * dt;
          if (d.y > 1.04) {
            d.y = -0.02;
            d.x = Math.random();
            d.r = 1.6 + Math.random() * 4.0;
          }
          // Keep center 45% clear so line-of-sight stays crisp
          const cx = Math.abs(d.x - 0.5);
          const cy = Math.abs(d.y - 0.5);
          const edgeMask = Math.min(1, Math.max(0, (Math.hypot(cx, cy) - 0.24) * 3.0));
          d.alpha += (targetAlpha * edgeMask - d.alpha) * Math.min(1, dt * 3.5);
          if (d.alpha < 0.015) continue;

          const px = d.x * w;
          const py = d.y * h;
          const grad = ctx.createRadialGradient(px - d.r * 0.25, py - d.r * 0.25, 0.3, px, py, d.r);
          grad.addColorStop(0, `rgba(220, 238, 255, ${d.alpha * 0.9})`);
          grad.addColorStop(0.7, `rgba(140, 175, 205, ${d.alpha * 0.28})`);
          grad.addColorStop(1, 'rgba(140, 175, 205, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(px, py, d.r * 0.82, d.r * 1.35, 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle thermal amber edge glow when near roaring pipe fires
      if (s.active && s.heatIntensity > 0.04) {
        const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
        rad.addColorStop(0, 'rgba(255, 110, 20, 0)');
        rad.addColorStop(1, `rgba(234, 88, 12, ${(s.heatIntensity * 0.34).toFixed(3)})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);
      }

      // Subtle physiological strain / low-stamina pulsing edge vignette
      if (s.active && s.strainIntensity > 0.32) {
        const pulse = 0.65 + 0.35 * Math.sin(now * 0.008);
        const alpha = (s.strainIntensity - 0.32) * 0.42 * pulse;
        const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
        rad.addColorStop(0, 'rgba(120, 10, 10, 0)');
        rad.addColorStop(1, `rgba(127, 29, 29, ${alpha.toFixed(3)})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);
      }

      // Brief ocean wave spray mist flash on open decks
      if (s.active && s.sprayFlash > 0.02) {
        const grad = ctx.createLinearGradient(0, h, 0, h * 0.35);
        grad.addColorStop(0, `rgba(186, 214, 232, ${(s.sprayFlash * 0.22).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(186, 214, 232, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
    />
  );
}
