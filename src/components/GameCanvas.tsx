import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import { createGameConfig } from '@/game/config/gameConfig';

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousDestruction = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let game: Phaser.Game | undefined;
    let frame = 0;
    let cancelled = false;

    // StrictMode rehearses setup/cleanup synchronously. Deferring construction
    // avoids starting the discarded instance. Repeated effects on the same
    // host also wait for Phaser's asynchronous destruction.
    void previousDestruction.current.then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        if (!cancelled) {
          game = new Phaser.Game(createGameConfig(container));
        }
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (!game) return;

      const instance = game;
      game = undefined;
      previousDestruction.current = new Promise<void>((resolve) => {
        instance.events.once(Phaser.Core.Events.DESTROY, resolve);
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
    />
  );
}
