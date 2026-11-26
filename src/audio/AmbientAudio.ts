import { clamp, smooth, timeline } from '../config/timeline';

const PENTATONIC = [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];

/**
 * 零外部音频文件，纯 Web Audio API 程序化空间声场：
 * - 白昼神殿：温润极轻的古典纯五度共鸣
 * - 日蚀转场：低频暗涌 + 滚动速度滤波风声
 * - 深空星海：空灵泛音 + 悬停玻璃钟谐振
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private droneA: OscillatorNode | null = null;
  private droneB: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  enabled = false;
  private lastChimeTime = 0;

  toggle(): boolean {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  private enable(): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0001;

        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 340;
        this.filter.Q.value = 0.9;

        const droneGain = this.ctx.createGain();
        droneGain.gain.value = 0.085;

        this.droneA = this.ctx.createOscillator();
        this.droneA.type = 'sine';
        this.droneA.frequency.value = 110; // A2

        this.droneB = this.ctx.createOscillator();
        this.droneB.type = 'triangle';
        this.droneB.frequency.value = 164.81; // E3 (纯五度)

        this.subOsc = this.ctx.createOscillator();
        this.subOsc.type = 'sine';
        this.subOsc.frequency.value = 55; // A1 深空底噪
        this.subGain = this.ctx.createGain();
        this.subGain.gain.value = 0.02;

        this.droneA.connect(droneGain);
        this.droneB.connect(droneGain);
        droneGain.connect(this.filter);
        this.subOsc.connect(this.subGain);
        this.subGain.connect(this.filter);
        this.filter.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.droneA.start();
        this.droneB.start();
        this.subOsc.start();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.master!.gain.cancelScheduledValues(now);
      this.master!.gain.setTargetAtTime(0.32, now, 0.45);
      this.playChime(2);
    } catch {
      this.enabled = false;
    }
  }

  private disable(): void {
    this.enabled = false;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0001, now, 0.2);
  }

  update(progress: number, velocity: number): void {
    if (!this.enabled || !this.ctx || !this.filter || !this.subGain || !this.droneB) return;
    const now = this.ctx.currentTime;
    const eclipseAmt = smooth(timeline.eclipse[0], timeline.eclipse[1], progress);
    const speedBoost = clamp(Math.abs(velocity), 0, 2) * 210;
    // 白昼偏温暖低通(320Hz)，日蚀和星海逐渐拉开空气感(560Hz)
    const cutoff = 300 + eclipseAmt * 240 + speedBoost;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.14);
    // 深空增强低频 Sub 体积感
    this.subGain.gain.setTargetAtTime(0.025 + eclipseAmt * 0.075, now, 0.2);
    // 极微弱音高呼吸
    this.droneB.frequency.setTargetAtTime(164.81 + eclipseAmt * 0.6, now, 0.3);
  }

  playChime(index = 0): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.09) return;
    this.lastChimeTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = PENTATONIC[Math.abs(index) % PENTATONIC.length];

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.2);
  }

  setPaused(paused: boolean): void {
    if (!this.ctx || !this.enabled) return;
    if (paused && this.ctx.state === 'running') void this.ctx.suspend();
    else if (!paused && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  dispose(): void {
    this.enabled = false;
    try {
      this.droneA?.stop();
      this.droneB?.stop();
      this.subOsc?.stop();
      void this.ctx?.close();
    } catch { /* ignore */ }
    this.ctx = null;
  }
}
