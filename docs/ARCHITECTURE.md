# Architecture

## Responsibility boundary

React owns the application shell, Phaser host lifetime and future application overlays. The small Day 5 interaction prompt and pack summary are Phaser-native. Phaser owns game rendering, native scenes, the development world, physics, entities and simulation state. Do not implement simulation or collision logic in React.

Day 5 adds nearby resource interactions and a typed inventory to the existing abandoned street, Player and WorldScene. The four focused scenes are Boot, Preload, Menu and World. There are no external game assets or future gameplay systems yet.

## Current layout

```text
src/
  app/                 React entry point and application shell
  components/          Dedicated React Phaser host
  constants/           Shared project identity
  game/
    config/            Game, world, player, camera, street layout, items and scene keys
    entities/          Player Arcade sprite and movement behavior
    input/             Movement input contract and keyboard implementation
    objects/           Interactable contract and resource pickup objects
    systems/           Independent interaction selection and inventory rules
    ui/                Phaser-native interaction prompt and pack summary
    scenes/            Boot, Preload, Menu and World
    world/             Procedural street renderer and static collision setup
  styles/              Tailwind CSS entry and UI tokens
  types/               Shared type definitions
docs/                  Technical documentation
scripts/               Version-checked Phaser teardown patch
tests/browser/         Browser regression suite and test-only fixture
```

Use the `@/` alias for imports from `src/`; Vite and TypeScript resolve it consistently.

## Engine mounting and lifetime

`App` renders `GameCanvas`. The host supplies a React DOM ref and a single effect. Creation is deferred until the next animation frame: React StrictMode's discarded setup is cancelled before constructing a game. A fresh `createGameConfig(parent)` creates the engine configuration for each mount. Effect cleanup cancels any pending construction and calls `game.destroy(true, false)` on the owned instance. Phaser destroys asynchronously on its next frame, so the effect also waits for the previous game on the same host to emit its native DESTROY event before constructing again. The second argument remains false so future instances can be created. No shared mutable game singleton, global application hooks or custom scene manager is used.

Phaser 3.90.0's installed runtime omitted removal of its global visibility/focus handlers and canvas wheel handler. The initial real-browser test reproduced three leftover visibility and three wheel listeners after three mounts. The small, version-locked `scripts/patch-phaser.mjs` replaces window property handlers with removable listeners, pairs them with the native game DESTROY event and removes the mouse wheel listener during teardown. It applies idempotently to the installed source and unminified JS/ESM entry points on npm postinstall, and fails explicitly on an unexpected dependency version or patch target. No runtime monkey-patching or added patch dependency is needed. Re-evaluate and remove it on a Phaser upgrade when the upstream omissions are fixed. Do not skip npm install scripts. Browser regression tests instrument the fixture only; production code does not expose internal game objects.

## Game configuration and scaling

- Fixed logical viewport: 640×360; aspect ratio 16:9.
- `Phaser.Scale.FIT` and `CENTER_BOTH` inside a full-viewport React container. Phaser's native Scale Manager reacts to resizing, preserves the internal dimensions, and letterboxes or pillarboxes excess space. Fractional scaling maximizes the available area at the cost of uneven pixel sizing at non-integer zoom. The canvas uses nearest-neighbor pixel-art rendering; antialiasing is disabled and texture positions round to whole pixels.
- `Phaser.AUTO` selects WebGL where available, falling back to Canvas. Arcade Physics uses zero gravity, debug disabled and explicit fixed stepping at 60 Hz. WorldScene uses one dynamic player body and 22 immovable static bodies in one group, connected by one Arcade collider. Audio is disabled until there is an actual audio use case.
- WorldScene samples player input before each physics update; all other scenes remain static. No unnecessary external asset requests occur.

## Native scene flow

```text
BootScene -> PreloadScene -> MenuScene
                               |
                          Start / Enter
                               v
                       WorldScene
                               |
                          Return / Esc
                               v
                           MenuScene
```

Scene keys are centralized and passed to native `scene.start`. Boot is intentionally lightweight. Preload queues no nonexistent assets; its loader error handler reports real failures and prevents the menu transition if a required asset fails. The menu and street blockout use Phaser-native graphics and text; pointer controls and keyboard handlers are removed by scene shutdown/engine teardown. Both transition handlers guard against repeated activation. WorldScene replaces the Day 2 integration-only screen. It is a playable abandoned street blockout, not the final map.

## Player, input and world

- `src/game/config/worldConfig.ts` centralizes the 1280×720 bounds, (640, 360) spawn, 24×24 sprite/body size, walk speed 112 px/s, sprint speed 176 px/s and camera interpolation.
- `KeyboardMovementInput` owns scene-scoped WASD/arrow/Shift bindings and implements the small read-only `MovementInput` contract. Two keys for the same direction are ORed, then opposite directions subtract on each axis. Phaser resets keys on blur and cleans them up on scene shutdown. No global key capture or mutable singleton is introduced.
- `Player` extends the native Arcade Sprite, owns the dynamically generated 24×24 placeholder texture and its dynamic body, and reads the abstract movement state. With input (x, y), compute length = hypot(x, y). With zero input, set velocity to zero; otherwise set velocity to (x / length, y / length) times the chosen speed. The diagonal walking components are approximately 79.2 px/s each (total 112), and sprinting components are approximately 124.45 px/s each (total 176). Velocity is in pixels per second; Arcade integrates the fixed 60 Hz simulation step, so do not multiply by frame delta a second time. Sprint has no resource consumption. The visual retains the last facing angle while idle.
- `WorldScene` creates the street environment, Player and one static collision group, uses the Arcade world's native bounds, and registers the Player movement update on scene PRE_UPDATE (before Arcade physics UPDATE). The 24×24 body uses no gravity, no bounce and world-bounds collision. The body stays inside the world and separates from solid static bodies through Arcade Physics. No tilemap collision or custom collision solver exists. Shutdown/destroy removes the scene's movement callback and Escape handler. Starting WorldScene again spawns a fresh player at the clear center-lane spawn.
- The native main camera centers on spawn, follows with a 0.16 interpolation per render on each axis, and clamps scroll to [0, 640] × [0, 360]. Fractional follow scroll avoids Phaser rounding each interpolated scroll value down and stalling a few pixels short of the target; textures still use nearest-neighbor sampling. Pixel rounding and frame-rate-independent camera damping may be revisited during final art integration. The temporary camera-fixed control strip is below the player's draw depth so the player remains visible at the top edge.
## Abandoned street blockout

- `src/game/config/streetLayout.ts` declares the shared world-space road, sidewalk and obstacle rectangles. The east–west road occupies y=288–432; sidewalks span y=232–288 and y=432–488. Eight building footprints flank the street, with passable alleys and a continuous perimeter route. Three vehicles leave the center lane clear; three large rubble piles and eight lamp bases sit off the through-route. Spawn (640, 360) is clear of all solids.
- `src/game/world/createStreetEnvironment.ts` builds the original procedural street visuals in integer world coordinates (dark asphalt, curbs, worn lane paint, cracked pavement, boarded storefronts, weathered roofs, vehicle silhouettes, debris and weeds). The static geometry is baked once per game into one 1280×720 texture (~3.52 MiB RGBA), reused across world restarts. Four small native text labels identify storefronts. No external asset loads or per-frame environmental drawing.
- `src/game/world/createStreetCollisions.ts` creates one Arcade static group containing named invisible zones matching the 22 obstacle rectangles exactly (8 buildings + 3 vehicles + 3 rubble piles + 8 lamp bases), then registers one player–group collider. Native Arcade separation resolves contacts at fixed 60 Hz, including sliding along faces. Static bodies need no updates or custom integration. Arcade and scene shutdown own the bodies, zones and collider; a fresh world rebuilds physics without creating a new game or texture.
- Asphalt, sidewalks, small weeds, litter, visual shadows and the projected lamp poles are walkable; only the explicitly designated footprints are solid. Building interiors and doors are not accessible. The deliberately rectangular bodies are conservative around vehicle corners and rubble. Day 5 adds pickup interactions without changing the shared collision geometry. No tilemap, lighting or new dependencies are included. The shared layout is the source of truth for both art and collisions; future authored maps can replace the temporary renderer and body definitions without changing Player or the React host.


## Interaction and inventory foundation

- `src/game/config/itemConfig.ts` defines stable item IDs, names, descriptions, categories, stackability, maximum stack sizes, the 44 world-pixel radius, the three-slot capacity and 11 uniquely identified outdoor pickups. Canned Food stacks to 3, Water Bottle to 2 and Medical Supplies to 2. These are deliberately small, provisional blockout limits so fullness can be tested; no item-consumption effects exist.
- `Interactable` describes a stable ID, world position, availability, prompt, and an interaction action returning typed success/blocked feedback. It is not limited to pickups. `InteractionSystem` owns an ID-indexed registry, compares squared center-to-center distances (inclusive radius), ignores unavailable objects, and uses lexical IDs for deterministic exact ties. It rechecks selection on activation and removes exhausted objects. The registry supports explicit unregister and clear.
- WorldScene supplies a reachability predicate using native segment–rectangle intersection with the 22 static collision footprints. Rectangles and the line are reused. Objects in range but on the other side of a solid footprint are ineligible. The blockout uses a linear scan of its small registry; no spatial index is necessary yet.
- `InventorySystem` has no Phaser dependency. It stores only plain `{ itemId, quantity }` stacks with a configurable maximum occupied-slot count. Addition first computes available space across matching partial stacks and remaining slots. If the whole request fits, it fills matching stacks in order and only then creates bounded stacks. Otherwise the operation is atomic and returns false. Full slots do not prevent additions to a compatible partial stack. Snapshots contain capacity and detached stack copies; these can be serialized, but persistence and consumption are not implemented.
- `ItemPickup` registers with the system, displays an original 18×18 procedural texture reused per item type, and has no physics body. Its interaction attempts one inventory insertion; success marks it collected and destroys its image, then the selection registry unregisters it. Failure leaves the pickup available. The availability guard also prevents a destroyed pickup from being collected again.
- WorldScene owns one scene-scoped Phaser E key, using native non-repeating down events with an explicit DOM repeat guard. Short taps are handled even between update frames; holding E does not queue another action when another pickup enters range. Selection/feedback expiry update after the physics step in POST_UPDATE. The scene unregisters its key callback and update callbacks on shutdown, clears the registry and discards the run inventory. Phaser destroys the scene-owned display objects/keys; textures are reused on re-entry. No React simulation state or global singleton is introduced.
- `InteractionHud` creates one reusable world selection outline, a camera-fixed contextual prompt, timed 2.2-second collection/full feedback and a compact pack summary. Inventory text updates on successful insertions rather than polling quantity every frame. The public WorldScene inventory snapshot accessor is read-only and detached for future UI consumers. Escape and Start reset the run, including pickups and the inventory; this is intentional until save/load is implemented.

## Planned communication

Use an explicitly typed event/command boundary between React and Phaser. Phaser is the authority for gameplay state. Immutable, serializable snapshots can drive React HUD state; UI commands such as pause or item selection will be validated and applied by the engine. Never mirror the entire simulation in React or put Phaser runtime objects in persistence. Subscribe/unsubscribe at the lifecycle boundary. Introduce a shared state library only when actual needs justify it.

## Planned systems

Build on the existing world, interaction and inventory foundation incrementally: survival, AI and combat, day/night, audio, radio, and save/load. Keep pure rules testable separately from Phaser when practical; prevent cycles between UI and engine. Future saves will store versioned serializable data using LocalStorage, not live engine objects. No future-system stubs are included in Day 5.

## Quality checks

TypeScript uses strict checking and bundler-compatible resolution. ESLint checks TypeScript and React hooks. The dependency lockfile should be committed and `npm ci` used for clean installs. The production build includes the TypeScript check; lint remains an independent gate. Playwright tests use a development-only StrictMode fixture to observe native scene creation, game creation/destruction, running loops and paired DOM listeners, including immediate remounts. The regular application is tested at four viewport sizes. Player regression tests inspect native Arcade-body state and camera telemetry only in the test fixture, check physical displacement per native physics step, and drive equal simulation durations at 30/60 Hz using real Phaser step calls. Real keyboard input drives all directions and both world corners using the clear center lane and perimeter. Day 4 tests compare every actual static body with its shared footprint, drive the player along both sidewalks and road, hold sprint against buildings, a vehicle, rubble and a lamp base, test diagonal wall sliding and obstacle bypasses, and verify bodies and spawn are rebuilt on scene restart. Lifecycle tests also tear down the game with WorldScene active. Day 5 adds actual keyboard-driven proximity, selection, collection, repeat suppression, stack/full-capacity and restart tests observing the detached inventory snapshot, remaining Phaser pickup images and actual rendered text objects. The same runner also verifies pure inventory and interaction rules independently of Phaser and checks that every placement has a clear player-sized footprint. The fixture is not an entry point in the production build.
