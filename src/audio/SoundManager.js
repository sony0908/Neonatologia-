/**
 * Sintetizador Web Audio suave para señales clínicas de Neonatología
 * (alarma de desaturación, llanto estilizado suave, arrullo, lavado, registro en ficha).
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration = 0.14, type = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSuccess() {
    this.playTone(523.25, 0.14, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.07, 0.09);
    this.playTone(783.99, 0.24, 'triangle', 0.06, 0.18);
  }

  playClick() {
    this.playTone(460, 0.06, 'sine', 0.05, 0);
  }

  playDesatAlarm() {
    this.playTone(880, 0.12, 'square', 0.035, 0);
    this.playTone(880, 0.12, 'square', 0.035, 0.17);
  }

  playBabyCry() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(510, now);
    osc.frequency.linearRampToValueAtTime(640, now + 0.18);
    osc.frequency.linearRampToValueAtTime(460, now + 0.42);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playSoothe() {
    this.playTone(392.0, 0.25, 'sine', 0.055, 0);
    this.playTone(440.0, 0.28, 'sine', 0.055, 0.16);
    this.playTone(523.25, 0.35, 'sine', 0.055, 0.32);
  }
}
