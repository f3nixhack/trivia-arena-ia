/**
 * Motor de audio sintético nativo con Web Audio API (~1.5 KB, 0 dependencias externas).
 * Reemplaza a Tone.js (150 KB) y funciona al instante en Telegram WebView iOS/Android.
 */

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  tone(freq, startOffset, duration, { type = 'triangle', gain = 0.14 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(type, streak = 1) {
    if (!this.enabled) return;
    try {
      if (type === 'click') {
        this.tone(523.25, 0, 0.06, { gain: 0.09 });
      } else if (type === 'correct') {
        // Sube el tono sutilmente con la racha para feedback adictivo
        const boost = 1 + Math.min(streak - 1, 5) * 0.05;
        this.tone(587.33 * boost, 0, 0.1, { gain: 0.13 });
        this.tone(783.99 * boost, 0.07, 0.12, { gain: 0.14 });
        this.tone(1046.5 * boost, 0.14, 0.22, { gain: 0.15 });
      } else if (type === 'wrong') {
        this.tone(220, 0, 0.14, { type: 'sawtooth', gain: 0.08 });
        this.tone(164.81, 0.11, 0.24, { type: 'sawtooth', gain: 0.08 });
      } else if (type === 'tick') {
        this.tone(880, 0, 0.04, { type: 'sine', gain: 0.07 });
      } else if (type === 'powerup') {
        this.tone(440, 0, 0.08, { type: 'sine', gain: 0.12 });
        this.tone(659.25, 0.06, 0.08, { type: 'sine', gain: 0.12 });
        this.tone(987.77, 0.12, 0.16, { type: 'sine', gain: 0.13 });
      } else if (type === 'finish') {
        this.tone(523.25, 0, 0.18, { gain: 0.13 });
        this.tone(659.25, 0.1, 0.18, { gain: 0.13 });
        this.tone(783.99, 0.2, 0.22, { gain: 0.14 });
        this.tone(1046.5, 0.3, 0.4, { gain: 0.16 });
      }
    } catch {
      // Ignorar silenciosamente si el WebView bloquea audio
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.unlock();
      this.play('click');
    }
    return this.enabled;
  }
}

export const soundEngine = new SoundEngine();
