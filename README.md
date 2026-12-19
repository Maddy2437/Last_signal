# LAST SIGNAL

**THE WORLD WENT SILENT. SOMETHING IS STILL TRANSMITTING.**

LAST SIGNAL is a planned desktop-first, single-player, top-down 2D survival horror and exploration game. Set in 2047 after the mysterious global communications collapse known as THE SILENCE, the game will follow a survivor investigating an unexpected radio transmission.

## Status

Day 12 — Radio transmission and first narrative clue. React hosts a running Phaser 3 game with native Boot, Preload, Menu and World scenes. Start (or Enter) opens a 1280×720 abandoned urban street blockout with a main road, two sidewalks, alleys, eight building footprints, three vehicles, rubble and streetlights. Buildings, vehicles, large rubble and lamp bases block the procedural placeholder player. Eight-direction movement, sprinting, world boundaries and smooth bounded camera follow remain intact. The 640×360 canvas preserves aspect ratio. Approach one of 11 food, water or medical pickups and press E to collect Canned Food, Water Bottle or Medical Supplies. The nearest reachable pickup within 44 world pixels is highlighted; a three-slot pack supports stacking and shows quantities. Collecting an item removes it from the street; a rejected pickup remains available. The survival HUD tracks Health, Hunger and Thirst as fictional game points from 0–100. Hunger and Thirst decrease during active simulation; depleted resources reduce Health. Use collected supplies with 1, 2 or 3 to restore their respective stat. An unavailable item or full stat does not consume a resource. At zero Health, the run ends and movement, pickup and consumption stop. Restarting or returning to the menu and starting again restores the original spawn, stats, empty pack and pickups. One Wanderer patrols the east side of the street, detects visible players, investigates recent footsteps (sprinting is audible farther away), and pursues or searches its last confirmed sighting. Solid street objects occlude vision and block its body. When chasing a visible player within 32 world pixels, it stops for a 350 ms attack, with a single 15 HP hit after a 175 ms windup and a 1.5 s start-to-start cooldown. Moving out of reach or behind cover before the hit cancels it. A brief muted tint and HIT indicator show damage; zero Health uses the same run-ended screen, freezes both actors and restart creates a fresh Wanderer. The actors do not physically block each other. The camera-fixed clock starts at 08:00 AM and advances through day, evening, night and dawn over 12 minutes of active simulation. Evening and dawn smoothly change a reusable radial darkness texture; the Wanderer’s visual range increases from 185 to 220 pixels at night without changing speed, hearing, field of view or obstacle occlusion. The clock freezes when the run ends and resets on restart. Press F to toggle the flashlight (initially off, 100% charge). The 190-pixel, 65° directional beam follows the player’s last facing, visibly brightens darkness, and drains 0.35 percentage points per active second while on. Three additional battery pickups recharge up to 35 points directly without using pack slots; a full-charge battery remains in place. The HUD warns below 20%, and the flashlight switches off at zero. Game-over stops drain; restarting restores full charge and all pickups. Flashlight use does not modify enemy detection. Look for the marked SAFEHOUSE on the east-side Auto Service garage. Approach its entrance and press E to enter the protected, fixed-position shelter pocket; press E again to leave. The Wanderer cannot pursue or damage a sheltered player, but survival depletion, clock and flashlight drain continue normally. Press R while sheltered and below full Health to rest for five active seconds and restore up to 15 HP; leaving or run-end cancels unfinished rest. The original garage collider remains solid to the Wanderer and the outside world. Inside the safehouse, press Q to open the old emergency receiver. F powers the radio on or off while open; Left/Right tune 0.1 MHz per tap (hold to scan), and Enter locks a sufficiently clear signal. The first broadcast plays as eight timed text fragments, with optional synthesized static and clicks. Escape closes and powers off the receiver without exiting the shelter. The discovered signal and tuned frequency persist during the current run, but restart/menu reset them. Survival, time and active flashlight battery continue; the radio does not alter enemy perception. The shorter provisional cycle was chosen to fit the current limited supplies without changing survival rates. Values and artwork are provisional. No fully walkable building interiors, player attacks, weapons or save system are implemented.

| Input | Action |
| --- | --- |
| Start / Enter | Enter the abandoned street |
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

## Technology

- React and TypeScript for the browser interface.
- Phaser 3 for the game runtime and scene management.
- Vite and Tailwind CSS for development, production builds and UI styling.
- ESLint for static code checks.
- LocalStorage is planned for save data; Vercel is the intended deployment target.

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
| `npm run test:browser` | Run the automated Chromium movement, collision, camera, interaction, inventory, survival, enemy perception/AI, attacks, day/night, flashlight, battery, shelter, rest, radio, narrative, scene, scaling and lifecycle tests |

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
