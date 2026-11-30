/** Prepares spoken delivery without changing authored dialogue or bubble text. */
export class AikoSpeechProfile {
  resolve(text: string, utteranceText = text): { text: string; temperature: number } {
    const short = utteranceText.trim().length <= 120;
    return {
      text: short
        ? text.replace(
            /^(Also gut|Alles klar|Danke)\.\s+(Zeig|Ich|Das|Dann|Du|Wir|Jetzt|Es|Mach|Schau|Lass)\b/u,
            (_match, opening: string, next: string) =>
              `${opening}, ${next.toLocaleLowerCase('de')}`,
          )
        : text,
      temperature: short ? 0.5 : 0.6,
    };
  }
}
