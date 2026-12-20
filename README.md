# LAST SIGNAL

**THE WORLD WENT SILENT. SOMETHING IS STILL TRANSMITTING.**

LAST SIGNAL is an original desktop-first, single-player top-down 2D survival-horror game. In 2047, after the global communications collapse known as THE SILENCE, a survivor explores an abandoned street and discovers an unexpected emergency transmission.

## Playable release — Campaign Phase 1 foundation

The current release delivers one playable survival/exploration vertical slice and the approved five-chapter campaign infrastructure. The other four locations, new chapter objectives and endings are not playable yet. UI Polish 01 separates native-resolution menu and HUD typography from the 640 × 360 pixel-art framebuffer. The optional cinematic introduces THE SILENCE in six animated shots before the first new visit to the menu. No backend, API key, purchased assets or account is required.

[Play LAST SIGNAL](https://lastsignal-sigma.vercel.app/) · [UI rendering audit](docs/UI_RENDERING.md) · [Cinematic opening](docs/CINEMATIC_OPENING.md) · [Campaign engineering](docs/CAMPAIGN_PHASE_1.md)

![Opening cinematic — the connected city of 2047](docs/screenshots/intro.webp)

![The final main menu](docs/screenshots/menu.png)

![Night exploration with the flashlight](docs/screenshots/night.png)

### Features

- Skip-anytime 35.5-second opening cinematic with four original AI-generated pixel-art plates, Phaser-driven motion, native-resolution narrative text and optional synthesized sound. Replay from the menu.

- A 1280 × 720 abandoned street with eight buildings, sidewalks, vehicles, rubble, streetlights, original procedural pixel art and static collisions; responsive 640 × 360 canvas.
- Eight-direction walking and sprinting, animated player and Wanderer sprites, bounded camera follow.
- Eleven consumable pickups, three battery pickups, stack-limited inventory and frame-independent survival stats.
- Wanderer patrol, sound investigation, vision/occlusion, chase, search and timed attacks.
- Twelve-minute day–night cycle, directional flashlight and battery management, subtle amber lamps.
- A protected garage safehouse, timed rest, emergency radio tuning and an original first narrative transmission.
- Optional original synthesized ambience, steps and feedback; independently persisted master volume and mute.
- Single-slot validated V2 local checkpoint, safe V1 migration, Continue, New Game, game-over restart and previous-checkpoint recovery.
- Scene-owned campaign facts, a read-only journal of real discoveries and a surveyed street map; five-chapter progression definitions are not additional playable content.

![Safehouse emergency receiver](docs/screenshots/radio.png)

## Controls

| Input | Action |
| --- | --- |
| Space / Enter / Escape (opening) | Skip the opening and go to the menu |
| A / M (opening) | Enable optional audio / toggle mute |
| Replay Intro / P (menu) | Replay the cinematic without altering the checkpoint |
| New Game / Enter (default selection) | Enter the abandoned street with fresh state |
| Arrows / Tab (menu), Enter | Select and activate an available menu option |
| O / Settings (menu) | Master volume and mute; Left/Right adjust, M toggles mute, Esc closes |
| I / Credits (menu) | View credits and original asset attribution |
| M (in game) | Toggle sound without changing the checkpoint |
| J / Tab (receiver closed) | Open field journal / surveyed map; pause active simulation |
| Escape (journal or map open) | Close the record and resume gameplay |
| Continue / C (menu) | Restore the valid local checkpoint |
| G (inside safehouse, receiver closed, not resting) | Save or explicitly replace the local checkpoint |
| Delete Save (menu) | Click twice to confirm deletion; Esc cancels |
| Load Save (run ended) | Restore the existing checkpoint instead of restarting |
| WASD / arrow keys | Move in eight directions (112 world px/s) |
| Shift + movement | Sprint (176 world px/s) |
| F (radio closed) | Toggle flashlight (starts off; cannot activate at zero charge) |
| E | Interact with the nearest reachable pickup or enter/leave the safehouse (one action per press) |
| R | Rest for five active seconds inside the safehouse (+15 HP, capped at maximum) |
| 1 | Use Canned Food (+30 Hunger, capped at maximum) |
| 2 | Use Water Bottle (+40 Thirst, capped at maximum) |
| 3 | Use Medical Supplies (+35 Health, capped at maximum) |
| Q (inside shelter) | Operate the emergency radio |
| F (radio open) | Toggle receiver power, not flashlight |
| Left / Right (radio powered) | Tune -/+ 0.1 MHz; hold to scan |
| Enter (radio powered) | Lock detected signal or explicitly replay completed broadcast |
| Escape (radio open) | Close receiver and restore normal controls |
| Restart / Enter (run ended) | Start a fresh run |
| MENU / ESC or Escape (radio closed) | Return to the menu |

## Saving and continuing

The opening plays on a first visit without a valid checkpoint. Completion or an explicit skip stores a separate intro-seen preference; a valid checkpoint goes straight to the menu. Replay Intro or P always replays the opening, without editing the checkpoint. Audio requires a real key press or click because of browser autoplay policies.

Enter the marked safehouse on the east side of the garage, close the radio with Escape if open, and press **G**. Wait for any active rest to finish. The confirmation means a complete validated checkpoint was written. **Continue** on the menu displays the saved timestamp and resumes that checkpoint after a refresh or browser restart. New Game and Restart are separate and never replace the checkpoint automatically. Game-over also offers Load Save when a valid checkpoint exists. Delete Save requires a second click; unsupported or corrupted data disables Continue and can be deleted explicitly.

One version-2 checkpoint is stored in this browser profile, on this exact web origin, under `last-signal.save`. Private browsing, clearing site data, changing the deployment origin or browser storage restrictions can remove or prevent access. No cloud synchronization or offline-time depletion. Existing valid V1 checkpoints can be continued without modifying the original bytes. On the next successful explicit G save, the exact V1 bytes are verified and preserved at `last-signal.save.v1.backup` before the V2 replacement. Confirmed Delete Save removes the slot, staging and backup. The enemy resumes a safe patrol from its saved position and patrol index; active attack, rest and radio playback are not resumed. See [Architecture](docs/ARCHITECTURE.md) for the schema and recovery rules.

## Known limitations

- One small playable street and one narrative transmission, not a full-length campaign. Phase 1 provides a typed mission model; Chapter 1 story interactions, north gate, physical transitions and Chapters 2–5 are still pending. The shelter is a fixed cutaway; no freely walkable rooms, combat, crafting or other locations.
- Original procedural 24-pixel gameplay animations, generated cinematic stills with procedural motion, and synthesized audio rather than commissioned sprite sheets or spoken dialogue; desktop keyboard-first, not a complete mobile or screen-reader interface.
- Save and audio settings are origin/profile-local. Save is manual and single-slot; no cloud or cross-tab coordination. Only actual Chapter 1 street checkpoint data is accepted; future area and completed-ending saves are not enabled. Repeatable rest remains a deliberate provisional tuning trade-off.
- Phaser is deferred into its own chunk; the engine remains larger than 500 kB minified. No long-session or broad hardware performance certification.
- Hosting is not included in the source release; deploy using the Vite preset below.

## Technology

- React and TypeScript for the browser interface.
- Phaser 3 for the game runtime and scene management.
- Vite and Tailwind CSS for development, production builds and UI styling.
- ESLint for static code checks.
- Browser LocalStorage stores the versioned single-slot checkpoint; Vercel is the intended deployment target.

## Getting started

Use Node.js 22.13+ within the Node 22 LTS release line, or Node.js 24+ (prefer a supported LTS release), with npm. The exact installed dependency graph is recorded in `package-lock.json`. The normal `npm ci` postinstall applies a small version-checked Phaser 3.90.0 DOM listener teardown fix (see [Architecture](docs/ARCHITECTURE.md)); do not skip install scripts.

```bash
git clone https://github.com/Maddy2437/Last_signal.git
cd Last_signal
npm ci
npm run dev
```

Open the local address printed by Vite (normally http://localhost:5173).

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies from a clean checkout |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Check strict TypeScript types without emitting files |
| `npm run lint` | Run ESLint; warnings and errors fail the command |
| `npm run build` | Type-check and create a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test:browser` | Run the automated Chromium movement, collision, camera, interaction, inventory, survival, enemy perception/AI, attacks, day/night, flashlight, battery, shelter, rest, radio, narrative, persistence, recovery, scene, scaling, lifecycle, actor-animation and audio-preference tests |

### Browser tests

Install the Playwright Chromium browser once, then execute the tests:

```bash
npx playwright install chromium
npm run test:browser
```

On supported Linux environments that require browser system dependencies, use `npx playwright install --with-deps chromium`. An externally installed Chromium executable can be selected with the `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` environment variable. The test runner starts and stops its own Vite server on port 5173; stop any existing server using that port first.

For Vercel, use the Vite preset with `npm run build` and the `dist` output directory. No API keys or backend services are required for the current integration.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development log](docs/DEVELOPMENT_LOG.md)
- [Proposed campaign plan (story spoilers)](docs/CAMPAIGN_PLAN.md) — design and baseline audit only; full campaign implementation awaits approval.
