// Web Audio API synthesized sound effects for tactile card gameplay

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardTap() {
    this.playTone(520, 0.07, 'triangle', 0.06);
  }

  playEnergyAttach() {
    this.playTone(440, 0.12, 'sine', 0.07);
    this.playTone(660, 0.16, 'sine', 0.06, 0.06);
  }

  playHit(isWeakness = false) {
    this.playTone(150, 0.14, 'sawtooth', 0.09);
    this.playTone(95, 0.18, 'triangle', 0.1, 0.04);
    if (isWeakness) {
      this.playTone(740, 0.16, 'square', 0.05, 0.07);
    }
  }

  playPackRip() {
    this.playTone(330, 0.1, 'triangle', 0.07);
    this.playTone(440, 0.1, 'triangle', 0.07, 0.07);
    this.playTone(587, 0.14, 'sine', 0.08, 0.14);
  }

  playRareReveal() {
    this.playTone(523.25, 0.18, 'sine', 0.08);
    this.playTone(659.25, 0.18, 'sine', 0.08, 0.09);
    this.playTone(783.99, 0.22, 'sine', 0.09, 0.18);
    this.playTone(1046.5, 0.36, 'triangle', 0.09, 0.27);
  }

  playVictory() {
    this.playTone(523.25, 0.16, 'triangle', 0.08);
    this.playTone(659.25, 0.16, 'triangle', 0.08, 0.12);
    this.playTone(783.99, 0.16, 'triangle', 0.08, 0.24);
    this.playTone(1046.5, 0.4, 'sine', 0.1, 0.36);
  }
}

export const soundFx = new SoundEngine();
