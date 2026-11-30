import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserVoicePreferences } from '../src/platforms/browser/BrowserVoicePreferences.ts';

test('voice defaults on and explicit choice survives a new room instance', () => {
  const values = new Map(),
    storage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    };
  const first = new BrowserVoicePreferences(storage);
  assert.equal(first.enabled, true);
  first.setEnabled(false);
  assert.equal(new BrowserVoicePreferences(storage).enabled, false);
  new BrowserVoicePreferences(storage).setEnabled(true);
  assert.equal(new BrowserVoicePreferences(storage).enabled, true);
});

test('restricted browser storage retains a usable in-memory choice', () => {
  const prefs = new BrowserVoicePreferences({
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('blocked');
    },
  });
  assert.equal(prefs.enabled, true);
  assert.doesNotThrow(() => prefs.setEnabled(false));
  assert.equal(prefs.enabled, false);
});
