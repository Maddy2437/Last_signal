# Development log

## Day 1 — Project foundation (2026-12-19)

### Objective

Establish a clean React/TypeScript/Vite/Phaser 3/Tailwind foundation in the existing repository, without creating gameplay or mounting the engine.

### Implementation

- Preserve the existing `main` history and expand the original README.
- Establish the application entry point, minimal landing view, shared identity and styles.
- Pin direct dependency versions and commit the npm lockfile.
- Configure strict TypeScript, consistent source aliases, ESLint, Vite, and Tailwind's Vite integration.
- Install Phaser 3 and create type-checked viewport defaults, with no live game instance.
- Document current scope, architecture, and local commands.
- Exclude dependency folders, generated output and local secrets from Git.

### Decisions

- React owns UI; Phaser will own game simulation.
- Use Tailwind's Vite integration and CSS-first theme tokens rather than additional PostCSS configuration.
- Use a typed, provisional 640×360 viewport for pixel-art rendering.
- Do not add Zustand, a testing framework, a backend, assets, or placeholder gameplay systems before they are needed.

### Verification

Verified with Node.js 24.24.0, npm 11.21.3 and Git 2.56.1.

| Check | Result |
| --- | --- |
| Clean install (`npm ci`) | Passed |
| Phaser dependency | 3.90.0 installed; viewport type-check passed |
| TypeScript (`npm run typecheck`) | Passed |
| ESLint (`npm run lint`) | Passed; zero errors/warnings |
| Development server | Started; HTTP 200 |
| Production build (`npm run build`) | Passed; 31 modules transformed |
| Production preview | Started; HTTP 200 |
| Browser smoke checks | Headless Chromium 158.0.8127.0; dev and preview at 1440×900 and 390×844; correct title, tagline and styles; no horizontal overflow, console errors, uncaught exceptions, failed requests or canvas |

Browser checks used separate temporary Playwright/Chromium tooling because the system Chromium launcher was unavailable. No browser-test libraries were added to the project. npm emitted environment/configuration and install-script notices, but installation and all verification gates succeeded. No dependency security audit or deployment verification was performed on Day 1.

### Pending (Day 2 or later)

Engine lifecycle, boot/preload and world scenes, gameplay, asset production, full menu, input and physics, game events, system logic, save/load, and deployment. None of these is implemented on Day 1.


## Day 2 — Phaser integration (2026-12-19)

### Scope and decisions

- Confirmed clean `main` at Day 1 commit `5340e59e2313e865e98e135c54ca56684d24fa95` before editing.
- Replaced the Day 1 React-only intro with a dedicated `GameCanvas` host; retained the project identity, dark palette and strict compiler settings.
- Composed a fresh Phaser 3.90.0 configuration with AUTO renderer, fixed 640×360 logical viewport, FIT and CENTER_BOTH, pixel art / no antialiasing, Arcade Physics (zero gravity, debug off), and no audio assets or bodies.
- Implemented native Boot, Preload, Menu and temporary Development scenes with centralized keys, Start/Return pointer buttons and Enter/Escape shortcuts.
- Preload deliberately loads no external files. Required future asset failures are reported and block the next scene.
- Deferred engine creation until an animation frame to survive StrictMode effect replay. Request teardown via native Phaser destroy, wait for the destroy event before recreating on the same host, and remove keyboard handlers at scene shutdown.
- Added `@playwright/test` 1.66.1 as a development-only regression dependency; no new runtime dependencies.
- Browser regression initially exposed an upstream Phaser 3.90.0 leak: after three full lifecycles, three canvas wheel and three document visibility listeners remained. Added a small version-locked postinstall patch to remove them and make focus/blur listeners removable without replacing host window handlers. Re-test on future Phaser upgrades.

### Verification

| Check | Result |
| --- | --- |
| Clean `npm ci` including the Phaser patch | Passed |
| TypeScript / ESLint | Passed |
| Playwright Chromium suite | 2 tests passed |
| Native scene order | BootScene → PreloadScene → MenuScene |
| Start/Return | Pointer and Enter/Escape worked; no extra engine instance on scene changes |
| Scaling | 1440×900, 1024×768, 1920×700, 390×844; single 640×360 canvas, centered and 16:9 |
| StrictMode lifecycle | 3 game instances created, 3 destroyed, peak active 1; 0 running loops and no canvas after unmount |
| DOM listeners | Phaser-specific listener counts returned to baseline after first teardown; all tracked counts stable across subsequent remounts |
| Dev server and browser | Passed; zero console/page errors or failed requests |
| Production build | Passed; 41 modules transformed |
| Production preview browser | HTTP 200; correct viewport dimensions; Start/Return canvas screenshots differed/restored as expected; zero console/page errors or failed requests |

Browser used Chromium 158.0.8127.0 with a temporary local executable because the system browser launcher was unavailable. Vite reports its normal large-chunk warning now that the full Phaser runtime is bundled (approximately 1.44 MB minified / 404 KB gzip); it is not hidden or treated as a failed build. The npm environment still emits non-blocking proxy/install-script notices. The screen is intentionally minimal and uses no generated art.

### Pending (Day 3 or later)

Player/world, collision rules, gameplay systems, game assets, audio, final menu polish, deployment and save/load. No gameplay was implemented.

## Day 3 — Player mechanics (2026-12-19)

### Scope and implementation

- Inspected the clean existing `main` at Day 2 commit `1ef3fd9aec2d8288d260665e15e86d2ae90f9364`, including the Phaser configuration, native scenes, React lifecycle, input, tests and version-locked Phaser patch. No new dependencies.
- Replaced the temporary DevelopmentScene with WorldScene. Start/Enter enters the arena; the camera-fixed Menu button or Escape returns to the existing menu. The arena restarts at the original spawn without creating another Phaser game.
- Added the Player Arcade Sprite, a reusable movement-input interface, scene-owned keyboard implementation, centralized world settings, and a static procedural ground. No final sprites, tilemaps or external art.
- World is 1280×720 world pixels (viewport 640×360) with spawn (640, 360), a 24×24 dynamic player body, zero gravity and bounce, and native world-bound collisions only. The native test surface and direction marker visually identify the player and movement.
- Walking speed 112 px/s, sprint speed 176 px/s. Eight-direction input uses ORed aliases and independently cancels opposites. Normalize vector with hypot before speed multiplication; stop by setting velocity to zero when the direction vector cancels or all movement keys release. PRE_UPDATE applies velocity before the explicit fixed 60 Hz Arcade simulation. Sprint does not consume stamina.
- Main camera uses native follow and 0.16 interpolation on both axes, centered at spawn and clamped to world bounds. The initial camera test exposed a several-pixel convergence stall caused by Phaser flooring scroll during lerp; fractional scroll resolved it while maintaining nearest-neighbor pixel-art texture filtering. The player remains rendered above the temporary control strip at world edges.

### Verification

| Check | Result |
| --- | --- |
| TypeScript and ESLint | Passed (zero errors) |
| Production build | Passed; 45 modules transformed; 4.38 s; JS 1441.38 KB / 405.42 KB gzip |
| Playwright Chromium suite | All 5 tests passed (33.4 s) |
| Eight directions | Actual WASD and arrow inputs; all 4 cardinals on both bindings and all 4 diagonals |
| Speed / diagonal normalization | Asserted actual native-body velocity magnitude and position displacement per physics step; 112 px/s walk and 176 px/s sprint |
| Opposite cancellation and aliases | Simultaneous opposing keys cancel per axis; duplicate aliases do not increase speed |
| Idle / stop | Zero velocity and unchanged position after releases, no input and cancelling directions; facing retained when idle |
| Sprint | Shift alone stays still; Shift increases walking speed, diagonals stay normalized, releasing Shift returns to walk speed |
| Frame-rate consistency | Test-only driver runs actual Phaser game steps for equal 0.5 s simulated intervals at 60 Hz and 30 Hz; displacement per native 60 Hz physics step agrees |
| Camera follow | Native scroll moved with player, converged within 2 px of the center after release |
| Physics and camera boundaries | Real keyboard sprint reaches top-left and bottom-right with body inside all four edges; camera clamps to (0, 0) and (640, 360) |
| Regression | Boot/Preload/Menu/World order; pointer and keyboard Start/Return; fresh spawn; one canvas/instance during transitions; StrictMode 3 created/3 destroyed and no accumulated tracked listeners; four viewport sizes |
| Production preview browser | HTTP 200; visible player at spawn; actual diagonal sprint changes rendered view; stopped image remains identical after 500 ms; Escape reproduces original menu; Enter reproduces arena spawn; one canvas; zero console/page errors or failed requests |
| Manual visual review | Inspected actual production screenshots at spawn and after camera follow; placeholder, facing marker, ground reference and unobstructed center player visible |

The browser runner used Chromium 158.0.8127.0 with the existing temporary executable because the default system launcher is unavailable. The production bundle still reports the known non-blocking large-chunk warning. The camera's render-frame interpolation is intentionally native; physics consistency is tested separately at 30/60 Hz. The screenshots show the development arena, not final game art.

### Pending (future days)

Original cinematic pixel art and animation, tilemap/environment construction, gameplay collisions beyond world bounds, enemies, combat, survival attributes, item collection/inventory, radio, day/night, save/load, deployment. Day 4 not started.
