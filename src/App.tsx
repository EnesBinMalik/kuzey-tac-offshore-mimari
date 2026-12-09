/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Flashlight,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { VisorOverlay } from './components/VisorOverlay';
import { OffshoreEngine } from './game/OffshoreEngine';
import { DECKS, DeckId, DiegeticSnapshot, TOOL_LABELS, ToolId } from './game/types';

const INITIAL_SNAPSHOT: DiegeticSnapshot = {
  phase: 'title',
  currentDeck: 'command',
  deckExposed: true,
  activeTool: 'wrench',
  headlampOn: true,
  cameraMode: 'third',
  rainExposure: 0.3,
  heatIntensity: 0,
  strainIntensity: 0,
  sprayFlash: 0,
  lightningFlash: 0,
  globalPressure: 0.62,
  promptKey: null,
  promptAction: null,
  promptToolMismatch: null,
  promptProgress: 0,
  radioText: null,
  resolvedCount: 0,
  totalCrises: 11,
  finaleUnlocked: false,
  muted: false,
  pointerLocked: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OffshoreEngine | null>(null);
  const [snap, setSnap] = useState<DiegeticSnapshot>(INITIAL_SNAPSHOT);
  const [dockOpen, setDockOpen] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new OffshoreEngine(mount, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;

    const onToggleDock = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' || e.code === 'Tab') {
        e.preventDefault();
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onToggleDock);

    return () => {
      window.removeEventListener('keydown', onToggleDock);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const toolIcons: Record<ToolId, typeof Wrench> = {
    wrench: Wrench,
    foam: Flame,
    welder: Zap,
    emp: Zap,
  };

  const activeDeckMeta = DECKS.find((d) => d.id === snap.currentDeck) ?? DECKS[0];
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - snap.promptProgress);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060a10] text-slate-100">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full cursor-crosshair"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Diegetic helmet visor effects (rain droplets, spray, heat shimmer, strain vignette) */}
      <VisorOverlay
        rainExposure={snap.rainExposure}
        heatIntensity={snap.heatIntensity}
        strainIntensity={snap.strainIntensity}
        sprayFlash={snap.sprayFlash}
        active={snap.phase === 'playing'}
      />

      {/* =================================================================
          OPENING TITLE SCREEN (Helideck midnight storm hero camera)
          Exact Turkish typography & signature locked to Enes Öztürk
      ================================================================== */}
      {snap.phase === 'title' && (
        <main className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#050910]/88 via-[#050910]/45 to-transparent p-8 sm:p-14 lg:p-20">
          {/* Top quiet signature */}
          <div className="animate-title-enter max-w-2xl">
            <p className="font-display text-sm font-semibold tracking-[0.22em] text-amber-400/95 sm:text-base">
              ENES ÖZTÜRK SUNAR — ANATOLIA-ALPHA DENİZ PLATFORMU
            </p>
          </div>

          {/* Center-left monumental title & primary CTA */}
          <div className="my-auto max-w-xl">
            <h1 className="font-display animate-title-enter text-5xl font-bold leading-[0.96] tracking-tight text-slate-50 text-balance sm:text-7xl lg:text-[5.25rem]">
              KUZEY TAÇ: OFFSHORE MİMARI
            </h1>
            <p className="animate-title-enter-delayed mt-6 max-w-lg text-base leading-relaxed text-slate-200/90 sm:text-lg">
              &ldquo;Fırtına altındaki sondaj kulesinin basıncını dengele, kopan yüksek gerilim hatlarını onar ve platformu çöküşten kurtar.&rdquo;
            </p>

            <div className="animate-title-enter-late pointer-events-auto mt-10 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => engineRef.current?.startShift()}
                className="font-display cursor-pointer bg-amber-500 px-9 py-3.5 text-xl font-bold tracking-[0.12em] text-slate-950 transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
              >
                VARDİYAYA BAŞLA
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={snap.muted ? 'Sesi Aç' : 'Sesi Kapat'}
                className="flex h-12 w-12 cursor-pointer items-center justify-center border border-white/20 bg-black/50 text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-300"
              >
                {snap.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Bottom quiet attribution */}
          <div className="animate-title-enter-late flex items-center gap-3 text-xs tracking-wider text-slate-400">
            <span>Anatolia-Alpha Deniz Platformu</span>
            <span aria-hidden="true">·</span>
            <span>Baş Mühendis Enes Öztürk</span>
          </div>
        </main>
      )}

      {/* =================================================================
          PURE DIEGETIC ZERO-UI GAMEPLAY LAYER
          No health bars, no stat boxes, no FPS/coordinates/debug text.
      ================================================================== */}
      {snap.phase === 'playing' && (
        <>
          {/* Whisper-minimal center aim dot */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            {snap.promptAction ? (
              <div className="flex flex-col items-center gap-2">
                <div className="relative flex h-12 w-12 items-center justify-center">
                  <svg className="h-12 w-12 -rotate-90" viewBox="0 0 52 52">
                    <circle
                      cx="26"
                      cy="26"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="26"
                      cy="26"
                      r={ringRadius}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="3"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="font-display absolute text-sm font-bold text-amber-300">
                    {snap.promptKey}
                  </span>
                </div>
                <span className="font-display text-base font-semibold tracking-wide text-slate-50 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
                  {snap.promptAction}
                </span>
                {snap.promptToolMismatch && (
                  <span className="text-xs text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] whitespace-nowrap">
                    [{TOOL_LABELS[snap.promptToolMismatch].key}] {TOOL_LABELS[snap.promptToolMismatch].name}
                  </span>
                )}
              </div>
            ) : (
              <div className="h-1.5 w-1.5 rounded-full bg-white/55" />
            )}
          </div>

          {/* Fading chest-radio audio dispatch subtitle (only while active) */}
          {snap.radioText && (
            <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 max-w-2xl -translate-x-1/2 px-6 text-center">
              <p className="font-display text-lg font-medium tracking-wide text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                {snap.radioText}
              </p>
            </div>
          )}

          {/* Discreet pause trigger in top-right (zero bars, zero clutter) */}
          <div className="fixed right-5 top-5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => engineRef.current?.setPhase('paused')}
              aria-label="Duraklat"
              className="flex h-10 w-10 cursor-pointer items-center justify-center bg-black/45 text-slate-300 transition-colors hover:bg-black/75 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Collapsible Bottom Control Dock (collapsed by default for pure Zero-UI) */}
          <div className="fixed bottom-4 left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setDockOpen((prev) => !prev)}
              className="flex cursor-pointer items-center gap-1.5 bg-[#080d14]/80 px-3.5 py-1 text-xs font-medium tracking-wide text-slate-300 transition-colors hover:text-amber-300 whitespace-nowrap"
            >
              {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{dockOpen ? 'Kontrolleri Gizle (H)' : `${activeDeckMeta.index}. ${activeDeckMeta.nameTr} · Ekipman (H)`}</span>
            </button>

            {dockOpen && (
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-3 border border-white/12 bg-[#080d14]/92 px-4 py-2.5">
                {/* 4 Engineering Tools */}
                <div className="flex items-center gap-1">
                  {(['wrench', 'foam', 'welder', 'emp'] as ToolId[]).map((tId) => {
                    const Icon = toolIcons[tId];
                    const active = snap.activeTool === tId;
                    return (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => engineRef.current?.setTool(tId)}
                        className={`flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{TOOL_LABELS[tId].key}. {TOOL_LABELS[tId].name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="h-5 w-px bg-white/12" aria-hidden="true" />

                {/* 5 Seamless Platform Layers (Service Lift Quick Access) */}
                <div className="flex items-center gap-1">
                  {DECKS.map((d) => {
                    const active = snap.currentDeck === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => engineRef.current?.travelToDeck(d.id as DeckId)}
                        title={d.nameTr}
                        className={`cursor-pointer px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-slate-200 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        Kat {d.index}
                      </button>
                    );
                  })}
                </div>

                <div className="h-5 w-px bg-white/12" aria-hidden="true" />

                {/* Camera, Headlamp & Audio toggles */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleCameraMode()}
                    title="Kamera (V)"
                    className="flex cursor-pointer items-center gap-1 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/12 whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{snap.cameraMode === 'third' ? '3. Şahıs' : 'Vizör'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHeadlamp()}
                    title="Baret Feneri (F)"
                    className={`flex cursor-pointer items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 ${
                      snap.headlampOn
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Flashlight className="h-3.5 w-3.5" />
                    <span>Fener</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleMute()}
                    title="Ses (M)"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center bg-white/5 text-slate-200 hover:bg-white/12"
                  >
                    {snap.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* =================================================================
          PAUSE MENU (ESC)
      ================================================================== */}
      {snap.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050910]/85 p-6">
          <div className="w-full max-w-lg border border-white/12 bg-[#0a111b] p-8">
            <p className="font-display text-xs font-semibold tracking-[0.2em] text-amber-400">
              ANATOLIA-ALPHA DENİZ PLATFORMU
            </p>
            <h2 className="font-display mt-1 text-4xl font-bold text-slate-50">
              VARDİYA DURAKLATILDI
            </h2>

            <div className="mt-6 space-y-2 border-y border-white/10 py-5 text-sm text-slate-300">
              <div className="flex justify-between">
                <span>Hareket / Koşu / Zıplama</span>
                <span className="font-medium text-slate-100">WASD · Shift · Boşluk</span>
              </div>
              <div className="flex justify-between">
                <span>Kamera Bakış</span>
                <span className="font-medium text-slate-100">Fare Sürükle</span>
              </div>
              <div className="flex justify-between">
                <span>Etkileşim / Ekipman Kullan</span>
                <span className="font-medium text-slate-100">E veya Sol Tık (Basılı Tut)</span>
              </div>
              <div className="flex justify-between">
                <span>Mühendislik Teçhizatı</span>
                <span className="font-medium text-slate-100">1 – 4 veya Fare Tekerleği</span>
              </div>
              <div className="flex justify-between">
                <span>Kamera / Fener / Ekipman Barı</span>
                <span className="font-medium text-slate-100">V · F · H</span>
              </div>
              <div className="flex justify-between">
                <span>Servis Asansörü (5 Katman)</span>
                <span className="font-medium text-slate-100">F1 – F5</span>
              </div>
              <div className="flex justify-between pt-2 text-amber-300">
                <span>Çözülen Krizler</span>
                <span className="font-semibold tabular-nums">
                  {snap.resolvedCount} / {snap.totalCrises}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('playing')}
                className="font-display flex-1 cursor-pointer bg-amber-500 px-6 py-3 text-lg font-bold tracking-wider text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                DEVAM ET
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartShift()}
                className="flex cursor-pointer items-center gap-2 border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:bg-white/12 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Yeniden Başlat</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          VICTORY / HELICOPTER EVACUATION FINALE SCREEN
      ================================================================== */}
      {snap.phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050910]/86 p-8 text-center">
          <div className="max-w-xl">
            <p className="font-display text-sm font-semibold tracking-[0.22em] text-amber-400">
              ENES ÖZTÜRK — ANATOLIA-ALPHA DENİZ PLATFORMU
            </p>
            <h2 className="font-display mt-3 text-5xl font-bold text-slate-50 sm:text-6xl">
              PLATFORM KURTARILDI
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Kuyu basıncı dengelendi, gaz kulesi tahliyesi tamamlandı ve Baş Mühendis Enes Öztürk fırtınadan tahliye helikopteriyle güvenli şekilde ayrıldı.
            </p>
            <p className="mt-4 text-sm text-amber-300 tabular-nums">
              Tamamlanan Mühendislik Müdahalesi: {snap.resolvedCount} / {snap.totalCrises}
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.restartShift()}
              className="font-display mt-8 cursor-pointer bg-amber-500 px-9 py-3.5 text-xl font-bold tracking-[0.12em] text-slate-950 transition-colors hover:bg-amber-400"
            >
              YENİ VARDİYA
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
