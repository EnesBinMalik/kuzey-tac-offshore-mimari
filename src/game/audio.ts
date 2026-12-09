/**
 * Pure Web Audio API procedural offshore storm & industrial sound synthesizer.
 * Zero external files, zero unrelated speech recordings.
 */
export class OffshoreAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous ambient loops
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private oceanGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private turbineGain: GainNode | null = null;
  private heliGain: GainNode | null = null;
  private heliFilter: BiquadFilterNode | null = null;

  // Continuous active tool loops
  private foamGain: GainNode | null = null;
  private weldGain: GainNode | null = null;
  private weldOsc: OscillatorNode | null = null;

  // Periodic timers
  private sirenTimer = 0;
  private breathTimer = 0;
  private waveCrashTimer = 3.2;
  private footstepTimer = 0;
  private valveCreakTimer = 0;
  private muted = false;
  private started = false;

  public start(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.55;
      this.masterGain.connect(this.ctx.destination);

      // 3-second seamless pink-ish noise buffer
      const sr = this.ctx.sampleRate;
      const len = sr * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
      }

      this.initAmbientLoops();
      this.initToolLoops();
      this.started = true;
    } catch {
      // Gracefully skip audio if blocked
    }
  }

  private createNoiseLoop(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuffer) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.start(0, Math.random() * 2.5);
    return src;
  }

  private initAmbientLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // 1. Storm wind howl (bandpass modulated)
    const windSrc = this.createNoiseLoop();
    if (windSrc) {
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 3.2;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.18;
      windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
    }

    // 2. Deep ocean swell rumble
    const oceanSrc = this.createNoiseLoop();
    if (oceanSrc) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 140;
      this.oceanGain = this.ctx.createGain();
      this.oceanGain.gain.value = 0.35;
      oceanSrc.connect(f).connect(this.oceanGain).connect(this.masterGain);
    }

    // 3. Heavy rain hiss
    const rainSrc = this.createNoiseLoop();
    if (rainSrc) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1650;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.08;
      rainSrc.connect(f).connect(this.rainGain).connect(this.masterGain);
    }

    // 4. High-pressure gas leak hiss (proximity driven)
    const hissSrc = this.createNoiseLoop();
    if (hissSrc) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 3400;
      f.Q.value = 1.8;
      this.hissGain = this.ctx.createGain();
      this.hissGain.gain.value = 0.0;
      hissSrc.connect(f).connect(this.hissGain).connect(this.masterGain);
    }

    // 5. Deep turbine hum (for Power Generation Deck)
    const turbOsc = this.ctx.createOscillator();
    turbOsc.type = 'sawtooth';
    turbOsc.frequency.value = 54;
    const turbFilter = this.ctx.createBiquadFilter();
    turbFilter.type = 'lowpass';
    turbFilter.frequency.value = 135;
    this.turbineGain = this.ctx.createGain();
    this.turbineGain.gain.value = 0.0;
    turbOsc.connect(turbFilter).connect(this.turbineGain).connect(this.masterGain);
    turbOsc.start();

    // 6. Rescue helicopter rotor chop (for Finale)
    const heliSrc = this.createNoiseLoop();
    if (heliSrc) {
      this.heliFilter = this.ctx.createBiquadFilter();
      this.heliFilter.type = 'lowpass';
      this.heliFilter.frequency.value = 180;
      this.heliGain = this.ctx.createGain();
      this.heliGain.gain.value = 0.0;
      heliSrc.connect(this.heliFilter).connect(this.heliGain).connect(this.masterGain);
    }
  }

  private initToolLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // Pressurized foam hose
    const foamSrc = this.createNoiseLoop();
    if (foamSrc) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1200;
      f.Q.value = 0.9;
      this.foamGain = this.ctx.createGain();
      this.foamGain.gain.value = 0;
      foamSrc.connect(f).connect(this.foamGain).connect(this.masterGain);
    }

    // Arc welder electric sizzle
    const weldSrc = this.createNoiseLoop();
    if (weldSrc) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2600;
      this.weldGain = this.ctx.createGain();
      this.weldGain.gain.value = 0;
      weldSrc.connect(f).connect(this.weldGain).connect(this.masterGain);
    }
    this.weldOsc = this.ctx.createOscillator();
    this.weldOsc.type = 'square';
    this.weldOsc.frequency.value = 112;
    const wOscGain = this.ctx.createGain();
    wOscGain.gain.value = 0.12;
    if (this.weldGain) {
      this.weldOsc.connect(wOscGain).connect(this.weldGain);
    }
    this.weldOsc.start();
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.55, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(params: {
    dt: number;
    time: number;
    exposed: boolean;
    deck: string;
    gasProximity: number;
    globalPressure: number;
    strain: number;
    movingSpeed: number;
    usingFoam: boolean;
    usingWelder: boolean;
    turningValve: boolean;
    heliProximity: number;
  }): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const {
      dt,
      time,
      exposed,
      deck,
      gasProximity,
      globalPressure,
      strain,
      movingSpeed,
      usingFoam,
      usingWelder,
      turningValve,
      heliProximity,
    } = params;

    // Wind gust modulation
    const gust = 0.5 + 0.5 * Math.sin(time * 0.41) * Math.cos(time * 0.19);
    const targetWind = exposed ? 0.16 + gust * 0.18 : 0.045 + gust * 0.03;
    this.windGain?.gain.setTargetAtTime(targetWind, now, 0.25);
    this.windFilter?.frequency.setTargetAtTime(
      exposed ? 280 + gust * 310 : 140 + gust * 60,
      now,
      0.25,
    );

    // Ocean swell rumble (louder in pontoon & open deck)
    const targetOcean = deck === 'pontoon' ? 0.52 : exposed ? 0.42 : 0.18;
    this.oceanGain?.gain.setTargetAtTime(targetOcean, now, 0.3);

    // Rain hiss
    const targetRain = exposed ? 0.11 + gust * 0.05 : deck === 'command' ? 0.025 : 0.008;
    this.rainGain?.gain.setTargetAtTime(targetRain, now, 0.2);

    // Gas leak hiss
    this.hissGain?.gain.setTargetAtTime(Math.min(0.28, gasProximity * 0.26), now, 0.12);

    // Turbine hum
    const targetTurbine = deck === 'turbine' ? 0.24 : deck === 'pontoon' ? 0.09 : 0.02;
    this.turbineGain?.gain.setTargetAtTime(targetTurbine, now, 0.3);

    // Helicopter rhythmic rotor chop
    if (this.heliGain && this.heliFilter) {
      const chop = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * 34), 2.5);
      this.heliGain.gain.setTargetAtTime(heliProximity * 0.42 * chop, now, 0.03);
      this.heliFilter.frequency.setTargetAtTime(140 + chop * 160, now, 0.03);
    }

    // Active tools
    this.foamGain?.gain.setTargetAtTime(usingFoam ? 0.28 : 0, now, 0.06);
    if (this.weldGain && this.weldOsc) {
      const flicker = usingWelder ? 0.14 + Math.random() * 0.12 : 0;
      this.weldGain.gain.setTargetAtTime(flicker, now, 0.02);
      if (usingWelder) {
        this.weldOsc.frequency.setTargetAtTime(95 + Math.random() * 85, now, 0.02);
      }
    }

    // Periodic valve wheel metallic creak
    if (turningValve) {
      this.valveCreakTimer -= dt;
      if (this.valveCreakTimer <= 0) {
        this.valveCreakTimer = 0.36;
        this.playMetalCreak();
      }
    }

    // Periodic ocean wave slamming into steel legs
    this.waveCrashTimer -= dt;
    if (this.waveCrashTimer <= 0) {
      this.waveCrashTimer = 4.5 + Math.random() * 4.5;
      this.playWaveImpact(exposed || deck === 'pontoon' ? 0.42 : 0.18);
    }

    // Heavy steel grating footsteps
    if (movingSpeed > 0.6) {
      this.footstepTimer -= dt * (movingSpeed / 4.2);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.42;
        this.playFootstep(deck === 'command');
      }
    }

    // Emergency industrial klaxon siren when pressure > 0.58
    if (globalPressure > 0.58) {
      this.sirenTimer -= dt;
      if (this.sirenTimer <= 0) {
        this.sirenTimer = globalPressure > 0.82 ? 2.6 : 4.8;
        this.playKlaxon(exposed ? 0.12 : 0.08);
      }
    }

    // Heavy breathing when exhausted / strained
    if (strain > 0.42) {
      this.breathTimer -= dt;
      if (this.breathTimer <= 0) {
        this.breathTimer = Math.max(0.85, 1.85 - strain * 0.9);
        this.playBreath(strain * 0.15);
      }
    }
  }

  public playThunder(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 2.4);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.65 * intensity, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
    src.stop(now + 2.7);
  }

  public playWaveImpact(volume = 0.35): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Sub-bass steel boom
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.8);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(volume * 0.45, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(oGain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.95);

    // Spray rush
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.exponentialRampToValueAtTime(110, now + 1.4);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(volume * 0.5, now + 0.14);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    src.connect(f).connect(nGain).connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.55);
  }

  public playKlaxon(volume = 0.1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.55);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.06);
    gain.gain.setValueAtTime(volume, now + 0.48);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(filter).connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playMetalClang(volume = 0.24): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [240, 512, 870];
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.35);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume / freqs.length, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  public playMetalCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 165 + Math.random() * 55;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.28, now + 0.14);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 620;
    f.Q.value = 6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(f).connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playEmpPulse(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playResolvedChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    // Heavy pneumatic lock + industrial dual tone confirmation
    this.playMetalClang(0.28);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now + 0.05);
    osc.frequency.setValueAtTime(660, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now + 0.05);
    osc.stop(now + 0.48);
  }

  public playRadioBeep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playFootstep(indoors: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = indoors ? 420 : 920 + Math.random() * 250;
    f.Q.value = indoors ? 2.5 : 3.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(indoors ? 0.05 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.09);
  }

  private playBreath(volume: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 680;
    f.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.7);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.started = false;
  }
}
