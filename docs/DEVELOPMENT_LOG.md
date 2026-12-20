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

## Day 4 — Environment blockout and collision system (2026-12-19)

### Scope and implementation

- Inspected clean `main` at Day 3 commit `2df7717140c71ee24f23dab7855c7ba30d734b96` and verified its matching remote. Preserved React–Phaser lifecycle, Phaser 3.90.0 patch, Player, input and camera configuration.
- Replaced the old grid with a coherent 1280×720 abandoned street: 144px-wide east–west asphalt road, two 56px-wide sidewalks, connected alleys and perimeter routes. The center-lane spawn (640, 360) remains unchanged, as does the 640×360 logical viewport. Eight building footprints face the street; two cars, one van, three rubble piles and eight lamps occupy designated footprints. Curbs, faded paint, cracks, boarded storefronts, roof fixtures, weeds and small litter provide temporary visual context.
- `streetLayout.ts` is the shared typed layout for rendering and physics. `createStreetEnvironment.ts` generates one reusable 1280×720 texture per game plus four native storefront text labels. `createStreetCollisions.ts` adds 22 static Arcade zones in one group and one player–group collider per world lifetime. Native fixed-step 60 Hz Arcade separation and existing world bounds handle collisions; the 24×24 player body, walk/sprint speeds (112/176 px/s) and camera interpolation (0.16) remain unchanged.
- Only designated obstacle rectangles are solid; small weeds, litter, shadows and projected lamp poles are decorative. Buildings have no enterable interiors. No external art or new dependencies: original Phaser-native visuals are replaceable and avoid per-frame ground drawing. Scene/physics lifecycle owns objects and colliders.
- Extended the browser fixture with read-only native Arcade static body extent telemetry. Tests use real keyboard input, actual positions and sustained contact, rather than only checking that objects exist. The existing world-edge regression now reaches all four edges along walkable routes. Added an active-WorldScene teardown regression.
- The expanded suite initially exposed a flaky navigation assertion: clearing the south rubble alone could leave the player's body overlapping the adjacent diner footprint. Adjusted the test's route to clear both obstacles; no physics or map change was needed.

### Verification

| Check | Result |
| --- | --- |
| TypeScript / ESLint | Passed; zero errors or lint warnings |
| Playwright Chromium suite | All 9 tests passed (56.1 s) on Chromium 158.0.8127.0 |
| Static geometry and spawn | All 22 native static body bounds match the shared footprints, inside world bounds; spawn clear; one dynamic body |
| Collision behavior | Sustained sprint against a building, a vehicle, rubble and lamp base stops at the actual body edge; diagonal slide into an alley and vehicle/rubble/lamp bypasses succeed |
| Exploration | Actual keyboard movement along center road and both sidewalks; all four body/world boundaries and bounded camera verified along the perimeter |
| Player regression | All eight directions, aliases, normalized walk/sprint, opposing input, immediate stops, 30/60 Hz displacement |
| Scene and lifecycle regression | Boot/Preload/Menu/World, pointer and keyboard transitions, same spawn and body set after restart, three games created/destroyed, maximum one running instance, listener counts restored including active-world teardown |
| Production build | Passed; 47 modules transformed; 4.73 s; JS 1447.40 KB / 407.93 KB gzip |
| Production preview browser | HTTP 200, one 640×360 canvas, actual keyboard travel, sustained vehicle contact stable, Escape and Enter restore the original rendered menu/world, zero console/page errors, zero failed resource requests |
| Manual visual review | Inspected four production screenshots: street spawn, vehicle contact, building facade and traversed alley; checked muted palette, readable player/obstacles, clear walkable routes and no visible debug geometry |

The existing Phaser bundle-size warning and npm proxy/NO_COLOR environment notices remain non-blocking. No actual production deployment was initiated; the compiled build was served locally. Browser testing used the available headless Chromium executable. No new packages or external assets were installed.

### Limitations and future scope

The environment remains a fixed-size, top-down rectangular blockout. Vehicle corners and rubble footprints are conservative, not exact irregular silhouettes. Final tilemaps, art, animation, interior spaces, dynamic obstacles and advanced collision shapes are out of scope. No interactable objects, enemies, combat, survival attributes, inventory, radio, lighting simulation, weather, save/load or additional locations were implemented. No Day 5 work started.

## Day 5 — Interaction and item collection systems (2026-12-19)

### Scope and implementation

- Inspected clean `main` at Day 4 commit `ae639a80e1d456887b8c468953407414e103cadb`, fetched the matching remote, and reviewed the native scene lifecycle, player, input, renderer, collisions and browser fixture. Preserved the 1280×720 world, 640×360 viewport, all static collision footprints, movement, sprinting and camera behavior.
- Added a reusable `Interactable` contract and `InteractionSystem`. Nearest eligible object is selected by squared center distance within an inclusive configurable 44px radius, with deterministic ID tie-breaking, stale/unavailable selection rejection and a native segment-to-solid-footprint reachability check. Collected objects are unregistered. A scene-owned E key receives one non-repeating key-down action per intentional press, including short taps between frames; held and repeated E do not auto-collect.
- Centralized item definitions (Canned Food / food / max 3, Water Bottle / water / max 2, Medical Supplies / medical / max 2), 11 unique pickup placements, interaction radius and three-slot inventory capacity. The limited capacity is intentional to exercise stacking and rejection; it measures occupied stacks, not total units.
- `InventorySystem` stores typed plain-data stacks independent of rendering. Inserts are atomic, fill existing matching stacks before allocating new slots, and fail without mutation if the entire quantity cannot fit. Detached snapshots are serializable; a full slot count still allows filling compatible partial stacks. World pickup destruction happens only after successful insertion; rejected items remain available.
- Created three original 18×18 procedural pixel-art textures, one reusable selection outline, a camera-fixed prompt, 2.2-second success/full feedback and a compact pack summary. Text changes only on selection or inventory changes; no external assets, added packages, per-frame display-object allocation, global state or complex inventory screen.
- WorldScene assembles the systems and clears its key callback, movement/interaction update listeners and object registry on shutdown. The scene owns the run inventory, and restart restores all pickups and an empty pack. Native scene teardown destroys display objects; reusable textures persist only for the game lifetime. Accessibility control text now includes E.
- Extended the existing browser fixture with read-only inventory snapshots, live pickup image IDs and actually rendered text. Added three keyboard-driven browser tests and three engine-independent rule/layout tests. All new browser journeys use real keyboard movement and actual physics rather than teleporting, including a full-pack overflow attempt across the street.

### Verification

| Check | Result |
| --- | --- |
| TypeScript / ESLint | Passed, zero errors or lint warnings |
| Playwright suite | 15/15 passed in 1.2 minutes (12 browser tests plus 3 engine-independent tests) |
| Proximity and selection | Prompt appears/disappears with movement; nearest item changes in overlapping ranges; out-of-range and repeated E do nothing; inclusive boundary, unavailable objects, reachability, ties and unregistering covered by rule tests |
| Resource collection | Actual scene inventory snapshot, pickup image removal, feedback and displayed resource quantities verified; same object cannot be collected again |
| Stack and capacity | Actual street traversal fills three distinct slots, increases Food to 3 despite full slots, then refuses extra Food and leaves it in world. Pure tests cover new stack allocation, bulk atomic rejection, partial stack space, invalid quantities, zero capacity and detached serializable state |
| Lifecycle and Day 1–4 regression | All nine existing tests passed, including real player displacement, collisions, camera and world edges, menu/restart, one instance and listener cleanup. Day 5 restart restores all 11 pickup images and an empty inventory |
| Production build | Passed; 52 modules transformed; 4.76 s; JS 1454.47 KB / 410.47 KB gzip |
| Production preview browser | HTTP 200, one 640×360 canvas, keyboard approach and collection, three distinct inventory quantities, full-pack rejection at Food 3/Water 1/Med 1 with pickup still rendered, Escape/Enter restores menu and original spawn; zero console/page errors or failed resource requests |
| Manual visual review | Inspected production captures of nearest-item outline, pickup prompt, +1 feedback, disappearing collected pickup, readable pack summary, all three distinct quantities and full-pack warning with retained item. No final artwork claimed |

The production build still emits the existing non-blocking Phaser chunk-size warning. Headless Chromium 158.0.8127.0 was used; npm proxy and NO_COLOR environment notices are unchanged. Production was served locally, not deployed. No dependency changes or externally generated assets.

### Limitations and future scope

Interaction range, item stack maxima and slot capacity are configurable prototype values. Pickups are fixed outdoor single-unit resources; all three types stack. There is no drop/use action, item consumption, hunger or health mechanics, enemy AI, combat, crafting, trading, radio, shelter, weather, day/night, save/load, multiple locations or final artwork. The compact HUD is not a full inventory screen. No Day 6 work was started.

## Day 6 — Survival mechanics and resource consumption (2026-12-19)

### Scope and implementation

- Inspected clean `main` at Day 5 commit `fce43c87a00fec29284556b48d2e1f7c02275473` and verified the matching remote. Preserved the existing 1280×720 street, 640×360 viewport, player controls, Arcade collisions, bounded camera, interactions, pickups and React/Phaser lifecycle.
- Added `SurvivalSystem` and centralized `survivalConfig.ts`; Health, Hunger and Thirst start at 100 with maximum 100 and minimum zero. Fictional game-point depletion: Hunger 0.15/s and Thirst 0.25/s. A depleted Hunger causes 2 Health points/s of damage; depleted Thirst causes 3/s. Simultaneous effects add. The pure model validates its configuration, integrates elapsed Phaser simulation time across depletion thresholds and ends the interval at the exact lethal instant. No passive healing or wall-clock/offline progression.
- Added `ResourceConsumption`, extension of the typed existing item definitions and atomic quantity/removal operations. Intentional number-key presses (1 Food +30 Hunger, 2 Water +40 Thirst, 3 Medical Supplies +35 Health) remove one item only on success. Restoration is limited by the maximum; missing resources, full target and ended runs never waste items. Empty stacks release their slot; holding a key does not repeat use.
- Added a camera-fixed `SurvivalHud` with reused bars and numeric game-point labels, amber warnings at or below 20% of Hunger/Thirst, and a minimal run-ended modal. The existing pack summary displays the three controls and successful/blocked feedback. No final art, external assets, new dependencies or extra gameplay systems.
- WorldScene advances the model once per PRE_UPDATE before movement and Arcade physics. Zero Health immediately stops velocity, pauses physics and camera following, clears the interaction prompt/feedback and blocks further movement, depletion, pickup and use. Enter/Restart rebuilds WorldScene; Escape/Menu returns to MenuScene. Fresh runs restore stats, spawn, empty pack and all 11 pickups. All added update/keyboard listeners are scene-scoped and detached on shutdown.
- Added seven engine-independent tests and three native-browser cases; the existing regression suite remains intact. The initial full run passed 24/25; the final scene-transition poll threw during the interval in which WorldScene was inactive. Changed the assertion to tolerate an absent snapshot until the world becomes active. The targeted regression and entire rerun passed.

### Verification

| Check | Result |
| --- | --- |
| TypeScript / ESLint | Passed; zero errors or lint warnings |
| Playwright Chromium suite | 25/25 passed in 1.4 min (15 browser cases and 10 engine-independent rule/layout cases) |
| Model and timing | Exact configured values; equal elapsed time at 30/60 Hz; threshold integration, combined damage, clamping, exact lethal instant, detached state and invalid config covered |
| Resource use | All three real pickups used through number keys; verifies actual stats, quantities, matching stack removal, released slots, maximum clamp, full/missing/ended rejection and held-key suppression |
| HUD and run end | Actual bar widths and numeric labels, warning visibility, zero Health overlay count; freezes physics, player position, stats, pickup and use; keyboard/pointer restart and menu re-entry restore clean state and one game/canvas |
| Day 1–5 regression | All 15 previous cases pass; movement, collision, camera, interaction, pack, scene, responsive canvas and StrictMode cleanup preserved |
| Production build | Passed; 56 modules transformed, 4.63 s; JS 1461.43 kB / 412.59 kB gzip |
| Production preview | HTTP 200; real keyboard collection, full-Health rejection, successful Food and Water use, menu return and restart; single 640×360 canvas; zero console/page errors and failed resource requests |
| Manual visual review | Inspected production captures of initial HUD, rejected full-stat consumption, successful consumption and updated pack, low-resource warning, run-ended overlay and fresh run. Long-run screenshots use an externally accelerated browser clock, not altered production rates or injected game state. Both production sessions reported zero errors/failed requests. |

The production build still emits the existing non-blocking Phaser bundle-size warning. Headless Chromium was used, with the same npm proxy/NO_COLOR environment notices. The built game was served locally, not deployed. No dependencies or package configuration changed.

### Limitations and future scope

All balancing rates, limits and warning threshold are configurable prototype game values. The pack remains a three-slot summary; effects are single-stat, immediate and explicit. Only Hunger/Thirst depletion currently reduces Health. No stamina consumption, enemy AI, combat, weapons, shelter, crafting, trading, radio, day/night, weather, save/load, multiple locations or final artwork. No Day 7 work started.

### Day 6 follow-up — frame-independence audit

- Reproduced a floating-point boundary issue in the committed Day 6 model. With identical elapsed time, a 60 Hz run could retain approximately 1.09e-10 Health points at the theoretical zero-Health boundary while the 30 Hz run had already ended. At a resource's exact depletion boundary a similarly tiny positive residual could remain. Ordinary elapsed-time calculations already matched within tolerance, but the discrete zero and alive states did not.
- Added two engine-independent regression tests in `tests/browser/survival.spec.ts`, both of which failed on the original model. They compare equal-duration 30 Hz, 60 Hz and single-step updates across ordinary depletion, each resource's zero threshold, individual and combined damage, and exact lethal boundaries. They also exercise very large finite deltas, the pre-lethal frame, small positive amounts at very slow loss rates, and unchanged snapshots/restoration rejection after death.
- Fixed `SurvivalSystem.ts` to snap only negligible positive subtraction residue to zero. The tolerance is bounded by 1e-10 times the configured maximum and 1e-5 times the current loss (at most 1e-8 points with the default maximum). Lethal integration cannot extend past the input delta. Configured balancing values, controls, UI and scene ownership are unchanged.
- Independent execution of the actual model across 11 scenarios measured a maximum absolute 30/60 Hz difference of 3.077644805671298e-10 points, within the 1e-8-point test tolerance. Exact zero and alive/dead state matched in all cases.
- Verification: typecheck and ESLint passed; all 27 Playwright cases passed (15 real-browser cases and 12 engine-independent cases, 1.3 minutes); Vite production build passed (56 modules, 4.61 s, JS 1461.58 kB / 412.64 kB gzip). The existing bundle-size warning remains non-blocking.

Corrected Day 6 acceptance:

- [x] Frame-independent depletion **and damage** at 30/60 Hz within 1e-8 points, including exact zero and run-ended transitions.
- [x] Large elapsed-time steps, threshold crossing, bounds, combined damage and post-death freeze verified.
- [x] Full regression suite and production build pass.

No Day 7 work started.

## Day 7 — The Wanderer enemy AI and perception (2026-12-19)

### Implementation

- Inspected clean `main` at the verified Day 6 follow-up commit `719f8edaea39291dde9fec1fad1b3b841420f35e` and fetched the matching remote. Preserved all previous movement, collision, interaction, survival, consumption and scene ownership. One new 22×22 dynamic Wanderer body starts at (940, 350), with a four-waypoint east-street patrol; the same 22 static obstacles are shared by both dynamic actors.
- Added independent, typed `EnemyAISystem`, `EnemyPerceptionSystem`, `PlayerNoiseSystem` and `ObstacleGeometry`. IDLE pauses, PATROL travels between predefined points, INVESTIGATE targets recent sound, CHASE follows a visually confirmed target, SEARCH visits the last sighting and scans before returning to patrol. A newer sound can replace a blocked investigation, but only visual contact initiates CHASE. All decisions use elapsed simulation time and detached observation data.
- Centralized speeds (42 patrol, 70 investigation, 124 chase, 58 search px/s), 850 ms patrol pause and sight-loss grace, 1,500/2,200 ms investigation/search dwell, 185 px sight radius and 110° full field of view. Shared inclusive segment/rectangle tests block sight through the solid street footprints. Walking and sprinting produce short-lived radial footstep events (62/160 px, 350/200 ms intervals, 850 ms expiry) from actual movement in POST_UPDATE, not key state alone. Hearing deliberately does not simulate sound occlusion or play audio.
- Native Arcade bodies enforce obstacles and world bounds. The Wanderer uses normalized px/s velocity, direct clearance checks, at most two local corners of the first blocking rectangle, progress-making intermediate detours for successive blockers, a short contact recovery, and fallback/skip if a target is unreachable. A 450 ms lack-of-progress watchdog and 300 ms route retry prevent indefinite pushing into a known obstacle. No global pathfinding or teleporting. It stops near a visible player (27 px) but does not attack, damage or block the player.
- Created the original procedural muted rust-coat placeholder, with subtle state-dependent tint. Optional cone, sight line and state text are configured off in production. WorldScene owns the enemy and noise lifetime, stops both actors on run end and resets one enemy on restart. No new dependencies, asset downloads, global state, game instances or extra update listeners beyond the existing scene coordination.
- Added 10 engine-independent and six actual-browser tests. Updated two previous dynamic-body-count assertions from one to two, retaining all previous movement and lifecycle assertions. A test measuring frame-window displacement initially saw one extra native fixed step due to Arcade's fractional accumulator; it now compares displacement per actual native physics step, including the one-step boundary tolerance. Controlled actor placement and direct physics probe are explicitly test-fixture-only.

### Verification

| Check | Result |
| --- | --- |
| TypeScript / ESLint | Passed; zero errors or lint warnings |
| Full Playwright Chromium suite | 43/43 passed in 1.6 min: 27 previous cases, 10 new engine-independent cases and 6 new browser cases |
| AI states and perception | All specified transitions tested; patrol pause/resume, inclusive sight radius and FOV, behind/out-of-range rejection, obstacle occlusion, one-shot sound event expiry, stronger sprint noise, sound-only investigation, remembered position and search/reacquisition |
| Movement/physics | All patrol legs clear; actual 30/60 Hz fixed-step movement agrees; real keyboard approach produces confirmed chase; car blocks sight, hidden player is not tracked, sound-only detour passes car; forced native body motion stops at car and bounds and resumes movement after contact |
| Lifecycle | One enemy with one existing game, two dynamic bodies and 22 static bodies. Run-end freezes velocity, position and AI snapshot. Restart/menu re-entry recreate one fresh enemy; existing StrictMode lifecycle and Day 1–6 tests pass |
| Production build | Passed, 62 modules, 4.93 s; JS 1471.83 kB / 415.97 kB gzip |
| Compiled production preview | HTTP 200; actual keyboard sprint encounter, menu and new run; one 640×360 canvas; zero console/page errors and zero failed requests |
| Browser state captures | Real rendered Chase (visible), Search (hidden behind east car, held last known), Investigation (audible=true, visible=false, bypass waypoint) observed in test fixture; all sessions had zero errors/failed requests. Production encounter independently captured with real player keyboard input. Visual review confirmed readable existing HUD and distinguishable original enemy silhouette. |

### Limitations

The enemy is a provisional single actor, not a combat opponent. It does not attack, deal damage or impede the player body; it can stop near the player. Hearing is one recent event with radial distance, without wall attenuation. Sight is geometric, not tied to lighting. Local corner recovery handles simple and successive blockers but is not complete global pathfinding; narrow or complex unreachable cases are deliberately abandoned. No attacks, weapons, combat, final artwork, additional enemy types, day/night, radio, shelter or save/load implemented. The existing Vite/Phaser size warning remains non-blocking; the production build was served locally, not deployed. No Day 8 work started.

## Day 8 — Enemy attacks and player damage (2026-12-19)

### Implementation

- Inspected clean local main at Day 7 commit `781146b1a9cce907aae4a0c4caed52d3fb566568`; the remote was still at Day 6 follow-up `719f8edaea39291dde9fec1fad1b3b841420f35e`. Both milestones were explicitly authorized for publication after verification.
- Added the engine-independent EnemyAttackSystem, with configuration in enemyConfig.ts: 32 px inclusive center distance, 15 HP, 175 ms windup, 350 ms total attack, 1,500 ms start-to-start cooldown. Requires living, visible CHASE target and shared solid-footprint obstruction check at start and commit; invalid observations interrupt the attempt and retain cooldown. Each attempt can hit once, and long simulation steps do not replay missed attacks.
- Wanderer stops applying velocity during active attacks and caps its direct chase approach against the existing 27 px stop radius. Player remains free to leave; there is no actor-to-actor collider. SurvivalSystem.damage returns actual clamped HP lost; no duplicate health, independent timer or new dependency.
- WorldScene uses the common simulation clock, updates survival first, and uses one game-over path for both depletion and hits. Both actors stop, attack becomes disabled, physics and interaction/use stop, and fresh scene creation resets attack, health, pickups and inventory. Existing Phaser lifetime and native static collisions are preserved.
- Restrained procedural feedback: attack tint, 200 ms player tint and 450 ms camera-fixed hit indicator. Feedback expires in simulation time, is cleared at run end and does not persist across shutdown.
- Added six independent rule tests and three actual-browser tests. Initial browser launch failed because the system Chromium executable was missing; downloaded a temporary Chromium 158 executable outside the repository, configured it through the existing environment variable, reran the targeted cases, and then ran the full suite successfully. No browser package or artifact was added to the project.

### Verified results

| Check | Result |
| --- | --- |
| TypeScript and ESLint | Passed; zero errors or lint warnings |
| Full Playwright Chromium suite | 52/52 passed (1.7 min): 24 browser cases and 28 engine-independent tests, including all 43 Day 1–7 cases |
| Attack rules | State, range, visibility, solid obstruction, windup, one hit, cooldown, repeat attack, cancellation, 30/60 Hz hit equivalence, large delta, invalid time/config and pending attack on depletion death |
| Health | Actual HP loss, invalid amounts, restoration clamp, lethal hit clamp, independent ongoing depletion and unchanged ended-run state |
| Native browser | Pursuit stops during attack; 100 → 85 HP; feedback and tint expire; cooldown prevents repeated hits; player escape resumes pursuit; cancelled windup leaves HP unchanged; repeated hits end the run once; physics, actors, inventory and health freeze; restart/menu and instance counts pass |
| Production build | Passed: 63 modules, 4.95 s; JS 1474.90 kB / 416.87 kB gzip; pre-existing bundle-size warning |
| Compiled production preview | HTTP 200, real keyboard sprint and pursuit; consecutive hits observed at 85 and 70 HP, then zero HP and successful Enter restart restored 100 HP; one 640×360 canvas; zero console/page errors and failed requests. Captured actual approach, hit, run-ended and new-run frames. |

### Limitations and scope

Provisional numbers and original placeholder artwork only. Attacks evaluate frame-sampled positions/visibility; timing can be quantized to one update and long frames do not catch up missed attempts. Actor bodies remain mutually nonblocking, so deliberate player overlap is possible. Existing local obstacle bypass is not complete global navigation. The bundle-size warning is unchanged. No weapons, player attacks, additional enemy types, advanced animation, world expansion or other future systems; no Day 9 work started.

## Day 9 — Day–night cycle, ambient lighting and visibility (2026-12-19)

### Scope and implementation

- Inspected clean local and remote main at Day 8 commit `79bda549c038811ec5ad2c5ff73ebfbdaf1768d0`; the user authorized publishing Day 9 after verification.
- The original 20-minute suggestion has no separate dawn budget and the existing finite supplies cannot reliably sustain a run through dawn. Reserved the last sixth of the night allocation for dawn and, with explicit user approval, scaled the whole cycle to **12 minutes** without changing any survival rates, supply placements, enemy movement values or inventory rules. DAY 432 s, EVENING 72 s, NIGHT 180 s, DAWN 36 s; starts 08:00 AM. The fictional clock anchors are 08:00, 18:00, 20:00, 06:00, and wraps to 08:00. Minutes progress linearly within a phase, at intentionally different speeds between phases.
- Added the pure DayNightSystem and centralized timing/lighting configuration; elapsed simulation deltas only, compensated fractional-frame accumulation, O(1) wrapping and boundary-crossing count, validated configurable phase durations and clock anchors, smoothstep darkness, pause and detached snapshot. No new timer or global state. WorldScene updates from actual alive elapsed time returned by SurvivalSystem.advance; a lethal long frame ends the clock at the exact death instant. Attack and depletion death use the existing run-ended path. Scene pause naturally suspends progression; menu and shutdown discard the paused scene clock; restart resets it.
- Added one cached original 512×512 radial blue-black darkness texture and one reused world-space image following the player. At night, opacity blends from 22% within 48 px to 76% at 220 px; the image alpha changes continuously with the phase, and disappears during day. The Wanderer is drawn below the shade; the player and HUD stay legible. No physics changes, external visual assets or new dependencies.
- Added TimeHud, a native upper-left panel showing AM/PM clock and phase/visibility label. Text changes only at minute/phase boundaries. Wanderer visual radius interpolates from 185 to 220 px, preserving its 110° field of view, solid obstruction checks, 62/160 px hearing and all AI states, movement and attack settings.
- Added seven pure system tests and four real Chromium scene tests. The accelerated clock fixture initially applied its override twice because waking the game loop can issue another frame; changed the development-only helper to apply the requested delta exactly once. Adjusted restart polling to wait for an unpaused new clock rather than only DAY, which an ended run may already display after wrapping. All final targeted and full tests passed. In addition to clock-only phase visualization, a full-cycle browser test uses actual E/number key resource collection and consumption, advances the entire real simulation without overriding the clock, and reaches the next morning alive.

### Verified results

| Check | Result |
| --- | --- |
| TypeScript / ESLint | Passed; zero errors or lint warnings |
| Full Playwright Chromium suite | 63/63 passed (1.8 min): 52 existing tests plus 7 new pure rules and 4 new browser cases |
| Clock rules | Initial 08:00, exact boundaries/wrap, equal elapsed 30/60 FPS and single large delta, multiple cycles, monotonic lighting, invalid deltas/configuration, paused freeze, exact lethal alive duration |
| Native lighting/HUD | All four phases and repeated cycles, actual alpha values, one reused darkness object and clock, object count stable at 79, player movement and shade follow |
| Enemy | Real actor rejects a 200 px target during day, acquires it at night, solid obstacle blocks sight, night attack reduces Health to 85; pure tests cover inclusive 185/220 px boundaries, FOV, building/vehicle occlusion and independent sound |
| Lifecycle | Exact lethal freeze, unchanged ended clock, fresh day on restart and menu re-entry, React unmount/remount produces one canvas and one shade; previous gameplay regressions all pass |
| Full-cycle playability | Native elapsed simulation test uses existing resources and completes 720 seconds across all phases, reaching 08:00 AM alive without changing survival configuration or timing |
| Production build | Passed, 67 modules, 6.41 s; JS 1479.82 kB / 418.45 kB gzip; existing Vite bundle-size warning |
| Compiled preview | HTTP 200, 08:00 AM HUD visible, real keyboard movement and menu/re-entry, exactly one 640×360 canvas; zero console/page errors and failed requests |
| Browser visuals/performance | Captured day, evening, night and dawn from the actual dev fixture (only clock accelerated) and production start separately. Night sample over 100 animation frames: mean 16.665 ms, p95 16.8 ms on this headless Chromium environment. Not a hardware benchmark. No render objects accumulated; no observed lighting artifacts, errors or failed requests. |

### Limitations

This is procedural visual visibility, not physical lights, shadow casting, player stealth, flashlight or battery mechanics. Clock phases are intentionally paced differently relative to displayed fictional time. The 12-minute values are provisional and configurable; the initial 20-minute balance can be reconsidered when the world and supply economy expand. Existing nonblocking actors, bounded local AI navigation, placeholder artwork and Vite/Phaser bundle-size warning remain. No weather, radio, shelter, save/load, additional enemies, new combat or Day 10 work started.

## Day 10 — Flashlight, directional lighting and battery management

### Implemented

- Added configurable `FlashlightSystem` and `flashlightConfig.ts`: starts off at 100 points, drains 0.35 points per active second, clamps to zero and automatically switches off, restores up to 35 points per battery, warns below 20%. The system is independent of Phaser, validates configuration, ignores invalid deltas and freezes on run end. WorldScene supplies the same alive elapsed simulation time as the clock; native F down ignores repeats and is cleaned up on shutdown.
- Extended the existing `AmbientLighting` with a cached right-facing 190 px / 65° procedural mask and shade variant; the existing ambient image switches texture and rotates with the player's facing while a reusable warm beam image follows the player. Daylight stays normal, night darkness is visibly cut out in the wedge, and evening/dawn retain smooth alpha progression. No new rendering dependency or per-frame graphics/texture allocation.
- Added three original 18×18 battery pickups at (348,275), (782,452) and (1190,450). Battery is a typed instant-charge resource, excluded from the existing three-slot inventory and number-key use types. E and the existing geometry-aware interaction system apply only the missing charge, reject full pickups without deletion, and unregister collected objects. All eleven original pickups, survival values, AI and attacks and 12-minute cycle are unchanged.
- Added camera-fixed `FlashlightHud` beneath the clock: F ON/OFF, battery percentage/bar and LOW BATTERY or BATTERY EMPTY. The update path freezes and hides the beam on either form of lethal damage; restart restores the full/off state and all pickups.
- Added six pure rules and four actual Phaser scene browser tests. The first diagonal-facing test sampled after sequential key releases, which can legitimately leave a cardinal direction as the last facing. Corrected the test to sample while both keys are down, then separately verify idle facing. All final targeted tests passed.

### Verified results

| Check | Actual result |
| --- | --- |
| TypeScript / ESLint | Passed with zero errors or lint warnings |
| Full automated Playwright suite | 73/73 passed (1.9 min): all 63 Day 1–9 tests, 6 new pure rules and 4 native browser tests; 41 pure rules and 32 browser scenarios total |
| Battery timing | Equal 30/60 FPS and single elapsed delta at 100 s, 235 s, exact exhaustion and large delta (8 decimal-place comparison); off/invalid/paused deltas do not drain; exact zero auto off and activation rejected |
| Native control and lighting | Held F repeats ignored, all eight real keyboard movement directions, idle facing preserved, camera clamp and sprint; one shade and beam; actual cutout texture alpha reduced by >80% at 100 px forward, unchanged behind, outside angle and past range |
| Day–night / perception | Beam works through all four phases without resetting or changing 185–220 px sight radius; old occlusion, AI and enemy attack tests all pass |
| Native recharge | All 14 pickups register; full charge leaves battery in street; E restores 35 points while on; cap at 100; pickup removed once; pack unaffected; food collection still works; all pickup approaches pass the shared geometry test |
| Native lifecycle | Low and empty HUDs, deplete and recharge, exact alive-time death freeze, fresh restart and menu/restoration, React unmount/remount and one canvas/beam; no duplicate instances |
| Production build | Passed, Vite 7.3.8, 70 modules, 5.41 s; JS 1484.83 kB / 420.02 kB gzip. Existing chunk-size warning, no build errors |
| Actual compiled browser | HTTP 200; 640×360 canvas; real keyboard F toggle and player movement, menu/re-entry, one canvas; zero console/page errors or failed requests |
| Visual verification | Captured real rendered night off/on, 17% low battery, successful +35% recharge (52% displayed) and production daylight on. Night captures use test-only clock acceleration and controlled elapsed frames/position; no production debug hooks or mocked rendering. Checked screenshots for clipping and visible lighting artifacts. |
| Frame pacing sample | Headless Chromium, 100 consecutive animation frames with real movement: day→evening mean 16.667 ms / p95 16.8 ms, night mean 16.666 ms / p95 16.7 ms. One light and canvas, zero errors. Not a hardware benchmark. |

### Limitations and decisions

The flashlight does not alter enemy perception or hearing. Obstacle-based AI and interaction line of sight remains intact, but the visual cone does not cast physical shadows or clip against building/vehicle footprints. Immediate recharge avoids an extra inventory slot or activation key; the three battery locations and charge economy are provisional. Art remains a procedural blockout, and the existing Phaser bundle-size warning remains. No shelter, radio, extra enemy types, crafting, new combat, save/load, or Day 11 features were introduced.

## Day 11 — Safehouse, shelter protection and rest

### Implemented

- Verified clean local/remote main at Day 10 commit `03da90eb7f580836c0d1370cde5bdb6a281628f2`. Added one configured safehouse to the existing Auto Service garage. Exterior access at (1110,246), sheltered position at (1110,185), original 64×72 pixel cutaway nook; existing 44 px interaction radius and solid garage footprint remain. No new map, scene, asset pack, dependencies or pickup changes.
- E enters only from the accessible threshold, moves the player to the fixed protected pocket and disables only the player's Arcade body. E exits back to the clear threshold, restores the body and cancels unfinished rest. The garage remains solid for the Wanderer and ordinary movement. Interactions inside are restricted to the exit; supply use remains available.
- Protection independently overrides attack eligibility and immediately cancels an existing windup without resetting its cooldown. Sight and sound perception of the sheltered player are suppressed; the enemy continues its existing last-seen search and patrol logic instead of freezing or disappearing. Exit restores normal perception and attack eligibility.
- R starts a deliberate 5-second rest only while sheltered, alive and below maximum HP. On completion it restores up to 15 HP using the authoritative SurvivalSystem; entering or leaving alone never heals, and exit/death cancels incomplete rest without partial rewards. No additional inventory cost. Rest splits elapsed simulation frames at the completion boundary; lethal depletion at or before that boundary wins. Hunger, thirst, depletion damage, clock and active flashlight battery continue, with shared alive elapsed time and run-ended handling.
- Added the compact camera-fixed shelter HUD, entrance marking, protected cutaway and changing E prompt; progress, completion, full-health rejection and cancellation feedback use scene-owned objects. Restart resets the shelter and listeners, and menu/shutdown use the established Phaser cleanup.
- Found a real rapid-input bug in the initial full suite (83/84 passed): Phaser 3.90 keyboard queue replay can redispatch an earlier keydown when E, R or F arrive before POST_STEP. A scene-local WeakSet of DOM keydown events now rejects replays as well as normal OS repeats, while allowing separate intentional presses. Added a deterministic browser regression using multiple native DOM taps in one render task. All five shelter browser cases passed in four consecutive runs (20/20).

### Verified results

| Check | Actual result |
| --- | --- |
| TypeScript / ESLint | Passed, zero errors or lint warnings |
| Full automated Playwright suite | 85/85 passed (1.9 min), including all 73 Day 1–10 tests and 12 new shelter cases (7 pure rules, 5 native browser scenarios); 48 pure and 37 browser tests total |
| Rest timing | 30/60 FPS and one elapsed delta produce the same 15 HP restoration; large frame split at exact completion; max-health clamp; lethal depletion before/at completion prevents rest restoration; no further updates after death |
| Native shelter | Actual threshold navigation, range rejection, no repeat or replay, protected fixed pocket and full-health rejection, exit, windup cancellation with preserved cooldown, autonomous enemy search outside solid garage, resumed attacks after exit |
| Native rest and lifecycle | Progress, completed restoration, resource consumption, clock and battery drain continue, exit cancellation, depletion death freeze, fresh-run reset of shelter objects and listeners, previous movement/AI/inventory/lighting tests pass |
| Production build | Passed, Vite 7.3.8, 74 modules, 5.56 s; JS 1492.06 kB / 422.22 kB gzip. Existing large-bundle warning; no build errors |
| Browser visuals | Entrance, protected interior, active rest and completed rest captured from real Phaser rendering with controlled scenario positioning and simulation for repeatability. Separately navigated the corrected compiled production app from default spawn using actual keyboard controls, entered the garage, attempted rest at full HP, toggled the flashlight, exited and restarted; HTTP 200, one 640×360 canvas, zero browser console/page errors, failed requests or HTTP error responses. |

### Limitations and decisions

This is a stationary, access-controlled cutaway within the existing solid garage, not a fully walkable building interior. Rest healing is configurable and repeatable when below maximum HP, subject to the normal ongoing survival costs; provisional balance. Protection affects enemy attacks only, not resource depletion or lighting. The enemy may resume pursuit outside the door, so exiting is not guaranteed safe. Placeholder artwork, local AI navigation, existing light cone without physical shadow casting and the Phaser bundle-size warning remain. No Day 12 work started.

## Day 12 — Emergency receiver, tuning and first narrative transmission

### Implemented

- Verified clean local and remote main at Day 11 commit `da1d911f326e84419c4e54661c2d08085f268fba`. One original procedural radio at (1128,164) inside the existing fixed garage safehouse; no map/scene, collision, pickup or dependency changes. Q selects the receiver through the existing interaction registry/range/reachability checks, preserving E for entry/exit and pickup interaction.
- `RadioSystem` is a pure run-local model. Integer tenths of MHz: 80.0–108.0 inclusive, initial 90.0, 0.1 step, station at 96.7, strong range ±0.5, lock ±0.1, detection radius 2.5 MHz. Powered signal increases deterministically from 5% far away to 75% at strong-range edge and 100% at exact centre. Enter explicitly acquires a valid signal; invalid frequencies cannot reveal text or discovery. Left/right tap once, held scan starts after 350 ms at 90 ms cadence, at most one step per update; existing DOM-event replay guard applies to all radio keys.
- `radioConfig.ts` contains the supplied first broadcast, `silence-emergency-001`, Unknown Emergency Transmission, eight readable fragments over 33.5 active simulation seconds. Discovery occurs once on successful lock; detached serializable discovery IDs and dial persist on close/reopen within the run. Explicit Enter can replay; power off, retune or close interrupts; no automatic replay. A new run clears discovery and resets the dial to 90.0, power off.
- Native 640×360-compatible receiver faceplate: amber frequency, power, segmented signal meter, deterministic static waveform, lock status, wrapped message and fragment progress. Persistent Northern Evacuation Zone clue remains when closed/left. F powers radio only in modal; Escape/menu button closes receiver first; E/Q/R/number keys do not act while open. Header, shelter/flashlight control hints, pack use hint and menu button adapt to the mode, leaving existing HUD data visible. Closing restores ordinary controls; E then leaves the stationary shelter.
- Optional Web Audio graph: one lazily allocated context on F, seeded looping band-limited noise, synthesized short on/off clicks, lower interference gain near station and during transmission. No voice recording or downloaded/generated audio asset: timed text is the narrative playback representation. Context creation/resume failure leaves text and normal simulation functional. Off/close stops noise; death/menu/remount dispose the graph and close its context. No independent gameplay timer or change to enemy hearing/light battery rules.
- Radio advances using actual alive elapsed simulation time through the established survival/shelter path; hunger, thirst, time, ongoing rest, active flashlight drain and enemy protection remain in effect. Game-over closes radio and audio, prevents interaction, and restart creates fresh initial state.

### Verified results

| Check | Actual result |
| --- | --- |
| TypeScript / ESLint | Passed; zero errors or lint warnings |
| Targeted tests | First run 12/14 passed; two test setup issues corrected: movement assertion was aimed at a solid lamp, and remount button retained HTML focus so Enter reactivated it. Subsequent targeted run 14/14 passed (12.3 s). |
| Full final Playwright suite | 99/99 passed (2.1 min); 85 previous tests plus 8 new pure rule tests and 6 native browser scenarios; 56 pure and 43 browser tests total |
| Radio rules | Initial and modal state, integer bounds, symmetric signal strength, inclusive lock threshold, bad lock rejection, all eight sequential chunks, 30/60 FPS and large-delta equivalence across exact boundaries, interrupt/replay, unique serializable IDs and fresh run reset |
| Actual Phaser interaction | Reachable only from inside, Q prompt, F does not change flashlight, modal movement/interaction suppression, rapid distinct DOM events and held scan, correct lock plus all eight rendered fragments, clue and dial persist without automatic playback, leaving resumes movement |
| Life cycle and survival | Clock, hunger, thirst, active flashlight charge continue at existing rates and shelter protection remains active; lethal simulation closes receiver and audio; new run initial state, one canvas/receiver/HUD; blocked audio text still works; real AudioContext closes on menu and React remount |
| Production build | Passed, Vite 7.3.8, 79 modules, 5.56 s; JS 1506.27 kB / 427.14 kB gzip; existing large chunk warning |
| Actual compiled production browser | HTTP 200, from default spawn real keyboard navigation to safehouse, Q and F, 67 genuine right arrow taps to 96.7 MHz, lock, complete normal-time broadcast, close/reopen with discovered clue, exit/menu/start; one 640×360 canvas, zero console/page errors, warnings, failed requests or HTTP errors |
| Browser audio probe | Native Web Audio analyser samples (test-only observing actual gain nodes in compiled browser): weak-signal RMS 0.039614, strong-signal RMS 0.002082 (~94.7% lower); nonzero procedural audio signal, observed context closed after menu. No physical speaker/listening test. |
| Actual screenshots | Seven compiled gameplay states captured: radio inside, weak, strong, first message, third fragment, complete, previously discovered. Visual inspection verified legibility and unchanged survival readouts; context-control hints were adjusted after the first production walkthrough and final captures use the corrected build. |

### Limitations and decisions

The receiver uses fictional frequencies and text with synthesized interference, not real radio hardware, networking or spoken voice recordings. Q is chosen because the fixed Day 11 interior provides no walkable route to separate E targets. Discovery is in-memory only and recorded on lock, not on completion. The first message may be replayed explicitly and the dial is preserved until a fresh run. Audio feedback has no effect on enemy perception, and no extra receiver battery/resource cost is introduced. Provisional pixel-art blockout and bundle-size warning remain; no long-duration heap profiling or physical audio-device listening performed. No Day 13 work started.

## Day 13 — Persistent save/load and recovery

### Implemented

- Inspected clean local and remote `main` at Day 12 commit `4c63afac142ebccb91f90df27843855622a4e35e`, including native scenes and host lifecycle, player/Wanderer/AI/attack, survival/inventory/interaction, time, light, shelter/rest, radio/audio, tests and Phaser patch. Node 24.24.0, npm 11.21.3, Git 2.56.1; unchanged locked dependencies (Phaser 3.90.0, React 19.3.1, TypeScript 5.9.3, Vite 7.3.8). No added packages or external storage.
- Version 1 plain schema, separate snapshot serializer and unknown-data validation, single LocalStorage key `last-signal.save` and temporary `last-signal.save.staging`. Whole validated snapshot staged and read back before atomic primary replacement. Quota, unavailable storage, missing, malformed, incompatible and invalid saves return recoverable results without automatically changing the primary. Delete removes only those keys and requires confirmation in the menu.
- G explicitly saves only while alive in the protected safehouse, receiver closed, no active rest. A native HUD shows availability and feedback. New Game/Enter starts a fresh run without touching storage; Continue/C loads the latest valid checkpoint and displays timestamp. Game-over offers separate Restart and Load Save, and does not overwrite the checkpoint. Menu warning for invalid data and disabled Continue; click Delete Save twice or Esc to cancel.
- Save and restore player position/facing, live survival numbers, ordered inventory stacks, collected world IDs (including batteries), Wanderer position/facing/previous state and patrol index, light charge/on, cycle time, shelter and tuned radio/discovery IDs. Restore uses a synchronous new WorldScene and fresh models within the same managed Phaser instance before normal update; enemy returns to PATROL at the checkpoint position/index, no active attack/noise/rest/playback or velocity resumes. The existing alive simulation time is retained as the sole playtime authority; no menu/offline time, no independent timer. Fresh New Game explicitly clears prior scene data.
- Two correction findings during verification: native Phaser Body.reset uses a rotated display corner rather than the unrotated centred Arcade body offset; real east-facing shelter entry could reject a valid save and exact initial Wanderer coordinates were shifted. Resynchronize both bodies with updateFromGameObject before reading their centers. Also remove sub-nanosecond clock-minute interpolation residue at exact minute boundaries to prevent a dawn midpoint showing 06:59 instead of 07:00. Added real east-facing save regression and exact pre-update NIGHT checkpoint observation; preserved existing collision/movement architecture.

### Verification evidence

- Initial targeted save tests: 8/8 passed. First full run: 106/108; exact starting enemy position and exact dawn minute assertions exposed the above issues. Corrected targeted rerun: 3/3 passed (6.5 s).
- Final complete regression suite: **108/108 passed (2.1 min)**, comprising all 99 previous checks plus 6 pure save/validation/constructor tests and 3 native browser lifecycle tests (62 pure, 46 browser total). TypeScript and ESLint passed with zero reported errors or lint warnings. Production build passed (84 modules, Vite 7.3.8, 4.63 s; JS 1516.73 kB / 430.72 kB gzip); the existing large-chunk warning remains.
- Compiled production app in Chromium 158.0.8127.0 at HTTP 200: navigated from default spawn via actual keyboard, collected four pickups, consumed one food, turned on flashlight, entered shelter, tuned 67 right-arrow taps to 96.7 MHz, locked emergency broadcast and saved. Checkpoint after discovery: position (1110,185), health 85, hunger 99.2850, thirst 98.3548, battery 98.3609/on, 6.5809 s playtime and matching cycle elapsed, stack contents two water and one food, 4 unique pickup IDs, radio discovery and prior SEARCH state. Refresh retained identical checkpoint bytes and enabled Continue. Closed entire persistent Chromium context/process and reopened with the same profile; Continue restored gameplay, checkpoint state and discovery, one canvas. Re-saving after normal simulation showed only 0.4827 additional active seconds, identical pack/collected IDs/radio, correct ongoing resource/charge changes and PATROL recovery. Left shelter, real game-over from the existing enemy encounter, clicked Load Save and restored previous HP, pack, clock and narrative. Replaced test slot with malformed JSON, observed warning/disabled Continue without a crash, confirmed deletion and verified missing slot/disabled Continue. Zero console errors/warnings, page errors, failed resource requests or HTTP errors. Nine real production captures saved outside the source repository (safehouse, saved, Continue, resumed, remembered radio, game-over, recovered, corruption, deleted).

### Limitations

Origin/profile-local only, one explicit slot, no cloud sync/export/migrations yet. Last successful explicit write wins; simultaneous tabs are not coordinated. Staging needs temporary additional storage capacity, and browser eviction/clearing site data can remove checkpoints. Recovery intentionally restores patrol instead of exact chase/search timers and excludes rest/radio playback; saving is rejected during active rest or receiver mode. Existing temporary art, fixed shelter cutaway, local AI and bundle warning remain. No Day 14 work started.

## Day 14 — Final planned polish and release readiness

### Implementation

- Started from clean synchronized main at b0c73085a88d9ab63443601dab7f7b1060e68441. Inspected the existing source, dependencies, scenes, save/audio lifecycle, assets and milestone records. Node 24.24.0, npm 11.21.3, Git 2.56.1; no new packages.
- Created original cached 24 × 24 actor frames, with idle/walk/sprint (Wanderer patrol/chase) and attack poses. Post-physics movement drives the frame sequence, with unchanged 24/22 px bodies, movement, facing and enemy logic. Game-over freezes animation.
- Added deterministic asphalt wear, roof weathering, broken/boarded windows, vehicle details, evacuation stencil and modest curb vegetation to the existing street texture. Improved garage shelter exterior, warm cutaway and radio cabinet. Three streetlight accents and one interior accent use a shared cached small texture; no change to darkness, flashlight geometry, enemy vision, obstacle footprints or pickups.
- Polished the menu with an original skyline, restrained beacon animation, visible selection, keyboard controls, Settings and Credits. Clear critical-health and mute text, revised game-over styling and missing-checkpoint explanation. Existing scene flow and save controls preserved.
- Added an optional gesture-started Web Audio master mixer, filtered wind, footsteps/sprint, proximity-limited enemy sounds, chase/attack, interaction, pickup/use/rest, switch/tuning, distant metal and short end-run feedback. Radio hiss/clicks share the master; playback remains original text. Master volume (55% default) and mute persist in last-signal.audio.v1 independently of the unchanged v1 checkpoint. End/menu/unmount cleanup uses bounded voices; world entry cue begins on first accepted world gesture, not passive page load.
- Deferred Phaser construction via dynamic import in GameCanvas, retained cancellation and native DESTROY wait; split Phaser vendor from shell/gameplay rather than adding libraries. Scene-owned objects, cached textures and audio sources keep lifecycle ownership local.

### Balance review (no numeric changes)

| Existing tuning | Release decision |
| --- | --- |
| Walking 112, sprint 176 px/s | Keep: sprint outruns the 124 px/s chase, but exposes the larger hearing radius (160 vs 62 px). |
| Hunger 0.15/s; thirst 0.25/s; zero-resource damage 2/3 HP/s | Keep: thirst pressure and scarcity already constrain runs; existing frame-independent thresholds remain intact. |
| Food +30, water +40, medical +35; three occupied stacks | Keep; refill caps preserve deliberate resource use, existing map placements and checkpoint compatibility. |
| Wanderer patrol/investigate/chase/search 42/70/124/58 px/s; sight 185 day/220 night; attack range 32, damage 15, 1.5-second cooldown | Keep; established sprint/cover/shelter counterplay, unchanged collision and perception. |
| Twelve-minute day–night cycle; battery 0.35/s while on, +35 per cell, three pickups | Keep; this is the previously approved small-map cycle and already encourages conserving the flashlight. |
| Rest five seconds, +15 HP, time continues | Deliberately unchanged: costs 0.75 hunger and 1.25 thirst per completed rest. Repeated rest is generous while resources remain, but provides recovery from one enemy hit and cannot stop depletion/death or produce supplies. This is a known balance limitation, not a fixed exploit; longer campaigns require playtesting and rebalance. |
| Broadcast 33.5 seconds; discovery on successful lock | Keep; progress continues on the common alive clock and discovery is persisted. |

### Verification and measurements

- Initial 108/108 baseline regression checks passed with the first polish implementation. Three new browser tests exercise real preferences/keyboard modal behavior, animation/body sizing and death freeze, and one gesture-created master context with bounded voices, live gain and cleanup. The initial targeted fixture tests needed explicit mounting; corrected targeted run 3/3. Combined runs exposed a timing-sensitive radio test observation between separate browser RPCs; an attempted immediate key-up handler also exposed replay of earlier Phaser keyboard events, so it was removed. The existing per-frame cancellation remains. The radio test now samples the held frequency and dispatches key-up in one browser task, retaining both held-scan and no-post-release assertions. Six repeated targeted checks passed (11.5 s).
- Final unchanged release suite: **111/111 passed (2.2 minutes)**. All previous assertions retained, with only the radio release observation made atomic. TypeScript, ESLint (zero warnings) and Vite production build passed (91 modules, 5.21 s). Build hash names match the compiled artifact used for the production walkthrough.
- Production JavaScript (decimal kB, Vite-reported gzip): before 1516.73 / 430.72 total and initial; after 225.51 / 70.77 initial, 93.97 / 33.01 deferred gameplay, 1208.21 / 332.18 deferred Phaser, 1527.69 / 435.96 combined. Initial entry reduced ~85.1%; total JS grew ~0.7%. CSS 9.25 / 2.66. The Phaser >500 kB warning remains; no claim of reducing total transfer size.
- Isolated headless Chromium 158 stationary gameplay 4-second requestAnimationFrame sample at 1440 × 900: baseline 59.75 FPS, p95 16.8 ms, 239 intervals; final 60.00 FPS, p95 16.7 ms, 240 intervals. Approximate browser JS heap 24.5 MB → 26.0 MB; not a soak test, heap-leak certification, or general hardware benchmark. An additional concurrent-load run measured 57.75 FPS.
- Actual compiled production walkthrough: opened menu, changed volume 55→65% and toggled mute, viewed credits, started a new run, collected four pickups, consumed food, toggled flashlight, entered safehouse, saved, tuned from 90.0 to 96.7 MHz with 67 real arrow taps, locked first narrative transmission, saved discovery, refreshed and restarted entire browser context, continued with same inventory/pickup IDs, battery, clock and discovery, encountered enemy (HIT -15 HP visible), reached game-over and loaded checkpoint. Separate test-profile near-night v1 checkpoint at 503.8 seconds exercised transition into NIGHT, rest from 70→85 HP with resources continuing to decrease, flashlight beam after exit, corrupt slot and confirmed deletion, fresh run and continued movement against a building facade. First wall-clock wait left 0.4 simulation seconds of rest; a longer wait verified completion. Production screen captures were visually checked at 1440 × 900; one canvas and successful HTTP 200 in preview. Completed walkthrough and follow-up smoke/rest verification observed zero console/page errors, browser warnings or failed requests; no physical speaker or broad hardware verification. README includes three actual production captures; additional captures delivered separately.
- Deployment discovery found no Vercel project linked to Maddy2437/Last_signal in the connected Hobby team. No new deployment provisioned. Repository is Vite-ready (npm run build, dist), no environment variables required.

### Final limitations

Single original street vertical slice with one enemy and one text transmission, procedural frames/audio, fixed safehouse cutaway and desktop-first interface. No campaign expansion, imported art, speech, mobile controls, cloud saves, long-run heap profiling or physical speaker listening. Fixed HUD may cover world labels near camera edges. Resting is intentionally generous and requires longer playtesting for a future expanded campaign. The engine is lazy-loaded but the large vendor chunk remains; assets are generated and cached on initial scene entry. Audio begins with an actual world key gesture; settings/credits use a separate optional menu context. Gameplay/audio preferences are browser-local. No further development milestone started.

## UI Polish 01 — Native-resolution typography and HUD readability

### Audit and implementation

- Started from clean synchronized main at `a8453af13b8a1b38ff9cc13d0494ef48d5087f73`. The 640 × 360 Phaser framebuffer rasterized tiny UI glyphs before nearest-neighbor enlargement; fractional FIT and high-DPR displays exposed the undersampling. Recorded the complete audit and design decision in [UI_RENDERING.md](UI_RENDERING.md).
- Added a scene-owned, pointer-transparent DOM typography layer with native device-resolution glyphs, device-pixel anchor snapping, actual canvas rect alignment, cached presentation and explicit shutdown/destroy cleanup. Kept the original 640 × 360 pixel-art canvas, centered FIT, camera, physics and input. Two local system font stacks; no downloads, assets or packages required.
- Reorganized clock/flashlight/shelter and survival panels; labeled inventory keys and counts, distinct key accents, more readable interaction/save/health feedback. Increased radio dial and message hierarchy; improved main menu, settings, credits and run-ended modal typography and focus contrast. Original narrative, mechanics, tuning, controls, save schema and dependencies unchanged. Refreshed the three existing README screenshots from the final production preview.
- Used the same pre-change and final compiled production versions for nine matched browser capture states: menu, day, night, low health, inventory, safehouse, radio, game-over and settings. Controlled valid v1 checkpoint fixtures provided repeatable visual states, not production changes.

### Verified results

| Check | Actual result |
| --- | --- |
| TypeScript / ESLint | Passed (ESLint max warnings 0) |
| Full Playwright suite | **114/114 passed (2.5 minutes)**, including all 111 previous tests and 3 new tests |
| New typography tests | 6 desktop viewports × DPR 1/2, canvas/overlay geometry, normal HUD bounds, live labels, key highlighting, modal occlusion, interaction and unmount/remount cleanup; all passed |
| Production build | Vite 7.3.8, 92 modules, 5.84 s; existing Phaser vendor-size warning remains |
| Production Chromium visual runs | All 18 before/after captures; final capture runs observed zero console/page errors or failed resource requests; canvas count 1; no external fonts |
| Build output | CSS 10.40 kB (2.91 gzip), initial JS 225.51 kB (70.77 gzip), lazy game JS 97.70 kB (34.81 gzip), Phaser 1,208.21 kB (332.18 gzip) |

Retained fractional FIT where integer scaling would waste substantial viewport area. Diegetic world signage intentionally remains pixel-art, system-font metrics may vary across operating systems, and the desktop-first interface was tested in Chromium rather than across every browser or mobile platform. No new gameplay milestone started.

## Cinematic Opening 02 — Original hybrid opening sequence

### Implementation

- Started at synchronized `main`, commit `14604b44e5c874d79a34bcbdd131af7e077302cb`. Preserved world, rules, save schema, original radio transmission and native-resolution UI.
- Added IntroScene and six-shot elapsed-time storyboard (35.5 seconds, plus 380 ms exit fade): 2047, THE SILENCE, aftermath, survivor, last signal, title/objective. Four original generated pixel-art plates were cropped to 640×360 WebP and optimized (208,796 bytes total); no new npm dependencies. Actual Phaser motion, selective masked blackout, fog, rain, lights, radio interference, and a four-frame procedural silhouette; the plates themselves are stills.
- Independent intro-seen preference, first-visit routing, checkpoint bypass, replay button/P, skip from every shot and while loading via pointer/keyboard. AudioMixer supplies scene-owned synthesized sound only after gesture, respects existing master volume/mute, disposes on shutdown. Optional assets have fallback art. No campaign, new location or gameplay mechanics were introduced.
- Added [CINEMATIC_OPENING.md](CINEMATIC_OPENING.md), refreshed README and production screenshots.

### Verified results

| Check | Actual result |
| --- | --- |
| TypeScript / ESLint | Passed |
| Full Playwright | 128/128 passed (2.9 min), all 114 existing + 14 intro tests |
| Intro coverage | Full ordered timeline and narrative, skip all six shots and loading, replay, first-visit persistence, existing save bypass and Continue, audio opt-in/mute/volume/cleanup, geometry across six sizes × DPR 1/2 × six shots, actual backdrop/fog/blackout/rain/silhouette motion |
| Vite production build | Vite 7.3.8, 97 modules, 5.77 s; existing Phaser vendor-size warning |
| Build output | CSS 10.40 kB (2.91 gzip), initial JS 225.64 kB (70.84 gzip), lazy game JS 114.36 kB (40.06 gzip), Phaser 1,208.21 kB (332.18 gzip) |
| Production browser | Actual Chromium 158, 1440×900, DPR 1; all six shots played in real time, all four images HTTP 200, one canvas, seen flag 1, zero console/page errors or failed resource requests |
| Visual evidence | Nine production screenshots inspected; actual 39.125 s H.264 browser screencast (1280×800, video only), no edited replacement of the game frames |

The production run under concurrent test load reached its first visible intro text in 894 ms and the menu about 38.5 seconds after navigation; not a general performance benchmark. Existing settings and Continue are preserved. Desktop Chromium verification does not certify all browsers, mobile or hardware. Artwork is a set of generated stills, not fully layered character animation; other effects and silhouette frames are procedural. Audio graph behavior was verified, but physical speaker listening and an audio track in the screen recording are unavailable. No further milestone started.


## Campaign Phase 0 — Baseline audit and proposed campaign

- Audited synchronized main at `7ef24529288f7df70dc125969ada60b3a8897de6`, existing world, systems, saves, tests, and live production deployment.
- Added [CAMPAIGN_PLAN.md](CAMPAIGN_PLAN.md) with proposed five-chapter story, area layouts, progression, compatible save migration, balance, technical boundaries, effort estimates and acceptance gates. No runtime, assets, dependencies or save schema changed; implementation awaits approval.
- Current TypeScript, ESLint, production build and Git diff checks passed. Live and fresh compiled local Chromium smoke checks rendered the application and exercised menu/world movement and return; local opening assets all returned HTTP 200 and one canvas remained.
- Full current browser suite: 127/128 passed (4.0 min). The attack/death/restart regression at `tests/browser/attack-browser.spec.ts:60` timed out at line 94 waiting for the attack snapshot to clear after Escape. Unchanged targeted repeats: 1/3 passed, 2/3 failed (36.7 s). The failure predates this documentation-only change; cause remains unconfirmed. Restore a consistently green baseline first in Phase 1, after plan approval, before expanding area transitions.
- Existing Phaser bundle-size warning remains. No campaign chapter, mission, migration, new creative asset or ending is implemented or claimed verified.

## Campaign Phase 1 — stable lifecycle, typed missions and V2 compatibility

- Started from synchronized main `1e1df2a94dfd59467a0636bb18583f1e80be218a`. Investigated the existing intermittent Escape after death/restart failure before modifying campaign runtime. Under concurrent browser load the original accelerated test repeatedly starved native RAF; instrumentation showed scene-stop/start requests pending with a static frame counter and no page exception. Replaced the per-step loop sleep/wake pattern for this long test with actual fixed Phaser steps and genuine RAF pacing. Original assertions retained and strengthened. Separate unobstructed movement cases now start independently at the clear spawn, retaining exact displacement assertions; intermediate drift cause not proven. No production mechanics or Phaser patch changed for the lifecycle fix.
- Mandatory gate before campaign changes: **128/128 passed twice (3.5m and 3.7m)**; six concurrent targeted repeats passed. Built game native death/restart/menu smoke passed.
- Added typed five-area catalog, 33 objective facts with prerequisite checks, four adjacent gates and two mutually exclusive ending definitions; pure scene-owned MissionSystem with validated, detached snapshots, objective and journal derivation. Both endings tested in model only. Current runtime only records actual garage exit, food/water collection and original radio discovery. Existing 1280×720 street referenced by a physical area catalog, no new playable locations or gate hardware.
- Added J field journal and Tab surveyed map, read-only while active simulation and Arcade physics are paused. Escape restores input. Original cinematic, gameplay, audio and art remain. No new dependencies or generated assets.
- Added V2 checkpoint envelope with one current garage anchor, per-area collected IDs and Wanderer state, global resources and campaign snapshot. Existing valid V1 is strictly validated and migrated in memory; explicit save verifies the staged V2 and the exact old V1 backup before commit. Existing storage keys unchanged; backup removed only on explicit deletion. Unbuilt locations/endings are rejected by V2 physical validation.
- Verification: TypeScript and ESLint passed; **138/138 Playwright tests passed (3.8m)**, no skips. Vite build 102 modules in 7.38s. CSS 10.40 kB (2.91 gzip), app entry 225.64 kB (70.83 gzip), lazy game 129.04 kB (44.61 gzip), Phaser 1,208.21 kB (332.18 gzip); existing vendor warning. Compiled build browser fresh-run and V1/V2 migration smoke passed, zero console/page errors or failed requests, one canvas. See [Phase 1 engineering report](CAMPAIGN_PHASE_1.md) for evidence and exact boundaries.
- Pending: physical inter-area gate transactions, authored Chapter 1 garage start/log/second signal, chapter quest HUD and later unique content, multi-area restoration/ending persistence, additional map nodes and journal records, final balancing/art and complete normal-input playthroughs. Phase 2 not started.
