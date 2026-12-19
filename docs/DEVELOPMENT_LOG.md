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
