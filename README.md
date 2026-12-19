# LAST SIGNAL

**THE WORLD WENT SILENT. SOMETHING IS STILL TRANSMITTING.**

LAST SIGNAL is a planned desktop-first, single-player, top-down 2D survival horror and exploration game. Set in 2047 after the mysterious global communications collapse known as THE SILENCE, the game will follow a survivor investigating an unexpected radio transmission.

## Status

Day 1 — project foundation. The repository contains a working React landing screen, strict TypeScript configuration, a Vite/Tailwind build pipeline, a Phaser 3 dependency and typed viewport defaults. The game engine is not yet instantiated. Gameplay, scenes, assets, saving and the final menu are not implemented.

## Technology

- React and TypeScript for the browser interface.
- Phaser 3 for the future game runtime.
- Vite and Tailwind CSS for development, production builds and UI styling.
- ESLint for static code checks.
- LocalStorage is planned for save data; Vercel is the intended deployment target.

## Getting started

Use Node.js 22.13+ within the Node 22 LTS release line, or Node.js 24+ (prefer a supported LTS release), with npm. The exact installed dependency graph is recorded in `package-lock.json`.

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

For Vercel, use the Vite preset with `npm run build` and the `dist` output directory. No API keys or backend services are required for Day 1.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development log](docs/DEVELOPMENT_LOG.md)
