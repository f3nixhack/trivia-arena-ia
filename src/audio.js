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
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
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
      } else if (type === 'nearmiss') {
        const boost = 1 + Math.min(streak - 1, 5) * 0.1;
        this.tone(660 * boost, 0, 0.07, { type: 'triangle', gain: 0.11, endFreq: 1120 * boost });
        this.tone(990 * boost, 0.05, 0.09, { type: 'sine', gain: 0.09, endFreq: 1380 * boost });
      } else if (type === 'nitro') {
        this.tone(180, 0, 0.28, { type: 'sawtooth', gain: 0.09, endFreq: 720 });
        this.tone(360, 0.04, 0.25, { type: 'triangle', gain: 0.07, endFreq: 980 });
      } else if (type === 'fuel') {
        this.tone(523.25, 0, 0.07, { type: 'sine', gain: 0.1 });
        this.tone(783.99, 0.065, 0.09, { type: 'sine', gain: 0.11 });
        this.tone(1046.5, 0.13, 0.13, { type: 'sine', gain: 0.11 });
      } else if (type === 'beep') {
        this.tone(520, 0, 0.12, { type: 'square', gain: 0.07 });
      } else if (type === 'go') {
        this.tone(1046.5, 0, 0.34, { type: 'square', gain: 0.09, endFreq: 1174 });
      } else if (type === 'lap') {
        this.tone(659.25, 0, 0.08, { type: 'triangle', gain: 0.12 });
        this.tone(880, 0.075, 0.1, { type: 'triangle', gain: 0.12 });
        this.tone(1318.5, 0.15, 0.2, { type: 'triangle', gain: 0.13 });
      } else if (type === 'drift') {
        this.tone(240 + Math.random() * 80, 0, 0.08, { type: 'sawtooth', gain: 0.032, endFreq: 160 });
      } else if (type === 'laser') {
        this.tone(920, 0, 0.055, { type: 'square', gain: 0.04, endFreq: 340 });
      } else if (type === 'explode') {
        this.tone(150, 0, 0.19, { type: 'sawtooth', gain: 0.1, endFreq: 42 });
        this.tone(95, 0.02, 0.22, { type: 'triangle', gain: 0.09, endFreq: 34 });
      } else if (type === 'emp') {
        this.tone(680, 0, 0.42, { type: 'sine', gain: 0.12, endFreq: 85 });
        this.tone(1200, 0.03, 0.35, { type: 'triangle', gain: 0.08, endFreq: 180 });
      } else if (type === 'waka') {
        this.tone(streak % 2 === 0 ? 310 : 410, 0, 0.05, { type: 'triangle', gain: 0.06, endFreq: streak % 2 === 0 ? 440 : 280 });
      } else if (type === 'ghost_eat') {
        this.tone(523.25, 0, 0.07, { type: 'square', gain: 0.08 });
        this.tone(783.99, 0.06, 0.08, { type: 'square', gain: 0.09 });
        this.tone(1174.66, 0.12, 0.16, { type: 'square', gain: 0.09 });
      }
    } catch {}
  }

  /**
   * Motor sintetizado continuo que ajusta su frecuencia según las RPM del auto (0..1).
   */
  setEngineRpm(rpmRatio = 0.2, active = true) {
    if (!this.enabled || !active) {
      this.stopEngineSound();
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const clamped = Math.max(0.05, Math.min(1.3, Number(rpmRatio || 0.2)));
      const freq = 58 + clamped * 135;

      if (!this.engineOsc) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.034, ctx.currentTime + 0.08);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        this.engineOsc = osc;
        this.engineFilter = filter;
        this.engineGain = gain;
      } else {
        this.engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.045);
        this.engineFilter.frequency.setTargetAtTime(240 + clamped * 520, ctx.currentTime, 0.05);
      }
    } catch {}
  }

  stopEngineSound() {
    try {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      }
      if (this.engineOsc) {
        const osc = this.engineOsc;
        setTimeout(() => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {}
        }, 90);
      }
    } catch {}
    this.engineOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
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
      this.stopEngineSound();
    } else {
      this.unlock();
      this.play('click');
    }
    return this.enabled;
  }
}

export const soundEngine = new SoundEngine();
