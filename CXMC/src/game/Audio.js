import { BLOCK } from './constants.js';

export class GameAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.noiseBuffer = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.context.state === 'suspended') this.context.resume();
  }

  createNoiseBuffer() {
    const length = Math.floor(this.context.sampleRate * 0.45);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.55 + white * 0.45;
      data[index] = last;
    }
    return buffer;
  }

  tone(frequency, duration, options = {}) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = options.type ?? 'square';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (options.endFrequency) oscillator.frequency.exponentialRampToValueAtTime(options.endFrequency, now + duration);
    gain.gain.setValueAtTime(options.volume ?? 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  }

  noise(duration, options = {}) {
    if (!this.context || !this.enabled || !this.noiseBuffer) return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = options.filter ?? 'lowpass';
    filter.frequency.value = options.frequency ?? 800;
    filter.Q.value = options.q ?? 0.7;
    gain.gain.setValueAtTime(options.volume ?? 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now, Math.random() * 0.1, duration);
  }

  step(water = false) {
    if (water) {
      this.noise(0.12, { frequency: 1100, volume: 0.11, filter: 'bandpass' });
      return;
    }
    this.noise(0.075, { frequency: 430 + Math.random() * 130, volume: 0.1 });
  }

  mine(type) {
    const frequencies = {
      [BLOCK.STONE]: 520,
      [BLOCK.BRICK]: 570,
      [BLOCK.WOOD]: 260,
      [BLOCK.PLANKS]: 290,
      [BLOCK.SAND]: 900,
      [BLOCK.GLASS]: 1500,
    };
    this.noise(0.055, { frequency: frequencies[type] ?? 650, volume: 0.07 });
  }

  break(type) {
    if (type === BLOCK.GLASS) {
      this.tone(1900, 0.14, { endFrequency: 620, volume: 0.11, type: 'triangle' });
      this.noise(0.18, { frequency: 2400, filter: 'highpass', volume: 0.08 });
      return;
    }
    this.noise(0.2, { frequency: type === BLOCK.WOOD ? 300 : 720, volume: 0.17 });
    this.tone(type === BLOCK.WOOD ? 135 : 95, 0.12, { endFrequency: 60, volume: 0.08 });
  }

  place(type) {
    this.tone(type === BLOCK.GLASS ? 860 : 150, 0.08, { endFrequency: 110, volume: 0.1 });
    this.noise(0.06, { frequency: 520, volume: 0.07 });
  }

  jump() {
    this.tone(145, 0.09, { endFrequency: 210, volume: 0.06, type: 'triangle' });
  }

  hurt() {
    this.tone(130, 0.2, { endFrequency: 62, volume: 0.18, type: 'sawtooth' });
  }

  sword() {
    this.noise(0.12, { frequency: 1500, filter: 'highpass', volume: 0.11 });
    this.tone(720, 0.08, { endFrequency: 300, volume: 0.07, type: 'triangle' });
  }

  slime() {
    this.tone(185, 0.11, { endFrequency: 95, volume: 0.075, type: 'sine' });
  }

  success() {
    this.tone(440, 0.12, { endFrequency: 660, volume: 0.07, type: 'triangle' });
    window.setTimeout(() => this.tone(660, 0.16, { endFrequency: 880, volume: 0.06, type: 'triangle' }), 75);
  }
}
