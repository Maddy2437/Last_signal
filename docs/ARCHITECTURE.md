# Architecture

## Responsibility boundary

React owns the application shell, menus and future HUD, inventory, radio and settings overlays. Phaser will own actual gameplay: rendering, the world, physics, input, scenes, entities and simulation state. Do not implement game simulation or collision logic in React.

Day 1 includes only React and typed viewport defaults. Phaser is installed and its types are checked, but the engine is intentionally not mounted. A type-only import avoids including the unused engine runtime in the landing page bundle.

## Current layout

```text
src/
  app/                 React entry point and application shell
  components/          Reusable React UI
  constants/           Shared project identity
  game/
    config/            Typed viewport settings for Day 2
  styles/              Tailwind CSS entry and UI tokens
  types/               Shared type definitions
docs/                  Technical documentation
```

Use the `@/` alias for imports from `src/`; Vite and TypeScript resolve it consistently.

## Planned engine mounting (Day 2)

A dedicated React game host will supply a DOM element ref. An effect will create exactly one Phaser.Game for that host on mount and destroy it on cleanup (including listeners), so React StrictMode remounts and route changes do not leak canvases or game instances. The full Phaser game configuration and scenes will live under `src/game/`, not inside the UI component. The base viewport is provisionally 640×360 with crisp pixel rendering; scaling and camera behaviour will be decided during integration.

## Planned communication

Use an explicitly typed event/command boundary between React and Phaser. Phaser is the authority for gameplay state. Immutable, serializable snapshots can drive React HUD state; UI commands such as pause or item selection will be validated and applied by the engine. Never mirror the entire simulation in React or put Phaser runtime objects in persistence. Subscribe/unsubscribe at the lifecycle boundary. Introduce a shared state library only when actual needs justify it.

## Planned systems

Build scenes, entities and focused systems incrementally: world and interaction, inventory and survival, AI and combat, day/night, audio, radio, and save/load. Keep pure rules testable separately from Phaser when practical; prevent cycles between UI and engine. Future saves will store versioned serializable data using LocalStorage, not live engine objects. No future-system stubs are included in Day 1.

## Quality checks

TypeScript uses strict checking and bundler-compatible resolution. ESLint checks TypeScript and React hooks. The dependency lockfile should be committed and `npm ci` used for clean installs. The production build includes the TypeScript check; lint remains an independent gate.
