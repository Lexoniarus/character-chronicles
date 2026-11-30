export function speechSections(text: string): string[] {
  const sections: string[] = [];
  let current = '';
  let sentenceEnd = 0;
  for (const word of text.match(/\S+\s*/g) ?? []) {
    // Keep short bubbles in one generation, matching the approved voice probes.
    // Long dialogue still prefetches bounded sections, preferring sentence ends.
    while (current && current.length + word.length > 320) {
      const end = sentenceEnd || current.length;
      sections.push(current.slice(0, end));
      current = current.slice(end);
      sentenceEnd = 0;
    }
    current += word;
    if (/[.!?;:]\s*$/.test(word) && current.trim()) {
      sentenceEnd = current.length;
    }
  }
  if (current.trim()) sections.push(current);
  return sections;
}

/** Word estimates use played media time; final duration refits only unseen words. */
export class SpeechTextTimeline {
  private words: string[];
  private weights: number[];
  private shown = 0;
  private boundary = 0;
  private finalDuration: number | undefined;
  constructor(text: string) {
    this.words = text.match(/\S+\s*/g) ?? [];
    this.weights = this.words.map(
      (word) => word.length / 14 + (/[.!?;:,]/.test(word) ? 0.15 : 0),
    );
  }
  update(time: number, duration?: number) {
    if (duration !== undefined && this.finalDuration === undefined) {
      this.finalDuration = duration;
      const remaining = this.weights.slice(this.shown).reduce((a, b) => a + b, 0);
      const scale =
        Math.max(0.001, duration - this.boundary) / Math.max(0.001, remaining);
      for (let i = this.shown; i < this.weights.length; i++) this.weights[i]! *= scale;
    }
    while (
      this.shown < this.words.length - 1 &&
      time >= this.boundary + this.weights[this.shown]!
    ) {
      this.boundary += this.weights[this.shown]!;
      this.shown++;
    }
    const index = this.shown;
    return {
      text: time > 0 ? this.words.slice(0, index + 1).join('') : '',
      word: this.words[index]?.trim() ?? '',
      progress: Math.max(
        0,
        Math.min(1, (time - this.boundary) / Math.max(0.001, this.weights[index] ?? 1)),
      ),
    };
  }
}
