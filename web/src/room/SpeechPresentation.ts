/** A visible text presentation, independent of Core speech acknowledgement. */
export interface SpeechPresentation {
  readonly id: number;
  readonly text: string;
  readonly visible: boolean;
  readonly playback?: {
    readonly time: number;
    readonly active: boolean;
    readonly word: string;
    readonly wordProgress: number;
    readonly amplitude: number;
  };
}
