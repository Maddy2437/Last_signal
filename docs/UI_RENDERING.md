# UI rendering audit — UI Polish 01

## Before implementation (Day 14, a8453af)

- The React host uses the full viewport; Phaser FIT centers a 640 × 360 canvas. The canvas attributes are also 640 × 360, independent of DPR.
- All game interface lettering was Phaser Canvas Text: predominantly 9–11 logical-pixel generic monospace. These text textures were drawn into the low-resolution framebuffer and enlarged with the same nearest-neighbor CSS and renderer policy as world sprites. Increasing a text texture's resolution alone cannot recover detail once it reaches that framebuffer.
- FIT yields exact integer enlargement at 1280 × 720 and 1920 × 1080, but fractional factors at 1600 × 900, 1366 × 768, 1024 × 768 and 1440 × 900. Fractional enlargement makes pixel widths uneven; high DPR does not create new glyph samples in the original buffer.
- The driver settings (pixelArt, disabled antialiasing, roundPixels), CSS image-rendering, and lack of a separate typography plane are deliberate for sprites but inappropriate for small prose. No bitmap font, downloaded font, font-loading race, CSS transform blur, or React/Phaser scale conflict was found in the existing code. Half-pixel origins cannot solve framebuffer undersampling.
- HUDs repeat small monospace labels, closely spaced rows and boxed panels. Long radio text uses the same low-resolution treatment as status labels.

## Rendering decision

The canvas continues to use FIT, centered 16:9, 640 × 360 backing dimensions, nearest-neighbor pixel art, and the original Phaser camera/physics coordinates. Integer fit is used naturally where the viewport permits it; rounding every fractional factor down would waste 36% of the area at 1600 × 900 and over 60% at 1024 × 768, making the world and UI unnecessarily small. Instead, only interface type is rasterized separately at the browser's native device resolution.

`UiText.ts` creates the existing scene-owned Phaser Text objects as readout proxies (alpha zero, real text/visibility/name retained), then renders their strings in a single pointer-transparent HTML layer above the canvas. The layer follows the actual canvas bounding box using scale events and a ResizeObserver. Logical positions, origin, font sizes, padding, wrapping and line spacing map to CSS pixels; anchor coordinates snap to the device-pixel grid. No CSS scale transform is applied to glyphs. Only changed visible text/style signatures write presentation properties. Scene shutdown/destroy removes the layer, disconnects the observer and unregisters the game post-render callback; destroyed text removes its node. Full-screen settings, credits and run-ended modals suppress underlying text by scene depth. Phaser continues to own shapes, UI hit targets, keyboard handling and gameplay state. The existing ARIA game instructions remain; this is not a full semantic DOM UI or a mobile redesign.

Two local system font stacks, no font downloads or new dependencies: bold spaced monospace display for the title, scene heading, clock, receiver dial and end-run title; system sans for prose, menus, controls, numeric readouts and feedback (tabular numbers). Font fallbacks are platform-local and intentional; exact metrics are not byte-identical across OSes. Logical type sizes now generally 10–14 px for interface text, 13 px for radio message prose, 16 px for clock, 25 px for frequency, 27 px for game-over title and 46 px for the wordmark. Actual browser type sizes are scaled directly to FIT (e.g. 13 × 2.25 = 29.25 CSS px at 1440 × 900). World signs, radio art labels and the safehouse sign remain diegetic, camera-transformed pixel-art text; they are not screen-space instructions.

## Layout and verification

- One translucent, internally divided clock/flashlight/shelter column; wider survival row spacing and stronger color/contrast without moving the camera.
- One full-width inventory strip with explicit numbered keys next to each existing item icon and count; radio mode replaces the use instruction. Key bindings use a consistent pale-green accent and underline; bracketed interaction prompts accent only the actual bracketed key.
- Larger radio frequency and narrative type, increased contrast, a separate readable text/progress region and clearer tuning instructions. No narrative or frequency logic change.
- Existing menu button centers, menu focus/navigation, save/continue and game-over functionality retained. The world return button is more compact, and old center-click coordinates remain valid.
- Baseline and updated production browser captures at 1440 × 900 cover menu, day, night, low health, populated pack, safehouse, radio transmission, run-ended overlay and settings. Test-only valid version-1 local checkpoints seed reproducible visual states; they do not affect production code.
- `tests/browser/ui-typography.spec.ts` exercises the real canvas/text geometry at all six required viewport sizes at DPR 1/2, active HUD type, no out-of-bounds text in normal gameplay, input passing through the text plane, modal occlusion, live settings/frequency state and actual unmount/remount cleanup.

| Viewport | Measured centered canvas (CSS px) | Approximate scale |
| --- | --- | --- |
| 1920 × 1080 | 1920 × 1080 | 3 |
| 1600 × 900 | 1600 × 900 | 2.5 |
| 1366 × 768 | 1365.33 × 768 | 2.1333 |
| 1280 × 720 | 1280 × 720 | 2 |
| 1024 × 768 | 1024 × 576 | 1.6 |
| 1440 × 900 | 1440 × 810 | 2.25 |

The world image intentionally retains discrete pixel edges even at fractional FIT; tiny diegetic signs retain that retro treatment. Native browser font rasterization resolves HUD glyphs independently at DPR 1/2. No shader, filter, artificial font shadow or game resolution change was used.

Final verification: Node 24.24.0, npm 11.21.3, Chromium 158. Typecheck and ESLint passed. Full Playwright suite: 114/114 passed (2.5 min); all 111 existing checks retained. The Vite production build passed in 5.84 s, with the existing large Phaser chunk advisory. Production captures reported zero browser errors or failed requests; the tested 12 viewport/DPR combinations each retained one 640 × 360 canvas and matching overlay bounds. Updated README images use actual final production output.
