/**
 * Development-only browser fixture. Observe real engine lifecycle calls
 * without adding debug hooks or global state to the application.
 */
import * as Phaser from 'phaser';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameCanvas } from '@/components/GameCanvas';
import '@/styles/index.css';

const games: Phaser.Game[] = [];
const sceneEntries: string[] = [];
let created = 0;
let destroyed = 0;
let peakActive = 0;

const gamePrototype = Phaser.Game.prototype as unknown as {
  boot(this: Phaser.Game): void;
};
const originalBoot = gamePrototype.boot;
gamePrototype.boot = function (this: Phaser.Game): void {
  games.push(this);
  created += 1;
  peakActive = Math.max(peakActive, created - destroyed);
  this.events.once(Phaser.Core.Events.DESTROY, () => {
    destroyed += 1;
  });
  originalBoot.call(this);
};

const systemsPrototype = Phaser.Scenes.Systems.prototype;
const originalStart = systemsPrototype.start;
systemsPrototype.start = function (this: Phaser.Scenes.Systems, data: object): void {
  this.events.once(Phaser.Scenes.Events.CREATE, () => {
    sceneEntries.push(this.settings.key);
  });
  originalStart.call(this, data);
};

// Count matching adds/removes on the browser targets Phaser uses.
type Listener = EventListenerOrEventListenerObject;
type Entry = { target: EventTarget; type: string; callback: Listener; capture: boolean };
const listeners: Entry[] = [];
const originalAdd = EventTarget.prototype.addEventListener;
const originalRemove = EventTarget.prototype.removeEventListener;
const captureOf = (options?: boolean | EventListenerOptions): boolean =>
  typeof options === 'boolean' ? options : options?.capture ?? false;

EventTarget.prototype.addEventListener = function (
  type: string, callback: Listener | null, options?: boolean | AddEventListenerOptions,
): void {
  originalAdd.call(this, type, callback, options);
  if (!callback || !(this === window || this === document || this instanceof HTMLCanvasElement)) return;
  const capture = captureOf(options);
  if (!listeners.some((entry) => entry.target === this && entry.type === type &&
    entry.callback === callback && entry.capture === capture)) {
    listeners.push({ target: this, type, callback, capture });
  }
};
EventTarget.prototype.removeEventListener = function (
  type: string, callback: Listener | null, options?: boolean | EventListenerOptions,
): void {
  originalRemove.call(this, type, callback, options);
  const index = listeners.findIndex((entry) => entry.target === this && entry.type === type &&
    entry.callback === callback && entry.capture === captureOf(options));
  if (index >= 0) listeners.splice(index, 1);
};

export type LifecycleSnapshot = {
  created: number;
  destroyed: number;
  peakActive: number;
  sceneEntries: string[];
  runningLoops: number;
  listeners: Record<string, number>;
  activeScenes: string[];
};

declare global {
  interface Window {
    lifecycleSnapshot(): LifecycleSnapshot;
  }
}

window.lifecycleSnapshot = () => {
  const counts: Record<string, number> = {};
  for (const entry of listeners) {
    const target = entry.target === window ? 'window' : entry.target === document ? 'document' : 'canvas';
    const key = target + ':' + entry.type;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return {
    created,
    destroyed,
    peakActive,
    sceneEntries: [...sceneEntries],
    runningLoops: games.filter((game) => game.loop.running).length,
    listeners: counts,
    activeScenes: games
      .filter((game) => game.loop.running)
      .flatMap((game) => game.scene.getScenes(true).map((scene) => scene.sys.settings.key)),
  };
};

function Fixture() {
  const [mounted, setMounted] = useState(false);
  const [generation, setGeneration] = useState(0);
  return (
    <main className="flex h-dvh w-full flex-col">
      <div className="flex gap-4 p-2">
        <button onClick={() => setMounted(true)}>Mount game</button>
        <button onClick={() => setMounted(false)}>Unmount game</button>
        <button onClick={() => setGeneration(value => value + 1)}>Remount immediately</button>
      </div>
      <div className="min-h-0 flex-1">{mounted && <GameCanvas key={generation} />}</div>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root.');
createRoot(root).render(<StrictMode><Fixture /></StrictMode>);
