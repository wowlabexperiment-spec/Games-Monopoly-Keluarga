import { ThrowablePropType } from '../types/game';

// Web Audio API Synthesizer — Mobile-safe (Android Chrome & iOS Safari)
// Zero external audio files required.

let globalAudioCtx: AudioContext | null = null;
let silentBufferUnlocked = false;
let unlockListenersAttached = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

function playSilentUnlockBuffer(ctx: AudioContext) {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    silentBufferUnlocked = true;
  } catch {
    // Ignore if context is not yet ready to start buffer
  }
}

class SoundEngine {
  public muted = false;
  private bgmTimer: number | null = null;
  private bgmPlaying = false;
  private bgmStep = 0;

  constructor() {
    this.attachGlobalUnlockListeners();
  }

  public attachGlobalUnlockListeners() {
    if (unlockListenersAttached || typeof document === 'undefined') return;
    unlockListenersAttached = true;

    const handleFirstOrResumeGesture = () => {
      void this.unlockAudio();
    };

    const opts: AddEventListenerOptions = { passive: true };
    document.addEventListener('touchstart', handleFirstOrResumeGesture, opts);
    document.addEventListener('pointerdown', handleFirstOrResumeGesture, opts);
    document.addEventListener('click', handleFirstOrResumeGesture, opts);
  }

  private createOrGetGlobalContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!globalAudioCtx) {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return null;
      globalAudioCtx = new AudioCtx();
    }
    return globalAudioCtx;
  }

  /**
   * Initialize (lazily on user gesture), resume, and play a 1-sample silent buffer
   * to permanently unlock iOS Safari & Android Chrome Web Audio hardware.
   */
  public async unlockAudio(): Promise<AudioContext | null> {
    const ctx = this.createOrGetGlobalContext();
    if (!ctx) return null;

    let resumePromise: Promise<void> | null = null;
    if (
      ctx.state === 'suspended' ||
      (ctx.state as string) === 'interrupted'
    ) {
      resumePromise = ctx.resume();
    }

    if (!silentBufferUnlocked) {
      playSilentUnlockBuffer(ctx);
    }

    if (resumePromise) {
      try {
        await resumePromise;
      } catch {
        return null;
      }
    }

    if (ctx.state === 'running' && !silentBufferUnlocked) {
      playSilentUnlockBuffer(ctx);
    }

    return ctx;
  }

  /**
   * Called explicitly on primary Lobby CTA buttons (Mulai Permainan, Buat Room, Gabung Room, Uji Suara).
   * Unlocks AudioContext synchronously in the gesture and plays a short confirmation chime.
   */
  public async unlockAndConfirm(): Promise<void> {
    const ctx = await this.unlockAudio();
    if (!ctx || this.muted) return;
    await this.playConfirm();
  }

  public isUnlocked(): boolean {
    return Boolean(globalAudioCtx && globalAudioCtx.state === 'running');
  }

  /**
   * Ensures AudioContext is resumed before playing any sound effect.
   */
  private async getReadyCtx(): Promise<AudioContext | null> {
    if (this.muted || typeof window === 'undefined') return null;
    const audioCtx = this.createOrGetGlobalContext();
    if (!audioCtx) return null;

    if (
      audioCtx.state === 'suspended' ||
      (audioCtx.state as string) === 'interrupted'
    ) {
      try {
        await audioCtx.resume();
      } catch {
        return null;
      }
    }

    if (!silentBufferUnlocked) {
      playSilentUnlockBuffer(audioCtx);
    }

    return audioCtx;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (mute) {
      this.stopBgmLoopOnly();
    } else if (this.bgmPlaying) {
      this.startBgmLoop();
    }
  }

  // Cheerful, cozy cartoon family game BGM loop (pentatonic marimba + light bass)
  public startBgm() {
    this.bgmPlaying = true;
    if (!this.muted) {
      this.startBgmLoop();
    }
  }

  public stopBgm() {
    this.bgmPlaying = false;
    this.stopBgmLoopOnly();
  }

  private stopBgmLoopOnly() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop() {
    this.stopBgmLoopOnly();
    // C major playful bouncy 16-step melody (Hz, 0 = rest)
    const melody = [
      523.25, 0, 659.25, 783.99,
      659.25, 0, 587.33, 523.25,
      440.0, 523.25, 659.25, 0,
      587.33, 0, 392.0, 0,
      523.25, 0, 659.25, 880.0,
      783.99, 0, 659.25, 587.33,
      523.25, 587.33, 659.25, 523.25,
      392.0, 440.0, 523.25, 0,
    ];
    const bass = [
      130.81, 0, 196.0, 0,
      130.81, 0, 196.0, 0,
      110.0, 0, 164.81, 0,
      98.0, 0, 146.83, 0,
      130.81, 0, 196.0, 0,
      174.61, 0, 130.81, 0,
      146.83, 0, 196.0, 0,
      130.81, 0, 196.0, 0,
    ];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmPlaying) return;
      // Only play BGM once AudioContext has been unlocked by a user gesture
      const ctx = globalAudioCtx;
      if (!ctx || ctx.state !== 'running') return;

      const idx = this.bgmStep % melody.length;
      this.bgmStep++;
      const now = ctx.currentTime;

      const melFreq = melody[idx];
      if (melFreq > 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(melFreq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.21);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      const bassFreq = bass[idx];
      if (bassFreq > 0) {
        const oscB = ctx.createOscillator();
        const gainB = ctx.createGain();
        oscB.type = 'triangle';
        oscB.frequency.setValueAtTime(bassFreq, now);
        gainB.gain.setValueAtTime(0.001, now);
        gainB.gain.linearRampToValueAtTime(0.034, now + 0.015);
        gainB.gain.exponentialRampToValueAtTime(0.0008, now + 0.23);
        oscB.connect(gainB);
        gainB.connect(ctx.destination);
        oscB.start(now);
        oscB.stop(now + 0.24);
      }
    }, 230);
  }

  public async playConfirm() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880.0].forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public async playDiceRoll() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 + Math.random() * 260, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.045);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  public async playStep() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.07);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public async playCoin() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [987.77, 1318.51];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public async playBuy() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  // Distinct alarm/spring SFX whenever ANY trap tile is stepped on
  public async playTrapTrigger() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tones = [740, 520, 880];
    tones.forEach((freq, i) => {
      const t = now + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.06);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  public async playExplosion() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * 0.45;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] =
        (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.4);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.3);
    subGain.gain.setValueAtTime(0.4, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.33);
  }

  public async playScold() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [420, 360, 440, 320, 260];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 0.84, t + 0.07);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  public async playSticky() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.25);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public async playTrapPlace() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public async playThrowWhoosh() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.16);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public async playPropImpact(prop: ThrowablePropType) {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (prop === 'bunga' || prop === 'kado') {
      const notes =
        prop === 'bunga' ? [659.25, 783.99, 987.77] : [523.25, 659.25, 1046.5];
      notes.forEach((f, i) => {
        const t = now + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.23);
      });
    } else if (prop === 'sendal') {
      // Classic cartoon slap/whack!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      // Durian heavy spiky thud!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  public async playLaughSurprise() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public async playVictory() {
    const ctx = await this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.14 },
      { f: 659.25, t: 0.13, d: 0.14 },
      { f: 783.99, t: 0.26, d: 0.14 },
      { f: 1046.5, t: 0.4, d: 0.48 },
    ];
    melody.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.26, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }
}

export const soundEngine = new SoundEngine();
