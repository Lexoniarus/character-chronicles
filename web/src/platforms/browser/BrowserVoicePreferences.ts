import { application } from './ApplicationIdentity.ts';
import type { VoicePreferences } from '../../room/VoicePreferences.ts';

const key = application.voicePreference;

export class BrowserVoicePreferences implements VoicePreferences {
  private value = true;
  private storage?: Pick<Storage, 'getItem' | 'setItem'>;
  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = storage ?? globalThis.localStorage;
      this.value = this.storage?.getItem(key) !== 'false';
    } catch {
      // Restricted storage still permits a usable, session-local preference.
    }
  }
  get enabled(): boolean {
    return this.value;
  }
  setEnabled(enabled: boolean): void {
    this.value = enabled;
    try {
      this.storage?.setItem(key, String(enabled));
    } catch {
      /* Keep session value. */
    }
  }
}
