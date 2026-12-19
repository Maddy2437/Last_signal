import type { GameViewportConfig } from '@/types/game';

/**
 * Initial pixel-art viewport defaults only. Day 2 will compose these
 * into a full Phaser GameConfig and own the engine lifecycle.
 */
export const gameViewportConfig = {
  width: 640,
  height: 360,
  pixelArt: true,
  backgroundColor: '#101513',
} as const satisfies GameViewportConfig;
