# Spatial attention

Core ownership: `SpatialAttentionPolicy` is pure; `SceneAttentionCoordinator`
owns only transient focus identity, dwell, glances and turn admission.
`RoomAttention` composes facts from existing owners. The older
`application/attention.py` still owns commentary scheduling, not spatial focus.
No new pet aggregate, object intention, custody writer or route writer exists.

## Priority and behavior

Sleep and pause suppress new work. Protected pickup/inspection/eating/put-down
phases keep focus. Concrete conversations, games, reading and activity routes
retain their action rights. Existing urgent needs, explicit offers, unknown
objects, passive user contact and ordinary goals follow in that order.

A newly observed unknown object may be investigated while the user is present,
provided no concrete interaction is running. It is not identified by distance,
and inspection does not itself promise acceptance or consumption. User contact
survives the investigation; gaze returns to the user afterwards when appropriate.
Known supplies do not displace passive contact without an urgent goal.

Contact acquisition/retention belongs to CameraContactCoordinator. Attention
decides whether that contact currently holds ordinary movement. Held routes
keep their goals and continue sensing. Existing explicit activity routes and
object actions remain owned by their current coordinators.

`balance.json` / `spatial_attention` defines a 0.6 s minimum ordinary focus,
0.8 s incidental glance and 3 s same-object glance cooldown. Only a newly observed
falling/bouncing transition can trigger a glance during an interaction; persistent
motion does not replay it. Protected hand focus excludes incidental glances.
Glances affect neither speech IDs nor physical actions. All deadlines use active
Room time and stop during pause/suspend.

## Sensing and coordinates

World and ObjectMemory keep their existing chart coordinates. RoomEnvironment
qualifies X/depth/height, floor boundaries and furniture obstruction. Named
physical limits preserve the initial 7.35 m notice / 1.225 m near-field ranges.
The near field bypasses the forward test, never obstruction or floor checks.
The eye height is 1.45 m above the current floor. Geometry uses chart coordinates
internally and converts physical distances explicitly at the boundary.

Room inputs do not pass through a second sprite-plane visibility test.
Witnessed taking, re-observation, candidate distance and negative place evidence
use that same host coverage. Native Desktop inputs retain their existing
sprite geometry and left/right orientation policy.

Room learned-place looks select remembered positions individually, ordered by
distance and stable record ID, rather than forcing a left/right sweep. A learned
place requires a deliberate covered look before absence can be confirmed.
Only remembered places on the current floor and within notice range enter that
survey. An obstructed attempt releases after four active seconds without any
absence claim; completed/abandoned looks are retried after the ten-second cycle.
Occlusion, attention gaps and protected hand focus break that evidence. Hidden
World movement never updates remembered position. Existing identity, search,
exactly-once consumption and relationship contracts remain authoritative.

## Protocol and presentation

Room protocol 8 / scene version 2; SQLite remains schema 9. SceneGazeRead adds
`focus_id`, typed `source` and `reason`, alongside the single existing target.
SceneUserContactRead describes contact and its visible acknowledgement only.
The head controller does not select between contact and object targets.

The existing 100 ms camera observation optionally includes `look_id` and
`look_heading`, measured from the rendered head in room coordinates. The Core
accepts it only for the current focus identity, and never while paused or
suspended. Missing confirmation uses the confirmed body heading. A requested
target never manufactures evidence that Aiko already looked there.

Eyes/head retain their existing smoothing and movement limits. Free body facing
uses the existing orientation owner after a continuous deviation over 35 degrees
for 250 ms. Running turns and navigation acknowledgements retain their IDs.
Face, speech-mouth, audio profile, model and physics are not modified.

Debug inspection exposes focus target, reason, user contact and current activity
blocker without storing a second history. House/bubble/audio presentation gates
remain separate from subjective perception.

## Validation

Controlled-clock policy tests cover priority, stable focus, glances and turn
delay. Real temporary Room sessions exercise contact plus object inspection,
stale head confirmations, pause and spatial obstruction. Existing object-drop,
consumption, native attention and persistence suites remain regression gates.
Web tests verify that camera position cannot override Core gaze. Run the full
no-native-window suite, Ruff, strict Mypy, Pyright, Web tests, TypeScript and build
checks before staging the local package. Browser and device acceptance are
reported separately from those automated checks.
