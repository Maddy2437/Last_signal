# Cinematic Opening — design and implementation

## Story and timing

One presentation-only Phaser scene plays a 35.5-second storyboard, followed by a 380 ms exit fade. Time is elapsed scene simulation time, not a chain of arbitrary asynchronous callbacks. A slow or suspended browser may take longer in real time.

| Shot | Duration | Art / motion |
| --- | --- | --- |
| 2047 — The World Before | 5 s | Connected skyline; camera drift, traffic lights and moving atmospheric layers |
| THE SILENCE | 5 s | Same city; selective warm-light mask extinguishes, brief interference and darkness |
| The Aftermath | 6 s | Abandoned street; rain, haze, lamp glow and distant frame-animated silhouette |
| The Survivor | 6 s | Garage shelter; subtle pan, foreground and window rain, amber flicker |
| The Last Signal | 7 s | Receiver close-up; lit native dial, interference and existing transmission fragments |
| Title and Objective | 6.5 s | Darkened skyline, title, objective and final signal message |

The narrative event remains unexplained. The Northern Evacuation Zone is a narrative objective, not a newly playable location. The receiver text is derived from the existing first radio transmission's chunks 4–5 (array indexes); its frequency comes from the same config. Neither the gameplay radio nor the save schema changes.

## Art provenance and implementation

Four original illustrations were generated together as a consistent pixel-art contact sheet using the available native image-generation tool. The source atlas was cropped into four plates, point-resampled to 640×360 and compressed to WebP; the source atlas is not shipped. No third-party screenshots, photographs, stock images, existing game artwork or downloaded samples were used. No paid plug-in or new runtime dependency was required.

| File | Dimensions | Bytes |
| --- | --- | ---: |
| public/cinematic/city.webp | 640×360 | 58,760 |
| public/cinematic/street.webp | 640×360 | 59,216 |
| public/cinematic/garage.webp | 640×360 | 50,892 |
| public/cinematic/receiver.webp | 640×360 | 39,928 |

Total 208,796 bytes. The images are static plates, **not generated animation frames**. IntroEffects adds real elapsed-time backdrop motion and overlays (fog, parallax-like depth, traffic, rain, masked blackout, local light and radio interference), and a genuine four-frame procedural 12×22 pixel silhouette. The plates are not independently generated foreground/midground/background cutouts; atmospheric depth is synthesized by separate Phaser objects. The survivor is part of the fixed garage illustration. No video is bundled in the game.

## Lifecycle and accessibility

- Boot → Preload → Intro for a first visit without a valid save; otherwise Menu. The Intro-only textures load on demand and stay cached within a Phaser game for replay; missing textures have a dark fallback.
- Skip by pointer, Space, Enter or Escape (even while optional art is loading). No gameplay scene is started by skipping. The timeline and key handlers are scene-owned; cleanup runs on shutdown or destroy.
- Completion or explicit skip writes only `last-signal.intro-seen.v1`. Reload before completion does not mark seen. The menu's Replay Intro button and P replay independently of the preference or existing save.
- Main Menu, Continue, New Game, settings, credits, and gameplay remain otherwise intact.
- UI uses the existing native-resolution DOM glyph layer, including scene-owned opacity and pixel-art 640×360 FIT canvas. The caption and footer remain separate from blackout effects. No flashing strobe is required; audio is optional.

## Audio

CinematicAudio uses one scene-local instance of the existing AudioMixer and the existing independent audio preferences. No automatic AudioContext creation without a real key/pointer gesture. Press A or Enable Audio; M toggles persisted mute. One filtered synthesized noise loop and one low tonal oscillator bed change gain/frequency per shot; existing short synthesized cue primitives cover transitions, static and the receiver. No music recording, generated speech or external audio assets. Skip/completion silence and dispose the sources and context, and unmount closes them even during playback. The visuals play without audio if the browser does not provide Web Audio.

## Verification approach and limitations

The existing 114 browser tests represent returning players, with an initial seen preference only in their Playwright project. The separate fresh-profile Intro project exercises the new routing, narrative and real scene timeline, skip at each shot, skip while art is loading, pointer replay, persistence, Continue, actual AudioContext disposal and mute/volume, visual motion, and native typography/geometry across 6 desktop viewport sizes at DPR 1 and 2. Test diagnostics are fixture-only; no runtime test hook is exposed globally.

The opening is a hybrid scene rather than a prerendered movie, with readable live text and replaceable artwork. It is designed for desktop and has not been certified on all browsers, physical displays or mobile devices. Audio graph behavior is testable with Chromium; no physical speaker listening test was performed. See the development log for actual results.
