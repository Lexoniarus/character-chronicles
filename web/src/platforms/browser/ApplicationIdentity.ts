/** Distribution and browser storage identity, separate from the Aiko character. */

export const application = Object.freeze({
  id: 'character-chronicles' as const,
  name: 'Character Chronicles',
  packageFormat: 2 as const,
  packageDatabase: 'character-chronicles-packages',
  packageCachePrefix: 'character-chronicles-package-',
  shellCachePrefix: 'character-chronicles-shell',
  writerLock: 'character-chronicles-save-writer',
  installerLock: 'character-chronicles-package-install',
  saveMount: '/character-chronicles-save',
  saveFile: '/character-chronicles-save/state.sqlite3',
  voicePreference: 'character-chronicles.voice.enabled',
  packageDirectory: '__character_chronicles_packages__',
  localOrigin: 'http://127.0.0.1:8942',
});
