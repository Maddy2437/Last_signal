# Campaign Phase 1 — infrastructure and lifecycle verification

Scope: restore the green baseline first; establish a typed, scene-independent campaign model and V2 migration; integrate only real existing street observations and read-only journal/map. No new chapter environments, story interactions, physical gates, objectives that fake completion, enemy changes, rest rebalance, or ending scenes. Project ECHO, THE SILENCE, Dr. Mara Voss and Northern Evacuation Zone remain the approved through-line; later authored evidence must precede revelations. No generated art or audio is needed for this infrastructure phase.

## Lifecycle investigation before campaign changes

The original attack/death/restart test was intermittent. Unmodified targeted runs could pass under a single worker (5/5, then 10/10); two-worker stress reproduced 0/6 passing the Escape scene-return assertion. Instrumentation observed Escape queue WorldScene stop and MenuScene start, attack disabled, page visible/focused and no application exceptions; frame counter stopped. Independent animation-frame vs timer probes also stalled (0/4), so this was not a missing Escape listener or an incorrectly destroyed Phaser game. The accelerated test invoked sleep/wake on the native Phaser TimeStep once per simulated frame. Wake synchronously steps and renders; hundreds of immediate WebGL renders under software Chromium could starve the compositor/RAF. A first timer-yield batching experiment still failed 2/4. The corrected driver pauses the live loop once, executes genuine fixed Phaser steps, yields to a real browser animation frame every eight steps, then wakes once in finally. Concurrent targeted stress passed 6/6; the death, freeze, restart and original Escape assertions remain, plus one canvas, one running loop, no former WorldScene UI layer and a second real-key Enter/Escape round trip. No production engine, attack mechanics, timeout or Phaser teardown patch was changed for this test-harness regression.

Two intermediate full runs each had 127/128 passing: a trial conversion of short shelter-frame tests altered their timing, so that conversion was reverted; a separate eight-direction displacement assertion intermittently failed (four targeted repetitions passed). That displacement's precise cause was not proven. The domain of that test is unobstructed speed, so it now resets each direction to the same clear spawn, not a potentially obstructed endpoint from native polling. Exact 0.2-pixel assertions and dedicated real collision tests remain intact, with better position diagnostics.

**Mandatory gate before campaign edits: two consecutive full original runs, 128/128 + 128/128 (3.5 and 3.7 minutes).** Separate built-game Chromium smoke exercised intro skip, New Game, native movement into danger, actual death, Enter restart with full health, and Escape return; one canvas, no old world text layer, no errors. This separates accelerated-fixture reliability from normal game input.

## Campaign model and current physical boundary

- Five ordered areas: street / dead-city / journey / evacuation-zone / ridge-station. Only the existing street resolves to a physical area definition.
- 33 typed milestone facts, each with a unique domain event, objective text and prerequisite list. Four bidirectional adjacent gate IDs; forward travel requires all source chapter facts; revisits preserve progress. Early legitimate facts are retained, duplicates do not grant additional progress.
- Pure campaign state is validated for known IDs, uniqueness, contiguous visited areas, prior-chapter completion, evidence prerequisites and mutually-exclusive ending choice. Model-only tests exercise both endings. Future planned evidence contains titles, not fabricated transcripts; original emergency broadcast text is read from its existing catalog.
- Existing scene emits only actual food/water collection, garage exit and emergency radio discovery. The field journal and surveyed map are usable via J/Tab; they pause active simulation, never teleport, and do not show locked future routes or invented evidence. No active quest HUD presents an unbuilt objective. Native scene transitions remain unchanged.
- Phase 2 must implement the actual initial garage start, physical station log, second broadcast, real gate and destination transfer. Chapter content is not simulated by a click-to-complete action. Deferred: complete area runtime transfer, quest HUD and objective landmarks, additional map nodes/evidence transcripts, area-local checkpoint validation for those locations, autosaves, finite rest and endings persistence.

## Version 2 compatibility

V1 remains an independently validated format. V2 uses a garage checkpoint ID and an area-indexed street state holding collected pickup IDs and the Wanderer patrol snapshot. The remaining resources, time, player and radio retain their previous shape, shared once. V2 validation reconstructs a whitelisted V1 payload and uses the original stricter geometry, resource-count, clock and numeric checks, plus campaign validation. Future areas and endings cannot be loaded from fabricated checkpoint data.

Continue reads and validates V1, then migrates in memory only; no storage mutation occurs on read. It infers only provable collected food/water and discovered 96.7 MHz broadcast facts; it does not invent a garage exit, station log or route. G captures a validated V2 checkpoint in the shelter, stages and verifies it, then if replacing valid V1 preserves its exact raw bytes at `last-signal.save.v1.backup` and verifies that backup. The final primary write is atomic under Web Storage semantics; quota/readback failures retain the original. The backup is not an extra Continue slot and is removed on deliberate confirmed Delete Save. The original key and audio/intro settings keys remain unchanged; unavailable storage and unsupported versions remain recoverable.

## Tests

- `attack-browser.spec.ts`: original regression retained and strengthened.
- `game.spec.ts`: clear independent speed test start points; exact movement assertions and separate physics tests retained.
- `campaign.spec.ts`: connected graph, real area resolution/spawn/entrance clearance, early evidence, prerequisites, duplicate events, blocked/skipped routes, backtracking, both model-only endings and invalid snapshots.
- `campaign-save.spec.ts`: all-field V1 projection, exact byte preservation, staging/backup/commit/readback faults, forged facts, unbuilt locations, invalid geometry, resource conservation.
- `save-browser.spec.ts`: real V2 capture, refresh/Continue, game-over recovery, fresh state, three V1 resumes with unchanged raw bytes, explicit migration, V2 restoration, read-only journal/map pause and input behavior. Existing version-2 unsupported test fixture now uses version 3 and verifies malformed V2 separately.

No campaign phase after this one is started. Verification totals and deployment status are recorded in the development log and release report.

## Actual production results

- Original complete suite: 128/128 twice in succession before campaign code.
- Expanded suite: **138/138 passed (3.8 minutes)**; 128 original tests plus 10 new ones, no skips. TypeScript and ESLint passed. Vite 7.3.8 built 102 modules in 7.38 seconds; existing Phaser >500 KB warning remains. No new dependencies.
- Chromium 158, 1440 × 900, compiled Vite preview: fresh intro → menu → existing street → journal → map → Escape → native movement → menu, with one canvas and no stale world UI layer. Separate QA profile deliberately seeded a valid historical V1 checkpoint; Continue left primary bytes unchanged, J displayed original radio transcript, G performed V2 migration with exact V1 backup, refresh/Continue restored campaign and the same read-only record, final Escape returned to a single-canvas menu. No browser console/page errors or failed requests. Actual game controls and local storage were used; the seed is a migration test, not a full playthrough.
- Screenshots from that compiled build: [field journal](screenshots/phase1-journal.png) and [street map](screenshots/phase1-map.png). Both inspected at 1440 × 900. Existing typography tests cover six desktop viewport sizes and DPR 1/2 for the original HUD; the two new record panes were visually checked at the representative 1440 × 900 size, not every size/device.
