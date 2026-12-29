import { GameSettings } from '../types';

/**
 * Procedural zero-asset Web Audio API soundscape.
 * Starts strictly after a user gesture. Supports master, ambience, effects volumes and mute.
 */
export class ValleyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private cascade: GainNode | null = null;
  private started = false;
  private stepAccum = 0;

  unlock(settings: GameSettings) {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      this.applySettings(settings);
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.ambGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.ambGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Shared white noise buffer for wind, river, and gentle footsteps
      const bufferLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Wind bed (bandpass-filtered soft breeze)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.4;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.08;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ambGain);
      windSrc.start();

      // River & waterfall bed (lower warm rushing noise)
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuf;
      riverSrc.loop = true;
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'lowpass';
      riverFilter.frequency.value = 620;
      this.riverGain = ctx.createGain();
      this.riverGain.gain.value = 0.0;
      riverSrc.connect(riverFilter);
      riverFilter.connect(this.riverGain);
      this.riverGain.connect(this.ambGain);
      const spray = ctx.createBiquadFilter();
      spray.type = 'bandpass';
      spray.frequency.value = 1850;
      spray.Q.value = 0.58;
      this.cascade = ctx.createGain();
      this.cascade.gain.value = 0;
      riverSrc.connect(spray).connect(this.cascade).connect(this.ambGain);
      riverSrc.start();

      // Bicycle tire rolling hum
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 260;
      tireFilter.Q.value = 2.2;
      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0.0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.sfxGain);
      tireSrc.start();

      this.started = true;
      this.applySettings(settings);
    } catch {
      // Ignore blocked audio contexts cleanly
    }
  }

  applySettings(settings: GameSettings) {
    if (!this.ctx || !this.masterGain || !this.ambGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master * 0.55, now, 0.08);
    this.ambGain.gain.setTargetAtTime(settings.ambienceVolume, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(settings.effectsVolume, now, 0.08);
  }

  updateSpatial(
    dt: number,
    riverDistEdge: number,
    windStrength: number,
    onBike: boolean,
    speed: number,
    onFootMoving: boolean,
    falls = Infinity,
    daylight = 1,
    winter = false,
    rowing = false,
    rain = 0,
  ) {
    if (!this.started || !this.ctx || !this.windGain || !this.riverGain || !this.tireGain || !this.windFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const splash = rowing ? Math.min(1, speed / 11) * (0.54 + 0.46 * Math.sin(now * 6)) : 0;
    const spray = rain * (winter ? 0.014 : 0.076) + splash * 0.12;
    this.cascade?.gain.setTargetAtTime(spray + 0.19 * Math.max(0, 1 - falls / 43) ** 2, now, 0.28);
    const riverProx = Math.max(0, 1 - Math.max(0, riverDistEdge) / 48);
    this.riverGain.gain.setTargetAtTime(riverProx * riverProx * (0.24 + 0.16 * splash), now, 0.15);

    const wTarget = 0.04 + rain * (0.055 + 0.025 * Math.sin(now * 1.4)) + Math.min(0.16, windStrength * 0.09);
    this.windGain.gain.setTargetAtTime(wTarget, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(210 + windStrength * 180 + daylight * 48 + (winter ? 165 : 0), now, 0.25);

    const tireTarget = onBike ? Math.min(0.16, (speed / 10) * 0.14) : 0;
    this.tireGain.gain.setTargetAtTime(tireTarget, now, 0.12);

    if (onFootMoving && speed > 0.4) {
      this.stepAccum += dt * (speed > 3 ? 3.1 : 1.9);
      if (this.stepAccum >= 1) {
        this.stepAccum -= 1;
        this.playStep(speed > 3 ? 0.09 : 0.055);
      }
    } else {
      this.stepAccum = 0.4;
    }
  }

  // A single inharmonic glass resonance on entering a hidden garden.
  wonder() {
    if (!this.ctx || !this.ambGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    for (const f of [670, 1583, 2651]) {
      const resonator = ctx.createOscillator(),
        env = ctx.createGain();
      resonator.frequency.value = f;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime((0.065 * 670) / f, t + 0.023);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      resonator.connect(env).connect(this.ambGain);
      resonator.start(t);
      resonator.stop(t + 2.3);
    }
  }

  private playStep(vol: number) {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 28, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playBell() {
    if (!this.started || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Classic bright brass double-ring bicycle bell!
    [0, 0.14].forEach((offset) => {
      const t = now + offset;
      const osc1 = this.ctx!.createOscillator();
      const osc2 = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2180, t);
      osc2.frequency.setValueAtTime(3290, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
      osc1.connect(g);
      osc2.connect(g);
      g.connect(this.sfxGain!);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.7);
      osc2.stop(t + 0.7);
    });
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.ambGain = null;
    this.sfxGain = null;
    this.windGain = null;
    this.riverGain = null;
    this.tireGain = null;
    this.windFilter = null;
    this.started = false;
  }
}
