# Architecture

## Responsibility boundary

React owns the application shell, Phaser host lifetime and future HUD, inventory, radio and settings overlays. Phaser owns game rendering, native scenes, the development world, physics, entities and simulation state. Do not implement simulation or collision logic in React.

Day 3 adds a real Player entity and a test WorldScene. The four focused scenes are Boot, Preload, Menu and World. There are no external game assets or future gameplay systems yet.

## Current layout

```text
src/
  app/                 React entry point and application shell
  components/          Dedicated React Phaser host
  constants/           Shared project identity
  game/
    config/            Game, world, player, camera settings and scene keys
    entities/          Player Arcade sprite and movement behavior
    input/             Movement input contract and keyboard implementation
    scenes/            Boot, Preload, Menu and World
    world/             Procedural development ground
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
- `Phaser.AUTO` selects WebGL where available, falling back to Canvas. Arcade Physics uses zero gravity, debug disabled and explicit fixed stepping at 60 Hz. One dynamic player body is enabled; no obstacle colliders or collision systems are created. Audio is disabled until there is an actual audio use case.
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

Scene keys are centralized and passed to native `scene.start`. Boot is intentionally lightweight. Preload queues no nonexistent assets; its loader error handler reports real failures and prevents the menu transition if a required asset fails. The menu and temporary arena use Phaser-native graphics and text; pointer controls and keyboard handlers are removed by scene shutdown/engine teardown. Both transition handlers guard against repeated activation. WorldScene replaces the Day 2 integration-only screen. It is a playable movement-test arena, not the final map.

## Player, input and world

- `src/game/config/worldConfig.ts` centralizes the 1280×720 bounds, (640, 360) spawn, 24×24 sprite/body size, walk speed 112 px/s, sprint speed 176 px/s and camera interpolation.
- `KeyboardMovementInput` owns scene-scoped WASD/arrow/Shift bindings and implements the small read-only `MovementInput` contract. Two keys for the same direction are ORed, then opposite directions subtract on each axis. Phaser resets keys on blur and cleans them up on scene shutdown. No global key capture or mutable singleton is introduced.
- `Player` extends the native Arcade Sprite, owns the dynamically generated 24×24 placeholder texture and its dynamic body, and reads the abstract movement state. With input (x, y), compute length = hypot(x, y). With zero input, set velocity to zero; otherwise set velocity to (x / length, y / length) times the chosen speed. The diagonal walking components are approximately 79.2 px/s each (total 112), and sprinting components are approximately 124.45 px/s each (total 176). Velocity is in pixels per second; Arcade integrates the fixed 60 Hz simulation step, so do not multiply by frame delta a second time. Sprint has no resource consumption. The visual retains the last facing angle while idle.
- `WorldScene` creates the static procedural ground and Player, uses the Arcade world's native bounds, and registers the Player movement update on scene PRE_UPDATE (before Arcade physics UPDATE). The 24×24 body uses no gravity, no bounce and world-bounds collision. At the edges, the body stays inside the arena; no obstacle or tilemap collision logic exists. Shutdown/destroy removes the scene's movement callback and Escape handler. Starting WorldScene again spawns a fresh player at the center.
- The native main camera centers on spawn, follows with a 0.16 interpolation per render on each axis, and clamps scroll to [0, 640] × [0, 360]. Fractional follow scroll avoids Phaser rounding each interpolated scroll value down and stalling a few pixels short of the target; textures still use nearest-neighbor sampling. Pixel rounding and frame-rate-independent camera damping may be revisited during final art integration. The temporary camera-fixed control strip is below the player's draw depth so the player remains visible at the top edge.
- No asset tools or external sprite sheets are necessary today. The simple palette, surface panel markings and facing indicator are temporary original Phaser graphics; a final sprite or tileset can replace them without rewriting movement.

## Planned communication

Use an explicitly typed event/command boundary between React and Phaser. Phaser is the authority for gameplay state. Immutable, serializable snapshots can drive React HUD state; UI commands such as pause or item selection will be validated and applied by the engine. Never mirror the entire simulation in React or put Phaser runtime objects in persistence. Subscribe/unsubscribe at the lifecycle boundary. Introduce a shared state library only when actual needs justify it.

## Planned systems

Build scenes, entities and focused systems incrementally: world and interaction, inventory and survival, AI and combat, day/night, audio, radio, and save/load. Keep pure rules testable separately from Phaser when practical; prevent cycles between UI and engine. Future saves will store versioned serializable data using LocalStorage, not live engine objects. No future-system stubs are included in Day 3.

## Quality checks

TypeScript uses strict checking and bundler-compatible resolution. ESLint checks TypeScript and React hooks. The dependency lockfile should be committed and `npm ci` used for clean installs. The production build includes the TypeScript check; lint remains an independent gate. Playwright tests use a development-only StrictMode fixture to observe native scene creation, game creation/destruction, running loops and paired DOM listeners, including immediate remounts. The regular application is tested at four viewport sizes. Player regression tests inspect native Arcade-body state and camera telemetry only in the test fixture, check physical displacement per native physics step, and drive equal simulation durations at 30/60 Hz using real Phaser step calls. Real keyboard input drives all directions and both world corners. The fixture is not an entry point in the production build.
