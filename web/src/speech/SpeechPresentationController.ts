import type { SpeechPresentation } from '../room/SpeechPresentation.ts';
import type { Command } from '../ui/dom.ts';
import type { SpeechContext, SpeechProvider } from './ZonosSpeechProvider.ts';
import { StreamingAudioPlayer } from './StreamingAudioPlayer.ts';
import { speechSections, SpeechTextTimeline } from './SpeechTextTimeline.ts';

/** One utterance generation; audio playback is the only presentation clock. */
export class SpeechPresentationController {
  enabled = false;
  private ready = false;
  private loading?: Promise<void>;
  private player?: StreamingAudioPlayer;
  private abort?: AbortController;
  private identity = -1;
  private completed = '';
  private timeline?: SpeechTextTimeline;
  private finishSection?: () => void;
  private started = false;
  private audible = false;
  private dismissed = -1;
  private paused = false;
  private generation = 0;
  private awaitingMode = false;
  private provider: SpeechProvider;
  private command: Command;
  private report: (message: string) => void;
  private createPlayer: () => StreamingAudioPlayer;
  constructor(
    provider: SpeechProvider,
    command: Command,
    report: (message: string) => void,
    createPlayer = () => new StreamingAudioPlayer(),
  ) {
    this.provider = provider;
    this.command = command;
    this.report = report;
    this.createPlayer = createPlayer;
  }
  async enable(): Promise<void> {
    if (this.enabled) return;
    const generation = this.generation;
    this.enabled = true;
    this.awaitingMode = true;
    try {
      this.player = this.createPlayer();
      const prepared = this.initialize();
      void prepared.catch(() => {});
      void this.unlock().catch(() =>
        this.report('Für die Stimme einmal im Raum klicken.'),
      );
      await this.command('speech_mode', { external: true });
      if (!this.enabled || generation !== this.generation) return;
      this.awaitingMode = false;
      await prepared;
      if (!this.enabled || generation !== this.generation) return;
      this.ready = true;
      this.report('Stimme ist bereit.');
    } catch (error) {
      if (generation !== this.generation) return;
      await this.disable();
      throw error;
    }
  }
  async disable(): Promise<void> {
    this.enabled = false;
    this.awaitingMode = false;
    this.generation++;
    this.cancel();
    this.ready = false;
    this.loading = undefined;
    this.provider.dispose();
    const player = this.player;
    this.player = undefined;
    try {
      await this.command('speech_mode', { external: false });
    } finally {
      await player?.dispose();
    }
  }
  unlock(): Promise<void> {
    return this.enabled && this.player ? this.player.unlock() : Promise.resolve();
  }
  private resumePlayer(): void {
    void this.player?.resume().catch(() => {});
  }
  prepare(): Promise<void> {
    return this.initialize();
  }
  private initialize(): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (this.loading) return this.loading;
    const generation = this.generation;
    const loading = this.provider
      .initialize(this.report)
      .then(() => {
        if (generation !== this.generation)
          throw new DOMException('Abgebrochen', 'AbortError');
        this.ready = true;
      })
      .finally(() => {
        if (this.loading === loading) this.loading = undefined;
      });
    this.loading = loading;
    return loading;
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) void this.player?.pause();
    else if (this.audible) this.resumePlayer();
  }
  private cancel(): void {
    this.abort?.abort();
    this.abort = undefined;
    this.player?.stop();
    this.finishSection?.();
    this.finishSection = undefined;
    this.timeline = undefined;
    this.completed = '';
    this.started = false;
  }
  private async buffer(
    text: string,
    signal: AbortSignal,
    context: SpeechContext,
  ): Promise<Float32Array[]> {
    const chunks: Float32Array[] = [];
    for await (const chunk of this.provider.stream(text, signal, context))
      chunks.push(chunk);
    return chunks;
  }
  private dismiss(identity: number): void {
    if (this.dismissed === identity) return;
    this.dismissed = identity;
    this.abort?.abort();
    this.finishSection?.();
    this.finishSection = undefined;
    const faded = this.player?.active ? this.player.fadeOut() : Promise.resolve();
    void faded.then(async () => {
      if (identity !== this.identity || this.dismissed !== identity) return;
      this.cancel();
      await this.command('speech_playback', { id: identity, phase: 'cancelled' });
    });
  }
  private async run(
    identity: number,
    text: string,
    signal: AbortSignal,
  ): Promise<void> {
    const player = this.player!;
    try {
      if (!this.ready) await this.initialize();
      signal.throwIfAborted();
      const sections = speechSections(text);
      const context = { utteranceText: text };
      let prefetched: Promise<Float32Array[]> | undefined;
      for (let i = 0; i < sections.length; i++) {
        signal.throwIfAborted();
        this.timeline = new SpeechTextTimeline(sections[i]!);
        player.begin();
        if (!this.audible || this.paused) await player.pause();
        if (prefetched) for (const chunk of await prefetched) player.push(chunk);
        else
          for await (const chunk of this.provider.stream(
            sections[i]!,
            signal,
            context,
          )) {
            signal.throwIfAborted();
            player.push(chunk);
          }
        signal.throwIfAborted();
        player.end();
        if (!player.duration) throw new Error('Die Stimme hat kein Audio geliefert.');
        prefetched =
          i + 1 < sections.length
            ? this.buffer(sections[i + 1]!, signal, context)
            : undefined;
        // Attach a rejection handler while playback is still using the previous section.
        void prefetched?.catch(() => {});
        await new Promise<void>((resolve) => {
          this.finishSection = resolve;
        });
        signal.throwIfAborted();
        this.completed += sections[i]!;
      }
      this.timeline = undefined;
      this.started = false;
      player.stop();
      await this.command('speech_playback', { id: identity, phase: 'ended' });
    } catch (error) {
      if (!signal.aborted && identity === this.identity) {
        this.player?.stop();
        this.timeline = undefined;
        this.report(
          `Stimme nicht verfügbar: ${error instanceof Error ? error.message : String(error)}`,
        );
        await this.command('speech_playback', { id: identity, phase: 'failed' });
      }
    }
  }
  present(
    speech: { id: number; text: string; external?: boolean },
    visible: boolean,
    audible = visible,
  ): { text: string; playback?: SpeechPresentation['playback'] } {
    this.audible = audible;
    if (
      speech.id !== this.identity ||
      (this.abort && (!speech.external || !speech.text.trim()))
    ) {
      this.cancel();
      this.identity = speech.id;
      this.dismissed = -1;
    }
    if (!audible && speech.text.trim()) this.dismiss(speech.id);
    if (this.dismissed === speech.id) return { text: '' };
    if (this.enabled && this.awaitingMode) return { text: '' };
    if (this.enabled && speech.external && speech.text.trim() && !this.abort) {
      this.abort = new AbortController();
      void this.run(speech.id, speech.text, this.abort.signal);
    }
    if (!this.enabled || !speech.external || !this.abort) return { text: speech.text };
    const player = this.player!;
    if (audible && !this.paused) this.resumePlayer();
    else void player.pause();
    const current = this.timeline?.update(
      player.time,
      player.complete ? player.duration : undefined,
    );
    if (audible && player.time > 0 && !this.started) {
      this.started = true;
      void this.command('speech_playback', { id: speech.id, phase: 'started' });
    }
    if (player.finished && this.finishSection) {
      const finish = this.finishSection;
      this.finishSection = undefined;
      finish();
    }
    return {
      text: this.completed + (current?.text ?? ''),
      playback: {
        time: player.time,
        active: audible && !this.paused && player.active,
        word: current?.word ?? '',
        wordProgress: current?.progress ?? 0,
        amplitude: player.amplitude,
      },
    };
  }
  async dispose(): Promise<void> {
    await this.disable();
  }
}
