import type { SpeechPresentation } from '../room/SpeechPresentation.ts';
import type { FaceWeights } from './AvatarHead.ts';
import { smoothApproach } from './AvatarHeadConfig.ts';

/** Approximate visible-text articulation, once per text ID, without audio timing. */
export class SpeechMouthController {
  private id: number | undefined;
  private elapsed = 0;
  private active = false;
  private tokens: Array<{ end: number; vowel: string }> = [];
  private duration = 0;
  private weights: Record<string, number> = {};
  reset(): void {
    this.id = undefined;
    this.active = false;
    this.weights = {};
    this.tokens = [];
  }
  update(
    speech: SpeechPresentation | undefined,
    dt: number,
    sleeping: boolean,
  ): FaceWeights {
    const visible = !!speech?.visible && !!speech.text.trim() && !sleeping;
    if (speech?.playback) {
      const playback = speech.playback;
      const vowels = playback.word
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .match(/[AIUEO]/g) ?? ['A'];
      const progress = Math.min(0.999, Math.max(0, playback.wordProgress));
      const part = progress * vowels.length;
      const vowel = vowels[Math.floor(part)];
      const pulse = Math.sin(Math.PI * (part % 1));
      for (const shape of ['A', 'I', 'U', 'E', 'O']) {
        const key = 'Fcl_MTH_' + shape;
        const target =
          visible && playback.active && shape === vowel
            ? playback.amplitude * (0.2 + 0.8 * pulse)
            : 0;
        this.weights[key] = smoothApproach(
          this.weights[key] ?? 0,
          target,
          dt,
          target ? 0.04 : 0.06,
        );
      }
      return this.weights;
    }
    if (visible && speech.id !== this.id) {
      this.id = speech.id;
      this.elapsed = 0;
      this.active = true;
      this.tokens = [];
      let end = 0;
      for (const letter of speech.text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()) {
        end += /[.!?]/.test(letter) ? 0.2 : /[,;:]/.test(letter) ? 0.15 : 1 / 14;
        this.tokens.push({ end, vowel: /^[AIUEO]$/.test(letter) ? letter : '' });
      }
      this.duration = Math.max(1, end);
    }
    if (!visible) this.active = false;
    this.elapsed += dt;
    if (this.elapsed >= this.duration) this.active = false;
    const vowel = this.active
      ? this.tokens.find((token) => token.end > this.elapsed)?.vowel
      : '';
    for (const shape of ['A', 'I', 'U', 'E', 'O']) {
      const name = 'Fcl_MTH_' + shape;
      const previous = this.weights[name] ?? 0;
      this.weights[name] = this.active
        ? smoothApproach(previous, shape === vowel ? 1 : 0, dt, 0.04)
        : Math.max(0, previous - dt / 0.18);
    }
    return this.weights;
  }
}
