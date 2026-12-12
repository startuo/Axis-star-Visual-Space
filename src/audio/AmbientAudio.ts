import { bell, clamp, smooth, timeline } from '../config/timeline';

const PENTATONIC = [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];

/**
 * V2.4 零外部音频文件 · 纯 Web Audio API 电影级空间声场：
 * - 程序化 2.6 秒立体声大教堂卷积混响（ConvolverNode），模拟万神殿石穹声学空间
 * - 三声部微失谐古典五度/九度温暖铺底 + 深空 Sub 低频共振
 * - 速度与粒子旋涡联动的粉红噪声空气风声（丝滑穿梭感）
 * - 里程碑事件声效：穿越胜利女神→大卫粒子形变泛音扫频、日蚀 1mm 临界低频冲击（带防抖冷却）
 * - 悬停画廊/恒星时的双泛音琉璃钟鸣（汇入大教堂混响尾音）
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private airGain: GainNode | null = null;
  private shimmerGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private droneA: OscillatorNode | null = null;
  private droneB: OscillatorNode | null = null;
  private droneC: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;

  enabled = false;
  private lastChimeTime = 0;
  private lastImpactTime = -10;
  private lastMorphCueTime = -10;
  private prevProgress = -1;

  toggle(): boolean {
    if (!this.enabled) this.enable();
    else this.disable();
    return this.enabled;
  }

  private createCathedralImpulse(ctx: AudioContext, seconds = 2.6, decay = 3.2): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // 轻微低通滤波模拟石质穹顶对高频的自然吸收
        const white = Math.random() * 2 - 1;
        prev = prev * 0.62 + white * 0.38;
        const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.018));
        data[i] = prev * env * 0.42;
      }
    }
    return buf;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 3.0): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.032;
      b6 = white * 0.115926;
    }
    return buf;
  }

  private enable(): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        this.master = ctx.createGain();
        this.master.gain.value = 0.0001;
        this.master.connect(ctx.destination);

        // 1. 大教堂立体声卷积混响总线
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createCathedralImpulse(ctx, 2.6, 3.1);
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.44;
        this.reverbSend = ctx.createGain();
        this.reverbSend.gain.value = 1.0;
        this.reverbSend.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(this.master);

        // 2. 古典五度/九度温暖铺底声部
        this.padFilter = ctx.createBiquadFilter();
        this.padFilter.type = 'lowpass';
        this.padFilter.frequency.value = 320;
        this.padFilter.Q.value = 0.85;

        const padDry = ctx.createGain();
        padDry.gain.value = 0.58;
        this.padFilter.connect(padDry);
        padDry.connect(this.master);
        this.padFilter.connect(this.reverbSend);

        const droneGain = ctx.createGain();
        droneGain.gain.value = 0.075;
        droneGain.connect(this.padFilter);

        this.droneA = ctx.createOscillator();
        this.droneA.type = 'sine';
        this.droneA.frequency.value = 110; // A2

        this.droneB = ctx.createOscillator();
        this.droneB.type = 'triangle';
        this.droneB.frequency.value = 165.15; // E3 微失谐自然合唱感

        this.droneC = ctx.createOscillator();
        this.droneC.type = 'sine';
        this.droneC.frequency.value = 246.94; // B3 九度星海泛音
        this.shimmerGain = ctx.createGain();
        this.shimmerGain.gain.value = 0.012;
        this.droneC.connect(this.shimmerGain);
        this.shimmerGain.connect(this.padFilter);

        this.subOsc = ctx.createOscillator();
        this.subOsc.type = 'sine';
        this.subOsc.frequency.value = 55; // A1 深空底噪
        this.subGain = ctx.createGain();
        this.subGain.gain.value = 0.025;
        this.subOsc.connect(this.subGain);
        this.subGain.connect(this.padFilter);

        this.droneA.connect(droneGain);
        this.droneB.connect(droneGain);

        // 3. 随滚动速度与粒子旋涡呼吸的粉红噪声空气风声
        this.noiseSource = ctx.createBufferSource();
        this.noiseSource.buffer = this.createPinkNoiseBuffer(ctx, 3.0);
        this.noiseSource.loop = true;

        this.airFilter = ctx.createBiquadFilter();
        this.airFilter.type = 'bandpass';
        this.airFilter.frequency.value = 320;
        this.airFilter.Q.value = 1.4;

        this.airGain = ctx.createGain();
        this.airGain.gain.value = 0.008;

        this.noiseSource.connect(this.airFilter);
        this.airFilter.connect(this.airGain);
        this.airGain.connect(this.reverbSend);
        this.airGain.connect(this.master);

        this.droneA.start();
        this.droneB.start();
        this.droneC.start();
        this.subOsc.start();
        this.noiseSource.start();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.master!.gain.cancelScheduledValues(now);
      this.master!.gain.setTargetAtTime(0.36, now, 0.45);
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

  private triggerEclipseImpact(): void {
    if (!this.ctx || !this.master || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 2.2) return;
    this.lastImpactTime = now;

    // 汉斯·季默式温厚低频脉冲（68Hz -> 36Hz）+ 鎏金泛音钟鸣
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 1.35);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    osc.connect(gain);
    gain.connect(this.master);
    gain.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 2.2);

    this.playChime(5);
  }

  private triggerMorphShimmer(): void {
    if (!this.ctx || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMorphCueTime < 2.0) return;
    this.lastMorphCueTime = now;

    const notes = [392.0, 587.33];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.042, t0 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      osc.connect(gain);
      gain.connect(this.reverbSend!);
      osc.start(t0);
      osc.stop(t0 + 1.7);
    });
  }

  update(progress: number, velocity: number): void {
    if (!this.enabled || !this.ctx || !this.padFilter || !this.subGain || !this.airFilter || !this.airGain || !this.shimmerGain || !this.droneB) {
      this.prevProgress = progress;
      return;
    }
    const now = this.ctx.currentTime;
    const eclipseAmt = smooth(timeline.eclipse[0], timeline.eclipse[1], progress);
    const morphWave = bell(0.165, 0.218, 0.245, 0.288, progress);
    const speed = clamp(Math.abs(velocity), 0, 2.2);

    // 暗殿低通温暖(290Hz) -> 粒子形变微抬空气感 -> 深空星海通透拉开(580Hz)
    const cutoff = 290 + eclipseAmt * 260 + morphWave * 160 + speed * 190;
    this.padFilter.frequency.setTargetAtTime(cutoff, now, 0.14);
    this.subGain.gain.setTargetAtTime(0.028 + eclipseAmt * 0.072 + morphWave * 0.02, now, 0.22);
    this.shimmerGain.gain.setTargetAtTime(0.010 + eclipseAmt * 0.036 + morphWave * 0.018, now, 0.28);
    this.droneB.frequency.setTargetAtTime(165.15 + eclipseAmt * 0.45, now, 0.3);

    // 空气风声随滚动速度与粒子旋涡细腻起伏
    this.airFilter.frequency.setTargetAtTime(280 + speed * 420 + morphWave * 360 + eclipseAmt * 180, now, 0.12);
    this.airGain.gain.setTargetAtTime(0.008 + speed * 0.036 + morphWave * 0.028, now, 0.14);

    // 里程碑穿越声效（仅在真实滚动穿越阈值时触发一次）
    if (this.prevProgress >= 0 && Math.abs(progress - this.prevProgress) < 0.08) {
      if ((this.prevProgress < 0.195 && progress >= 0.195) || (this.prevProgress > 0.255 && progress <= 0.255)) {
        this.triggerMorphShimmer();
      }
      if (this.prevProgress < 0.515 && progress >= 0.515) {
        this.triggerEclipseImpact();
      }
    }
    this.prevProgress = progress;
  }

  playChime(index = 0): void {
    if (!this.enabled || !this.ctx || !this.master || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.09) return;
    this.lastChimeTime = now;

    const baseFreq = PENTATONIC[Math.abs(index) % PENTATONIC.length];
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const overGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = baseFreq;
    overtone.type = 'sine';
    overtone.frequency.value = baseFreq * 2.003;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.linearRampToValueAtTime(0.018, now + 0.01);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.master);
    gain.connect(this.reverbSend);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.45);
    overtone.stop(now + 0.8);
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
      this.droneC?.stop();
      this.subOsc?.stop();
      this.noiseSource?.stop();
      void this.ctx?.close();
    } catch { /* ignore */ }
    this.ctx = null;
  }
}
