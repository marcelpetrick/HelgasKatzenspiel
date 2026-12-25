// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * A Web Audio API that makes no sound but writes down what would be played. Install it with
 * `vi.stubGlobal('AudioContext', Speaker)`.
 */

const short = (value: number) => Math.round(value * 10_000) / 10_000;

export class Param {
  /** What it does over time, in order. */
  readonly plan: string[] = [];
  value: number;
  constructor(value: number) {
    this.value = value;
  }
  setValueAtTime(value: number, at: number): void {
    this.plan.push(`${short(value)} at ${short(at)}`);
  }
  linearRampToValueAtTime(value: number, at: number): void {
    this.plan.push(`line to ${short(value)} by ${short(at)}`);
  }
  exponentialRampToValueAtTime(value: number, at: number): void {
    this.plan.push(`glide to ${short(value)} by ${short(at)}`);
  }
  describe(): string {
    return this.plan.length > 0 ? this.plan.join(', ') : String(short(this.value));
  }
}

/** One node of the sound graph; the defaults are the ones of the Web Audio API. */
export class Part {
  type: string;
  buffer: unknown = null;
  readonly frequency: Param;
  readonly gain = new Param(1);
  readonly Q = new Param(1);
  readonly threshold = new Param(-24);
  readonly ratio = new Param(12);
  readonly times: number[] = [];
  readonly outputs: (Part | Param)[] = [];

  constructor(readonly kind: string) {
    this.type = kind === 'filter' ? 'lowpass' : 'sine';
    this.frequency = new Param(kind === 'filter' ? 350 : 440);
  }
  connect<T extends Part | Param>(to: T): T {
    this.outputs.push(to);
    return to;
  }
  start(at: number): void {
    this.times.push(short(at));
  }
  stop(at: number): void {
    this.times.push(short(at));
  }

  /** What it is and where its sound goes, down to `end`. */
  describe(end: Part): string {
    const settings = {
      oscillator: () => `${this.type} ${this.frequency.describe()} (${this.times.join(' to ')})`,
      source: () => `noise (${this.times.join(' to ')})`,
      filter: () => `${this.type} ${this.frequency.describe()} Q ${this.Q.describe()}`,
      gain: () => `volume ${this.gain.describe()}`,
    }[this.kind];
    const next = this.outputs.map((to) => (to === end ? 'out' : to instanceof Part ? to.describe(end) : 'pulse'));
    return [settings?.() ?? this.kind, ...next].join(' > ');
  }
}

export class Speaker {
  static readonly made: Speaker[] = [];
  static state = 'running';
  readonly state = Speaker.state;
  resumed = 0;
  currentTime = 10;
  readonly sampleRate = 8;
  readonly destination = new Part('destination');
  readonly parts: Part[] = [];
  noise = new Float32Array();

  constructor() {
    Speaker.made.push(this);
  }

  resume(): Promise<void> {
    this.resumed++;
    return Promise.resolve();
  }
  private keep(kind: string): Part {
    const part = new Part(kind);
    this.parts.push(part);
    return part;
  }
  createGain = (): Part => this.keep('gain');
  createOscillator = (): Part => this.keep('oscillator');
  createBufferSource = (): Part => this.keep('source');
  createBiquadFilter = (): Part => this.keep('filter');
  createDynamicsCompressor = (): Part => this.keep('compressor');
  createBuffer(_channels: number, length: number) {
    this.noise = new Float32Array(length);
    return { getChannelData: () => this.noise };
  }

  /** The master volume and the limiter, the first two parts the game creates. */
  get master(): Part {
    return this.parts[0];
  }

  /** What was started since the last look, one line per voice, and forget it. */
  heard(): string[] {
    const played = this.parts.splice(2);
    return played.filter(({ kind }) => kind === 'oscillator' || kind === 'source').map((voice) => voice.describe(this.master));
  }
}
