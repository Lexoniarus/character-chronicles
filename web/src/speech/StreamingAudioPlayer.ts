import { SpeechAudioOutput } from './SpeechAudioOutput.ts';

/** Sample-based playback excludes buffer gaps from the shared presentation clock. */
export class StreamingAudioPlayer {
  private context: AudioContext;
  private gain: GainNode;
  private output: SpeechAudioOutput;
  private finishFade?: () => void;
  private resuming?: Promise<void>;
  private sources: AudioBufferSourceNode[] = [];
  private spans: Array<{ start: number; offset: number; pcm: Float32Array }> = [];
  private pending: Float32Array[] = [];
  private next = 0;
  private samples = 0;
  private pendingSamples = 0;
  private ended = false;
  private started = false;
  readonly sampleRate = 44100;
  constructor(context?: AudioContext) {
    this.context = context ?? new AudioContext({ latencyHint: 'interactive' });
    this.gain = this.context.createGain();
    this.output = new SpeechAudioOutput(this.context);
    this.gain.connect(this.output.input);
  }
  unlock(): Promise<void> {
    const attempt = this.context.resume();
    const pending = attempt.finally(() => {
      if (this.resuming === pending) this.resuming = undefined;
    });
    this.resuming = pending;
    return pending;
  }
  begin(): void {
    this.stop();
    this.ended = false;
  }
  push(pcm: Float32Array): void {
    if (!pcm.length) return;
    this.pending.push(pcm);
    this.pendingSamples += pcm.length;
    if (this.started || this.pendingSamples / this.sampleRate >= 0.12) this.flush();
  }
  private flush(): void {
    for (const pcm of this.pending) {
      const buffer = this.context.createBuffer(1, pcm.length, this.sampleRate);
      buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gain);
      const start = Math.max(this.next, this.context.currentTime + 0.02);
      this.spans.push({ start, offset: this.samples, pcm });
      source.start(start);
      this.sources.push(source);
      this.samples += pcm.length;
      this.next = start + pcm.length / this.sampleRate;
    }
    this.started ||= this.pending.length > 0;
    this.pending = [];
    this.pendingSamples = 0;
  }
  end(): void {
    this.flush();
    this.ended = true;
  }
  get duration(): number {
    return this.samples / this.sampleRate;
  }
  get complete(): boolean {
    return this.ended;
  }
  get time(): number {
    let count = 0;
    for (const span of this.spans) {
      if (this.context.currentTime < span.start) break;
      count =
        span.offset +
        Math.min(
          span.pcm.length,
          Math.max(0, this.context.currentTime - span.start) * this.sampleRate,
        );
    }
    return count / this.sampleRate;
  }
  get active(): boolean {
    return (
      this.context.state === 'running' &&
      this.spans.some(
        (span) =>
          this.context.currentTime >= span.start &&
          this.context.currentTime < span.start + span.pcm.length / this.sampleRate,
      )
    );
  }
  get amplitude(): number {
    const span = this.spans.find(
      (span) =>
        this.context.currentTime >= span.start &&
        this.context.currentTime < span.start + span.pcm.length / this.sampleRate,
    );
    if (!span || !this.active) return 0;
    const index = Math.floor((this.context.currentTime - span.start) * this.sampleRate);
    const end = Math.min(span.pcm.length, index + 1323);
    let sum = 0;
    for (let i = index; i < end; i++) sum += span.pcm[i]! ** 2;
    return Math.min(
      1,
      Math.max(0, (Math.sqrt(sum / Math.max(1, end - index)) - 0.005) / 0.075),
    );
  }
  get finished(): boolean {
    return (
      this.ended &&
      this.context.currentTime >=
        this.next + (this.samples ? this.output.latencySeconds : 0)
    );
  }
  async pause(): Promise<void> {
    if (this.context.state === 'running') await this.context.suspend();
  }
  resume(): Promise<void> {
    return this.context.state === 'suspended'
      ? (this.resuming ?? this.unlock())
      : Promise.resolve();
  }
  fadeOut(seconds = 0.25): Promise<void> {
    this.finishFade?.();
    const now = this.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(0, now + seconds);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.finishFade = undefined;
        this.stop();
        resolve();
      }, seconds * 1000);
      this.finishFade = () => {
        clearTimeout(timer);
        this.finishFade = undefined;
        resolve();
      };
    });
  }
  stop(): void {
    this.finishFade?.();
    this.gain.gain.cancelScheduledValues(this.context.currentTime);
    this.gain.gain.setValueAtTime(1, this.context.currentTime);
    for (const source of this.sources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        /* ended */
      }
    }
    this.sources = [];
    this.output.reset();
    this.spans = [];
    this.pending = [];
    this.samples = this.pendingSamples = this.next = 0;
    this.started = false;
    this.ended = false;
  }
  async dispose(): Promise<void> {
    this.stop();
    this.gain.disconnect();
    this.output.dispose();
    await this.context.close();
  }
}
