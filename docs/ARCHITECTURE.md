# Architecture

## Responsibility boundary

React owns the application shell, Phaser host lifetime and future HUD, inventory, radio and settings overlays. Phaser owns game rendering, native scenes and their in-game controls, and will own the world, physics, entities and simulation state. Do not implement simulation or collision logic in React.

Day 2 has a live game instance with four focused scenes (three initial scenes plus a temporary integration target). There are no gameplay mechanics or external game assets yet.

## Current layout

```text
src/
  app/                 React entry point and application shell
  components/          Dedicated React Phaser host
  constants/           Shared project identity
  game/
    config/            Game configuration and stable scene keys
    scenes/            Boot, Preload, Menu and temporary Development scene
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
- `Phaser.AUTO` selects WebGL where available, falling back to Canvas. Arcade Physics is initialized with zero gravity and debugging disabled for future top-down play; no physics bodies or collision systems are created. Audio is disabled until there is an actual audio use case.
- No scene has a custom per-frame update loop or unnecessary asset requests.

## Native scene flow

```text
BootScene -> PreloadScene -> MenuScene
                               |
                          Start / Enter
                               v
                       DevelopmentScene
                               |
                          Return / Esc
                               v
                           MenuScene
```

Scene keys are centralized and passed to native `scene.start`. Boot is intentionally lightweight. Preload queues no nonexistent assets; its loader error handler reports real failures and prevents the menu transition if a required asset fails. The temporary menu and development screen use Phaser-native rectangles and text; pointer controls and keyboard handlers are removed by scene shutdown/engine teardown. Both transition handlers guard against repeated activation. The development scene is not a playable world.

## Planned communication

Use an explicitly typed event/command boundary between React and Phaser. Phaser is the authority for gameplay state. Immutable, serializable snapshots can drive React HUD state; UI commands such as pause or item selection will be validated and applied by the engine. Never mirror the entire simulation in React or put Phaser runtime objects in persistence. Subscribe/unsubscribe at the lifecycle boundary. Introduce a shared state library only when actual needs justify it.

## Planned systems

Build scenes, entities and focused systems incrementally: world and interaction, inventory and survival, AI and combat, day/night, audio, radio, and save/load. Keep pure rules testable separately from Phaser when practical; prevent cycles between UI and engine. Future saves will store versioned serializable data using LocalStorage, not live engine objects. No future-system stubs are included in Day 2.

## Quality checks

TypeScript uses strict checking and bundler-compatible resolution. ESLint checks TypeScript and React hooks. The dependency lockfile should be committed and `npm ci` used for clean installs. The production build includes the TypeScript check; lint remains an independent gate. Playwright tests use a development-only StrictMode fixture to observe native scene creation, game creation/destruction, running loops and paired DOM listeners, including immediate remounts. The regular application is tested at four viewport sizes. The fixture is not an entry point in the production build.
