/** Device preference only; not part of character state or package metadata. */
export interface VoicePreferences {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
}
