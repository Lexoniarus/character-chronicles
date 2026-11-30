import { AikoSpeechProfile } from './AikoSpeechProfile.ts';

export interface SpeechContext {
  utteranceText: string;
}

export interface SpeechProvider {
  initialize(progress: (message: string) => void): Promise<void>;
  stream(
    text: string,
    signal: AbortSignal,
    context?: SpeechContext,
  ): AsyncIterable<Float32Array>;
  dispose(): void;
}
interface EngineInstance {
  engine: {
    init(
      progress: (p: { loaded: number; total: number }) => void,
      options: { base: string; cache: boolean },
    ): Promise<void>;
  };
  localFetch(input: string, options: RequestInit): Promise<Response>;
  dispose(): void;
}

/** Owns the optional local inference engine, never dialogue selection or playback. */
export class ZonosSpeechProvider implements SpeechProvider {
  private profile = new AikoSpeechProfile();
  private instance?: EngineInstance;
  private generation = 0;
  private engineUrl: string;
  private modelsUrl: string;
  constructor(engineUrl: string, modelsUrl: string) {
    this.engineUrl = engineUrl;
    this.modelsUrl = modelsUrl;
  }
  async initialize(progress: (message: string) => void): Promise<void> {
    const generation = this.generation;
    const module = (await import(/* @vite-ignore */ this.engineUrl)) as {
      createEngine(): EngineInstance;
    };
    if (generation !== this.generation)
      throw new DOMException('Abgebrochen', 'AbortError');
    const instance = module.createEngine();
    this.instance = instance;
    await instance.engine.init(
      (p) =>
        progress(
          `Stimme wird geladen: ${Math.round((100 * p.loaded) / Math.max(1, p.total))} %`,
        ),
      { base: this.modelsUrl, cache: true },
    );
    if (this.instance !== instance) throw new DOMException('Abgebrochen', 'AbortError');
  }
  async *stream(
    text: string,
    signal: AbortSignal,
    context?: SpeechContext,
  ): AsyncIterable<Float32Array> {
    if (!this.instance) throw new Error('Die Stimme ist nicht bereit.');
    const delivery = this.profile.resolve(text, context?.utteranceText);
    const response = await this.instance.localFetch('/v2/generate', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: delivery.text,
        language: 'de',
        speaker_mode: 'embedding',
        speaker_embedding_id: 'default_c5e098c322aae901',
        stream: true,
        format: 'pcm',
        decoder: 'keep2_plain',
        laci: true,
        short_text: 'auto',
        stream_decode: 'prefix',
        stream_codebooks: 10,
        temperature: delivery.temperature,
        condition_values: { loudness: -21 },
        controls: {
          'accents_l1.deu': 1,
          'delivery.conversational': 0.5,
          'delivery.whisper': -0.5,
          'delivery.tempo': 0.25,
        },
      }),
    });
    if (!response.ok || !response.body)
      throw new Error(`Spracherzeugung fehlgeschlagen (${response.status}).`);
    const reader = response.body.getReader();
    let remainder = new Uint8Array(0);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        signal.throwIfAborted();
        const bytes = new Uint8Array(remainder.length + value.length);
        bytes.set(remainder);
        bytes.set(value, remainder.length);
        const size = bytes.length - (bytes.length % 4);
        if (size) yield new Float32Array(bytes.slice(0, size).buffer);
        remainder = bytes.slice(size);
      }
      if (remainder.length) throw new Error('Unvollständiger Audioblock.');
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  dispose(): void {
    this.generation++;
    this.instance?.dispose();
    this.instance = undefined;
  }
}
