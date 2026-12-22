export type SfxKey = 'slash' | 'hit' | 'coin' | 'levelup';

interface SfxEntry {
  ogg?: string;
  wav: string;
  volume: number;
  minIntervalMs: number;
}

const SFX_MAP: Record<SfxKey, SfxEntry> = {
  slash: { ogg: '/assets/sfx/slash.ogg', wav: '/assets/sfx/slash.wav', volume: 0.25, minIntervalMs: 120 },
  hit: { ogg: '/assets/sfx/hit.ogg', wav: '/assets/sfx/hit.wav', volume: 0.22, minIntervalMs: 75 },
  coin: { ogg: '/assets/sfx/coin.ogg', wav: '/assets/sfx/coin.wav', volume: 0.3, minIntervalMs: 90 },
  levelup: { wav: '/assets/sfx/levelup.wav', volume: 0.38, minIntervalMs: 250 },
};

/**
 * Low-latency Web Audio API SoundManager with single-fetch decoded buffer cache
 * (zero aborted range requests, seamless overlapping voices, iOS WKWebView compatible!).
 */
class SoundManager {
  private muted = false;
  private supportsOgg = false;
  private unlocked = false;
  private ctx: AudioContext | null = null;
  private buffers = new Map<SfxKey, AudioBuffer>();
  private loading = new Set<SfxKey>();
  private lastPlayed = new Map<SfxKey, number>();

  constructor() {
    if (typeof Audio !== 'undefined') {
      try {
        const probe = new Audio();
        this.supportsOgg = probe.canPlayType('audio/ogg; codecs="vorbis"') !== '';
      } catch {
        this.supportsOgg = false;
      }
    }
    if (typeof window !== 'undefined') {
      const autoUnlock = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', autoUnlock, { once: true, passive: true });
      window.addEventListener('touchstart', autoUnlock, { once: true, passive: true });
    }
  }

  /**
   * Unlocks Web Audio API on iOS Safari / WKWebView via a 1-sample silent buffer
   * inside the first user gesture or mute-toggle tap.
   */
  unlock(): void {
    const ctx = this.getContext();
    if (!ctx || this.unlocked) return;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      this.unlocked = true;
    } catch {
      // Safe no-op
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.unlock();
    this.muted = !this.muted;
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async ensureLoaded(key: SfxKey): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return cached;
    if (this.loading.has(key)) return null;

    const ctx = this.getContext();
    if (!ctx) return null;

    this.loading.add(key);
    const cfg = SFX_MAP[key];
    const src = this.supportsOgg && cfg.ogg ? cfg.ogg : cfg.wav;

    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error('Audio fetch failed');
      const ab = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      this.buffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      this.loading.delete(key);
    }
  }

  play(key: SfxKey): void {
    if (this.muted) return;
    const cfg = SFX_MAP[key];
    const now = performance.now();
    const last = this.lastPlayed.get(key) ?? 0;
    if (now - last < cfg.minIntervalMs) return;
    this.lastPlayed.set(key, now);

    const ctx = this.getContext();
    if (!ctx) return;

    const playBuf = (buffer: AudioBuffer) => {
      try {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = cfg.volume;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
      } catch {
        // Ignore playback errors
      }
    };

    const existing = this.buffers.get(key);
    if (existing) {
      playBuf(existing);
    } else {
      void this.ensureLoaded(key).then((buf) => {
        if (buf && !this.muted) playBuf(buf);
      });
    }
  }
}

export const soundManager = new SoundManager();
