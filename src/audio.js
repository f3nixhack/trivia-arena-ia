/**
 * Motor de audio sintético nativo con Web Audio API (0 KB dependencias externas).
 * Soporta efectos de UI, Trivia (rachas), Quórum, Escudo Chat y SFX + pulso Synthwave de Roof Runner.
 */

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.synthTimer = null;
    this.synthStep = 0;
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

  tone(freq, startOffset, duration, { type = 'triangle', gain = 0.12, endFreq = null } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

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
        this.tone(523.25, 0, 0.055, { gain: 0.08 });
      } else if (type === 'correct') {
        const boost = 1 + Math.min(streak - 1, 5) * 0.05;
        this.tone(587.33 * boost, 0, 0.1, { gain: 0.12 });
        this.tone(783.99 * boost, 0.07, 0.12, { gain: 0.13 });
        this.tone(1046.5 * boost, 0.14, 0.22, { gain: 0.14 });
      } else if (type === 'wrong') {
        this.tone(220, 0, 0.14, { type: 'sawtooth', gain: 0.08 });
        this.tone(164.81, 0.11, 0.24, { type: 'sawtooth', gain: 0.08 });
      } else if (type === 'tick') {
        this.tone(880, 0, 0.04, { type: 'sine', gain: 0.065 });
      } else if (type === 'powerup') {
        this.tone(440, 0, 0.08, { type: 'sine', gain: 0.11 });
        this.tone(659.25, 0.06, 0.08, { type: 'sine', gain: 0.11 });
        this.tone(987.77, 0.12, 0.16, { type: 'sine', gain: 0.12 });
      } else if (type === 'finish') {
        this.tone(523.25, 0, 0.18, { gain: 0.12 });
        this.tone(659.25, 0.1, 0.18, { gain: 0.12 });
        this.tone(783.99, 0.2, 0.22, { gain: 0.13 });
        this.tone(1046.5, 0.3, 0.4, { gain: 0.15 });
      } else if (type === 'jump') {
        this.tone(280, 0, 0.13, { type: 'triangle', gain: 0.11, endFreq: 660 });
      } else if (type === 'slide') {
        this.tone(360, 0, 0.11, { type: 'sine', gain: 0.09, endFreq: 160 });
      } else if (type === 'coin') {
        this.tone(987.77, 0, 0.06, { type: 'sine', gain: 0.1 });
        this.tone(1318.5, 0.055, 0.12, { type: 'sine', gain: 0.11 });
      } else if (type === 'crash') {
        this.tone(180, 0, 0.28, { type: 'sawtooth', gain: 0.11, endFreq: 52 });
      } else if (type === 'typewriter') {
        // Clic seco de máquina de escribir
        this.tone(1450 + Math.random() * 250, 0, 0.025, { type: 'square', gain: 0.045, endFreq: 680 });
      } else if (type === 'stamp') {
        // Golpe contundente de sello de tinta
        this.tone(150, 0, 0.12, { type: 'triangle', gain: 0.17, endFreq: 55 });
        this.tone(420, 0.015, 0.05, { type: 'square', gain: 0.05, endFreq: 180 });
      } else if (type === 'card') {
        this.tone(320, 0, 0.08, { type: 'sine', gain: 0.06, endFreq: 520 });
      }
    } catch {}
  }

  /**
   * Pulso bajo synthwave retro 80s súper sutil para Roof Runner (generado por código).
   */
  startSynthwaveLoop() {
    this.stopSynthwaveLoop();
    if (!this.enabled) return;
    const bassNotes = [110, 110, 130.81, 110, 146.83, 146.83, 130.81, 98];
    this.synthStep = 0;
    this.synthTimer = setInterval(() => {
      if (!this.enabled) return;
      const freq = bassNotes[this.synthStep % bassNotes.length];
      this.tone(freq, 0, 0.15, { type: 'sawtooth', gain: 0.032 });
      if (this.synthStep % 2 === 0) {
        this.tone(freq * 2, 0.09, 0.08, { type: 'triangle', gain: 0.022 });
      }
      this.synthStep += 1;
    }, 235);
  }

  stopSynthwaveLoop() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopSynthwaveLoop();
    } else {
      this.unlock();
      this.play('click');
    }
    return this.enabled;
  }
}

export const soundEngine = new SoundEngine();
