# House presentation by camera proximity

Presentation is owned by HousePresentationPolicy and the Three.js renderer,
independently of Core contact, movement and World simulation.

Camera distance uses the physical house box from MAISONETTE_PLAN in house-local
coordinates, including height. Enter at at most 5 m; leave beyond 7 m; preserve
the previous state between those limits. Initial state is closed outside 5 m.
A nanometre tolerance only handles floating-point boundary representation.

The renderer exposes readonly houseNearby separately from petVisible. Outside,
the complete residence is visible and the apartment root is not rendered.
Inside, the existing floor and dollhouse-wall policy applies. Explicit focus
controls place the camera within opening range; city/game return views follow
actual camera distance without a separate forced inside flag.

Foreground-blocker checks run only nearby. Prior cutaways are restored before
the next scene update. Distant-zone objects, terrain, landscape and mountain
roles are excluded from blocker collection, including the original V37 mountain
panorama. Vendored scenery sources are unchanged.

This state only controls presentation; it does not disable simulation or alter
the existing camera-contact acquisition, body-turn or locomotion behavior.

## Text and audio

Bubbles require houseNearby, current content and actual petVisible on the
selected floor. Games do not bypass that gate. Voice only requires houseNearby;
looking away does not pause a sentence. Played audio time still drives words.

Leaving the range hides text immediately, aborts generation, fades scheduled
audio over 250 ms and dismisses that text ID plus pending comments in Core.
Returning does not replay it. Fade completion is generation-bound, so a newer
utterance cannot be stopped by an old fade. Distant text-only presentations are
dismissed too, without generating audio or claiming successful social completion.
Physical game timers remain independent. Audio started confirms actual hearing
through the existing presentation acknowledgement; stale IDs are ignored.

Developer pause and document visibility suspend local audio rather than being
treated as range departure. Existing host suspension may independently retire
an interaction; its save and game-suspension rules are unchanged.

## Voice startup and device preference

BrowserVoicePreferences owns the local aiko.room.voice.enabled preference;
missing/corrupt values default on, explicit false disables preparation. Storage
restrictions leave a session-local value and do not prevent Room startup.
This preference is neither character state nor package metadata.

With voice on, engine/cache loading and GPU preparation start immediately with
Room UI. Core external-speech timing is admitted before readiness, including any
existing text, so words do not run ahead of audio. Web Audio unlocking is a
separate gate retried on normal pointer/keyboard input. A browser permission
wait does not block engine preparation. Initialization is shared, and resources
remain resident regardless of camera distance until explicit off or Room close.

Page-cache suspension releases the engine without changing the preference;
pageshow recreates it when preferred. Actual shutdown removes UI listeners.
Engine errors return to readable text without overwriting the saved preference.
