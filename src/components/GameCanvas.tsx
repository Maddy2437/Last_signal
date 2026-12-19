import { useEffect, useRef, useState } from 'react';
import type { Game } from 'phaser';

export function GameCanvas() {
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const previousDestruction = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let game: Game | undefined;
    let frame = 0;
    let cancelled = false;

    // StrictMode rehearses setup/cleanup synchronously. Deferring construction
    // avoids starting the discarded instance. Repeated effects on the same
    // host also wait for Phaser's asynchronous destruction.
    void previousDestruction.current.then(async () => {
      const { createGame } = await import('@/game/createGame');
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        if (!cancelled) {
          game = createGame(container);
        }
      });
    }).catch(() => { if (!cancelled) setError(true); });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (!game) return;

      const instance = game;
      game = undefined;
      previousDestruction.current = new Promise<void>((resolve) => {
        instance.events.once('destroy', resolve);
        // removeCanvas=true, noReturn=false: allow later Phaser instances.
        instance.destroy(true, false);
      });
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="game-canvas h-full w-full overflow-hidden"
      role="region"
      aria-label="LAST SIGNAL game"
      aria-describedby="game-controls"
      tabIndex={0}
    >{error && <p role="alert" className="p-4 text-center">Game engine could not load. Refresh to retry.</p>}</div>
  );
}
