import { ThrowablePropType } from '../types/game';

// HTML5 <audio> PCM WAV Synthesizer — 100% compatible with Android Chrome, Realme Browser & iOS Safari
// Generates crisp in-memory PCM WAV Data-URIs (zero external audio files required)

const SAMPLE_RATE = 22050;

type WaveType = 'triangle' | 'square' | 'noise';

interface ToneSegment {
  /** Start offset in seconds */
  t: number;
  /** Duration in seconds */
  d: number;
  /** Start frequency in Hz (ignored for noise) */
  f0: number;
  /** End frequency in Hz (ignored for noise) */
  f1?: number;
  wave: WaveType;
  /** Peak amplitude 0.0 - 0.95 */
  amp: number;
  /** Optional decay steepness (higher = faster decay) */
  decay?: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

function encodePcmWavDataUrl(samples: Float32Array, sampleRate = SAMPLE_RATE): string {
  const numSamples = samples.length;
  const dataSize = numSamples * 2; // 16-bit mono
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // Standard RIFF/WAVE PCM header
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, 1, true); // NumChannels = 1 (Mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-0.96, Math.min(0.96, samples[i]));
    const int16 = clamped < 0 ? clamped * 32768 : clamped * 32767;
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return `data:audio/wav;base64,${uint8ToBase64(new Uint8Array(buffer))}`;
}

function synthSegmentsToWavUrl(segments: ToneSegment[], totalDurationSec: number): string {
  const totalSamples = Math.max(1, Math.ceil(totalDurationSec * SAMPLE_RATE));
  const mix = new Float32Array(totalSamples);

  for (const seg of segments) {
    const startIdx = Math.max(0, Math.floor(seg.t * SAMPLE_RATE));
    const segSamples = Math.max(1, Math.floor(seg.d * SAMPLE_RATE));
    const endIdx = Math.min(totalSamples, startIdx + segSamples);
    const f1 = seg.f1 ?? seg.f0;
    const attackSamples = Math.min(Math.floor(0.006 * SAMPLE_RATE), Math.floor(segSamples * 0.2));

    let phase = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const localIdx = i - startIdx;
      const progress = segSamples > 1 ? localIdx / (segSamples - 1) : 1;

      // Fast click-free attack + natural envelope
      let env = 1;
      if (attackSamples > 0 && localIdx < attackSamples) {
        env = localIdx / attackSamples;
      } else if (seg.decay && seg.decay > 0) {
        env = Math.exp(-progress * seg.decay);
      } else {
        // Smooth tail fade on the last 18%
        env = progress > 0.82 ? (1 - progress) / 0.18 : 1 - progress * 0.35;
      }

      let raw = 0;
      if (seg.wave === 'noise') {
        // Crisp band-friendly white/gritty noise for explosions & slaps
        raw = Math.random() * 2 - 1;
      } else {
        const freq = seg.f0 + (f1 - seg.f0) * progress;
        phase += freq / SAMPLE_RATE;
        const frac = phase - Math.floor(phase);
        if (seg.wave === 'square') {
          raw = frac < 0.5 ? 0.88 : -0.88;
        } else {
          // Triangle wave: rich & punchy on mobile mono speakers without piercing harshness
          raw = 4 * Math.abs(frac - 0.5) - 1;
        }
      }

      mix[i] += raw * seg.amp * env;
    }
  }

  return encodePcmWavDataUrl(mix);
}

function buildBgmWavDataUrl(): string {
  // Cheerful, relaxed upbeat marimba/acoustic cartoon loop (~7.04s seamless)
  // Frequencies sit cleanly in mobile-speaker-friendly 260Hz - 988Hz range
  const stepDur = 0.22;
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
  const harmony = [
    392.0, 0, 523.25, 0,
    392.0, 0, 440.0, 0,
    349.23, 0, 440.0, 0,
    392.0, 0, 349.23, 0,
    392.0, 0, 523.25, 0,
    523.25, 0, 440.0, 0,
    392.0, 0, 440.0, 0,
    349.23, 0, 392.0, 0,
  ];
  const bassPulse = [
    261.63, 0, 0, 0,
    261.63, 0, 0, 0,
    220.0, 0, 0, 0,
    293.66, 0, 261.63, 0,
    261.63, 0, 0, 0,
    349.23, 0, 0, 0,
    261.63, 0, 293.66, 0,
    261.63, 0, 0, 0,
  ];

  const segments: ToneSegment[] = [];
  for (let i = 0; i < melody.length; i++) {
    const t = i * stepDur;
    if (melody[i] > 0) {
      // Bright marimba pluck
      segments.push({
        t,
        d: 0.18,
        f0: melody[i],
        wave: 'triangle',
        amp: 0.44,
        decay: 3.4,
      });
    }
    if (harmony[i] > 0) {
      // Soft acoustic chordal warmth
      segments.push({
        t,
        d: 0.2,
        f0: harmony[i],
        wave: 'triangle',
        amp: 0.24,
        decay: 2.5,
      });
    }
    if (bassPulse[i] > 0) {
      // Gentle rhythmic acoustic bass pulse
      segments.push({
        t,
        d: 0.24,
        f0: bassPulse[i],
        wave: 'triangle',
        amp: 0.22,
        decay: 2.2,
      });
    }
  }

  return synthSegmentsToWavUrl(segments, melody.length * stepDur);
}

type SfxKey =
  | 'confirm'
  | 'dice'
  | 'step'
  | 'coin'
  | 'buy'
  | 'trap_trigger'
  | 'explosion'
  | 'scold'
  | 'sticky'
  | 'trap_place'
  | 'whoosh'
  | 'impact_sendal'
  | 'impact_pot'
  | 'impact_bunga'
  | 'impact_palu'
  | 'chat'
  | 'surprise'
  | 'victory';

let unlockListenersAttached = false;

class SoundEngine {
  public muted = false;
  private wavCache: Partial<Record<SfxKey, string>> = {};
  private bgmWavUrl: string | null = null;
  private silentWavUrl: string | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmPlaying = false;
  private bgmRetryAttached = false;
  private unlocked = false;

  constructor() {
    this.attachGlobalUnlockListeners();
  }

  public attachGlobalUnlockListeners() {
    if (unlockListenersAttached || typeof document === 'undefined') return;
    unlockListenersAttached = true;

    const handleGestureUnlock = () => {
      this.unlockAudio(false);
    };

    const opts: AddEventListenerOptions = { passive: true };
    document.addEventListener('touchstart', handleGestureUnlock, opts);
    document.addEventListener('pointerdown', handleGestureUnlock, opts);
    document.addEventListener('click', handleGestureUnlock, opts);
  }

  private ensureWavBank() {
    if (typeof window === 'undefined') return;
    if (!this.silentWavUrl) {
      this.silentWavUrl = encodePcmWavDataUrl(new Float32Array(256));
    }

    if (this.wavCache.confirm) return;

    // 1. Confirmation chime ("Ting-Tung!" high, loud, crystal clear on phone speakers)
    this.wavCache.confirm = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.13, f0: 784, f1: 784, wave: 'triangle', amp: 0.9, decay: 2.2 },
        { t: 0.1, d: 0.24, f0: 1175, f1: 1175, wave: 'triangle', amp: 0.9, decay: 2.6 },
      ],
      0.36
    );

    // 2. Dice rattle (6 crisp wooden taps in 400Hz - 950Hz)
    this.wavCache.dice = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.055, f0: 520, f1: 370, wave: 'triangle', amp: 0.85, decay: 4.0 },
        { t: 0.06, d: 0.055, f0: 760, f1: 420, wave: 'square', amp: 0.8, decay: 4.5 },
        { t: 0.12, d: 0.055, f0: 610, f1: 380, wave: 'triangle', amp: 0.85, decay: 4.0 },
        { t: 0.18, d: 0.055, f0: 880, f1: 450, wave: 'square', amp: 0.8, decay: 4.5 },
        { t: 0.24, d: 0.055, f0: 670, f1: 390, wave: 'triangle', amp: 0.85, decay: 4.0 },
        { t: 0.3, d: 0.075, f0: 940, f1: 480, wave: 'triangle', amp: 0.9, decay: 3.5 },
      ],
      0.39
    );

    // 3. Footstep pop (warm bouncy pop 560Hz -> 360Hz)
    this.wavCache.step = synthSegmentsToWavUrl(
      [{ t: 0.0, d: 0.08, f0: 560, f1: 360, wave: 'triangle', amp: 0.85, decay: 3.5 }],
      0.09
    );

    // 4. Coin jingle (sparkling 988Hz + 1180Hz)
    this.wavCache.coin = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.12, f0: 988, f1: 988, wave: 'square', amp: 0.82, decay: 2.6 },
        { t: 0.08, d: 0.24, f0: 1180, f1: 1180, wave: 'triangle', amp: 0.9, decay: 2.4 },
      ],
      0.34
    );

    // 5. Property buy / upgrade (bright major triad arpeggio)
    this.wavCache.buy = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.11, f0: 523.25, wave: 'triangle', amp: 0.85, decay: 2.6 },
        { t: 0.07, d: 0.11, f0: 659.25, wave: 'triangle', amp: 0.85, decay: 2.6 },
        { t: 0.14, d: 0.22, f0: 987.77, wave: 'square', amp: 0.82, decay: 2.5 },
      ],
      0.38
    );

    // 6. Trap triggered alarm (urgent square spring)
    this.wavCache.trap_trigger = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.08, f0: 880, f1: 520, wave: 'square', amp: 0.88, decay: 2.2 },
        { t: 0.07, d: 0.08, f0: 660, f1: 420, wave: 'square', amp: 0.88, decay: 2.2 },
        { t: 0.14, d: 0.14, f0: 1046, f1: 580, wave: 'square', amp: 0.9, decay: 2.4 },
      ],
      0.3
    );

    // 7. Explosion / Petasan Kaget (gritty noise + punchy mid-low thump audible on small mono speakers)
    this.wavCache.explosion = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.38, f0: 0, wave: 'noise', amp: 0.85, decay: 3.4 },
        { t: 0.0, d: 0.26, f0: 440, f1: 160, wave: 'square', amp: 0.85, decay: 3.2 },
        { t: 0.06, d: 0.34, f0: 360, f1: 120, wave: 'triangle', amp: 0.9, decay: 2.8 },
      ],
      0.42
    );

    // 8. Scold / Omelan Tetangga (comic chattering descending square waves)
    this.wavCache.scold = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.08, f0: 540, f1: 450, wave: 'square', amp: 0.82, decay: 2.0 },
        { t: 0.09, d: 0.08, f0: 460, f1: 380, wave: 'square', amp: 0.82, decay: 2.0 },
        { t: 0.18, d: 0.08, f0: 580, f1: 470, wave: 'square', amp: 0.84, decay: 2.0 },
        { t: 0.27, d: 0.09, f0: 430, f1: 350, wave: 'square', amp: 0.82, decay: 2.2 },
      ],
      0.38
    );

    // 9. Sticky glue boing
    this.wavCache.sticky = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.12, f0: 360, f1: 820, wave: 'triangle', amp: 0.88, decay: 1.5 },
        { t: 0.12, d: 0.16, f0: 820, f1: 360, wave: 'triangle', amp: 0.85, decay: 2.6 },
      ],
      0.3
    );

    // 10. Place trap
    this.wavCache.trap_place = synthSegmentsToWavUrl(
      [{ t: 0.0, d: 0.16, f0: 400, f1: 860, wave: 'triangle', amp: 0.86, decay: 2.4 }],
      0.18
    );

    // 11. Throw prop whoosh
    this.wavCache.whoosh = synthSegmentsToWavUrl(
      [{ t: 0.0, d: 0.18, f0: 380, f1: 980, wave: 'triangle', amp: 0.84, decay: 2.2 }],
      0.2
    );

    // 12. Prop impacts (Sendal, Pot, Bunga, Palu) - plak / boing cartoon sounds
    this.wavCache.impact_sendal = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.09, f0: 0, wave: 'noise', amp: 0.88, decay: 4.6 },
        { t: 0.0, d: 0.14, f0: 660, f1: 230, wave: 'square', amp: 0.9, decay: 3.4 },
      ],
      0.16
    );

    this.wavCache.impact_pot = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.1, f0: 520, f1: 240, wave: 'square', amp: 0.88, decay: 3.6 },
        { t: 0.06, d: 0.16, f0: 360, f1: 680, wave: 'triangle', amp: 0.84, decay: 2.5 },
      ],
      0.24
    );

    this.wavCache.impact_bunga = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.09, f0: 420, f1: 880, wave: 'triangle', amp: 0.88, decay: 2.6 },
        { t: 0.09, d: 0.12, f0: 880, f1: 520, wave: 'triangle', amp: 0.84, decay: 2.8 },
      ],
      0.22
    );

    this.wavCache.impact_palu = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.08, f0: 420, f1: 180, wave: 'square', amp: 0.92, decay: 3.8 },
        { t: 0.06, d: 0.16, f0: 340, f1: 760, wave: 'triangle', amp: 0.86, decay: 2.4 },
      ],
      0.24
    );

    // Chat notification pop
    this.wavCache.chat = synthSegmentsToWavUrl(
      [{ t: 0.0, d: 0.08, f0: 660, f1: 990, wave: 'triangle', amp: 0.72, decay: 3.5 }],
      0.1
    );

    // 13. Laugh / Surprise card
    this.wavCache.surprise = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.09, f0: 523.25, wave: 'triangle', amp: 0.85, decay: 2.4 },
        { t: 0.07, d: 0.09, f0: 659.25, wave: 'triangle', amp: 0.85, decay: 2.4 },
        { t: 0.14, d: 0.09, f0: 783.99, wave: 'triangle', amp: 0.85, decay: 2.4 },
        { t: 0.21, d: 0.22, f0: 1046.5, wave: 'square', amp: 0.84, decay: 2.5 },
      ],
      0.45
    );

    // 14. Victory fanfare
    this.wavCache.victory = synthSegmentsToWavUrl(
      [
        { t: 0.0, d: 0.14, f0: 523.25, wave: 'triangle', amp: 0.88, decay: 2.0 },
        { t: 0.13, d: 0.14, f0: 659.25, wave: 'triangle', amp: 0.88, decay: 2.0 },
        { t: 0.26, d: 0.14, f0: 783.99, wave: 'triangle', amp: 0.88, decay: 2.0 },
        { t: 0.39, d: 0.48, f0: 1046.5, wave: 'square', amp: 0.86, decay: 1.8 },
      ],
      0.9
    );
  }

  private activeSfxAudios = new Set<HTMLAudioElement>();

  private playWavUrl(wavUrl: string | undefined, volume = 1.0) {
    if (this.muted || !wavUrl || typeof Audio === 'undefined') return;
    try {
      // Cap concurrent overlapping SFX elements to keep mobile memory low
      if (this.activeSfxAudios.size >= 8) {
        const oldest = this.activeSfxAudios.values().next().value;
        if (oldest) {
          oldest.pause();
          oldest.onended = null;
          oldest.onerror = null;
          oldest.removeAttribute('src');
          this.activeSfxAudios.delete(oldest);
        }
      }

      const snd = new Audio(wavUrl);
      snd.volume = Math.max(0, Math.min(1, volume));
      const cleanup = () => {
        snd.onended = null;
        snd.onerror = null;
        snd.removeAttribute('src');
        this.activeSfxAudios.delete(snd);
      };
      snd.onended = cleanup;
      snd.onerror = cleanup;
      this.activeSfxAudios.add(snd);

      const p = snd.play();
      if (p && typeof p.catch === 'function') {
        p.catch(cleanup);
      }
    } catch {
      // Ignore playback errors before gesture or if interrupted
    }
  }

  private playSfxKey(key: SfxKey) {
    if (this.muted) return;
    this.ensureWavBank();
    this.playWavUrl(this.wavCache[key], 1.0);
  }

  /**
   * Pre-builds WAV buffers and unlocks HTML5 <audio> playback on user touch/click.
   */
  public unlockAudio(playConfirmTone = false): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.ensureWavBank();

    if (playConfirmTone && !this.muted) {
      this.playWavUrl(this.wavCache.confirm, 1.0);
      this.unlocked = true;
    } else if (!this.unlocked && this.silentWavUrl) {
      try {
        const silent = new Audio(this.silentWavUrl);
        silent.volume = 0.01;
        const p = silent.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.unlocked = true;
          }).catch(() => {});
        } else {
          this.unlocked = true;
        }
      } catch {
        // ignore
      }
    }

    // If BGM was requested earlier (e.g. guest joined online room) and now user tapped, start BGM
    if (this.bgmPlaying && !this.muted) {
      this.ensureAndPlayBgmElement();
    }
  }

  /**
   * Called on "Aktifkan & Tes Suara" and primary Lobby CTA buttons.
   * Pre-unlocks all WAV audio objects and plays the bright "Ting-Tung!" chime at volume = 1.0.
   */
  public unlockAndConfirm(): void {
    this.unlockAudio(true);
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  private attachBgmAutoplayRetry() {
    if (this.bgmRetryAttached || typeof document === 'undefined') return;
    this.bgmRetryAttached = true;

    const retry = () => {
      this.bgmRetryAttached = false;
      document.removeEventListener('pointerdown', retry);
      document.removeEventListener('touchstart', retry);
      document.removeEventListener('click', retry);
      if (this.bgmPlaying && !this.muted) {
        this.startBacksound();
      }
    };

    const opts: AddEventListenerOptions = { passive: true, once: true };
    document.addEventListener('pointerdown', retry, opts);
    document.addEventListener('touchstart', retry, opts);
    document.addEventListener('click', retry, opts);
  }

  private ensureAndPlayBgmElement() {
    if (this.muted || !this.bgmPlaying || typeof Audio === 'undefined') return;
    if (!this.bgmWavUrl) {
      this.bgmWavUrl = buildBgmWavDataUrl();
    }
    if (!this.bgmAudio) {
      this.bgmAudio = new Audio(this.bgmWavUrl);
      this.bgmAudio.loop = true;
      this.bgmAudio.volume = 0.28;
    }
    if (this.bgmAudio.paused) {
      const p = this.bgmAudio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Silently handle mobile/desktop autoplay restriction and start on first Lobby touch/click
          this.attachBgmAutoplayRetry();
        });
      }
    }
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (mute) {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
    } else if (this.bgmPlaying) {
      this.ensureAndPlayBgmElement();
    }
  }

  public startBacksound() {
    this.bgmPlaying = true;
    if (!this.muted) {
      this.ensureAndPlayBgmElement();
    }
  }

  public startBgm() {
    this.startBacksound();
  }

  public stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
    }
  }

  public playConfirm() {
    this.playSfxKey('confirm');
  }

  public playDiceRoll() {
    this.playSfxKey('dice');
  }

  public playStep() {
    this.playSfxKey('step');
  }

  public playCoin() {
    this.playSfxKey('coin');
  }

  public playBuy() {
    this.playSfxKey('buy');
  }

  public playTrapTrigger() {
    this.playSfxKey('trap_trigger');
  }

  public playExplosion() {
    this.playSfxKey('explosion');
  }

  public playScold() {
    this.playSfxKey('scold');
  }

  public playSticky() {
    this.playSfxKey('sticky');
  }

  public playTrapPlace() {
    this.playSfxKey('trap_place');
  }

  public playThrowWhoosh() {
    this.playSfxKey('whoosh');
  }

  public playPropImpact(prop: ThrowablePropType) {
    if (prop === 'sendal') this.playSfxKey('impact_sendal');
    else if (prop === 'pot') this.playSfxKey('impact_pot');
    else if (prop === 'bunga') this.playSfxKey('impact_bunga');
    else this.playSfxKey('impact_palu');
  }

  public playChatPop() {
    this.playSfxKey('chat');
  }

  public playLaughSurprise() {
    this.playSfxKey('surprise');
  }

  public playVictory() {
    this.playSfxKey('victory');
  }
}

export const soundEngine = new SoundEngine();
