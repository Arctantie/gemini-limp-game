import type { SoundHooks } from '../engine/match';

const MUTE_KEY = 'aviv_showdown_muted_v1';

/**
 * Lightweight 8-bit chiptune synthesizer using pure Web Audio API.
 * Unlocks cleanly on the first user gesture and never throws if audio is unavailable.
 */
export class SoundEngine implements SoundHooks {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // Ignore storage errors
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playMenuBlip();
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'square',
    volume = 0.12,
    delaySec = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  private noiseBurst(durationSec: number, filterFreq: number, volume = 0.14, delaySec = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const sampleRate = ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec + 0.01);
  }

  public playMenuBlip(): void {
    this.tone(660, 880, 0.055, 'square', 0.08);
  }

  public playMenuConfirm(): void {
    this.tone(523, 523, 0.06, 'square', 0.09, 0);
    this.tone(784, 1046, 0.11, 'square', 0.09, 0.055);
  }

  public playDialogueBlip(speakerIndex: 0 | 1): void {
    const base = speakerIndex === 0 ? 390 : 510;
    const jitter = (Math.random() - 0.5) * 65;
    this.tone(base + jitter, base + jitter + 35, 0.032, 'square', 0.045);
  }

  public playLightAttack(): void {
    this.noiseBurst(0.05, 1800, 0.09);
    this.tone(360, 170, 0.06, 'triangle', 0.08);
  }

  public playHeavyAttack(): void {
    this.noiseBurst(0.09, 950, 0.13);
    this.tone(240, 88, 0.11, 'sawtooth', 0.1);
  }

  public playHit(heavy: boolean): void {
    if (heavy) {
      this.noiseBurst(0.13, 680, 0.19);
      this.tone(180, 52, 0.15, 'square', 0.15);
      this.tone(320, 120, 0.09, 'sawtooth', 0.1, 0.02);
    } else {
      this.noiseBurst(0.07, 1300, 0.14);
      this.tone(260, 95, 0.08, 'square', 0.12);
    }
  }

  public playBlock(): void {
    this.tone(980, 1420, 0.06, 'square', 0.1);
    this.tone(640, 420, 0.07, 'triangle', 0.08, 0.02);
  }

  public playParry(): void {
    // Crisp high-pitched arcade parry chime + metallic ping
    this.tone(1318.5, 1975.5, 0.075, 'square', 0.14, 0);
    this.tone(1760, 2637, 0.14, 'triangle', 0.14, 0.045);
    this.noiseBurst(0.05, 3200, 0.09, 0);
  }

  public playDash(): void {
    this.noiseBurst(0.09, 2100, 0.11);
    this.tone(420, 960, 0.085, 'triangle', 0.09);
  }

  public playThrow(): void {
    this.noiseBurst(0.11, 760, 0.16);
    this.tone(240, 560, 0.08, 'square', 0.12, 0);
    this.tone(480, 120, 0.14, 'sawtooth', 0.14, 0.06);
  }

  public playPickup(): void {
    this.tone(587.3, 880, 0.07, 'square', 0.1, 0);
    this.tone(880, 1318.5, 0.12, 'square', 0.1, 0.065);
  }

  public playSuddenDeath(): void {
    // Urgent 3-pulse arcade alarm
    this.tone(880, 440, 0.11, 'sawtooth', 0.14, 0);
    this.tone(880, 440, 0.11, 'sawtooth', 0.14, 0.14);
    this.tone(1046.5, 523.25, 0.2, 'square', 0.15, 0.28);
  }

  public playHazardWarn(): void {
    this.tone(740, 740, 0.055, 'square', 0.075, 0);
    this.tone(988, 988, 0.065, 'square', 0.075, 0.075);
  }

  public playHazardHit(): void {
    this.noiseBurst(0.11, 880, 0.16);
    this.tone(210, 72, 0.14, 'sawtooth', 0.13);
  }

  public playJump(): void {
    this.tone(210, 560, 0.1, 'square', 0.08);
  }

  public playSpecial(type: 'special' | 'slam' | 'dash' | 'projectile' | 'uppercut'): void {
    if (type === 'special') {
      this.tone(440, 880, 0.09, 'square', 0.11, 0);
      this.tone(660, 1320, 0.14, 'square', 0.11, 0.07);
    } else if (type === 'projectile') {
      this.tone(740, 260, 0.18, 'sawtooth', 0.12);
      this.noiseBurst(0.08, 2200, 0.09);
    } else if (type === 'dash') {
      this.noiseBurst(0.14, 1600, 0.12);
      this.tone(300, 920, 0.14, 'square', 0.1);
    } else if (type === 'slam') {
      this.noiseBurst(0.22, 340, 0.22);
      this.tone(150, 40, 0.24, 'sawtooth', 0.18);
    } else if (type === 'uppercut') {
      this.tone(240, 1180, 0.2, 'square', 0.13);
      this.noiseBurst(0.12, 1900, 0.11);
    }
  }

  public playRoundStart(): void {
    this.tone(330, 330, 0.11, 'square', 0.1, 0);
    this.tone(440, 440, 0.11, 'square', 0.1, 0.13);
  }

  public playFight(): void {
    this.tone(587, 587, 0.08, 'square', 0.12, 0);
    this.tone(880, 1174, 0.22, 'square', 0.13, 0.08);
  }

  public playKo(): void {
    this.noiseBurst(0.32, 420, 0.24);
    this.tone(360, 48, 0.36, 'sawtooth', 0.18);
    this.tone(220, 38, 0.4, 'square', 0.14, 0.06);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone(freq, freq, i === 3 ? 0.32 : 0.11, 'square', 0.11, i * 0.11);
    });
  }
}
