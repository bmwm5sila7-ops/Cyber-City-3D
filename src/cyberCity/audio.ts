export class CyberAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private enabled = false;
  private nextFlybyAt = 0;

  private ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // Ambient futuristic metropolis drone + filtered city air
    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.35;
    ambientGain.connect(masterGain);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 180;
    droneFilter.Q.value = 1.4;
    droneFilter.connect(ambientGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // Deep A1 hum
    const osc1Gain = ctx.createGain();
    osc1Gain.gain.value = 0.16;
    osc1.connect(osc1Gain);
    osc1Gain.connect(droneFilter);
    osc1.start();

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41; // E2 fifth
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.14;
    osc2.connect(osc2Gain);
    osc2Gain.connect(droneFilter);
    osc2.start();

    // Soft pink-ish filtered city wind / distant traffic hiss
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 420;
    noiseFilter.Q.value = 0.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.35;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ambientGain);
    noise.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.ambientGain = ambientGain;
    this.droneOsc1 = osc1;
    this.droneOsc2 = osc2;
    this.noiseSource = noise;
    return true;
  }

  public async setEnabled(next: boolean): Promise<boolean> {
    if (next) {
      if (!this.ensureContext() || !this.ctx || !this.masterGain) {
        this.enabled = false;
        return false;
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.48, now, 0.18);
      this.enabled = true;
      this.playChime(660);
      return true;
    } else {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.12);
      }
      return false;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public playChime(freq = 520) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.09);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public update(trafficActive: boolean, timeMode: 'night' | 'day') {
    if (!this.enabled || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    if (this.ambientGain) {
      const targetAmbient = timeMode === 'night' ? 0.36 : 0.24;
      this.ambientGain.gain.setTargetAtTime(targetAmbient, now, 0.4);
    }

    if (trafficActive && now > this.nextFlybyAt) {
      this.nextFlybyAt = now + 3.2 + Math.random() * 4.5;
      this.triggerHoverWhoosh();
    }
  }

  private triggerHoverWhoosh() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.85);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.85);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.95);
  }

  public dispose() {
    this.enabled = false;
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.noiseSource?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors on closed contexts
    }
    this.ctx = null;
    this.masterGain = null;
  }
}
