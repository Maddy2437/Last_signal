import * as Phaser from 'phaser';
import type { GameViewportConfig } from '@/types/game';
import { BootScene } from '@/game/scenes/BootScene';
import { PreloadScene } from '@/game/scenes/PreloadScene';
import { IntroScene } from '@/game/scenes/IntroScene';
import { MenuScene } from '@/game/scenes/MenuScene';
import { WorldScene } from '@/game/scenes/WorldScene';

export const gameViewportConfig = {
  width: 640,
  height: 360,
  pixelArt: true,
  backgroundColor: '#101513',
} as const satisfies GameViewportConfig;

/** A fresh Phaser configuration per mounted host, never a shared instance. */
export function createGameConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    ...gameViewportConfig,
    type: Phaser.AUTO,
    parent,
    antialias: false,
    antialiasGL: false,
    roundPixels: true,
    autoFocus: false,
    banner: false,
    // Scenes use an optional gesture-created Web Audio mixer; no Phaser audio assets.
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: gameViewportConfig.width,
      height: gameViewportConfig.height,
      // FIT keeps the largest undistorted 16:9 view; fractional sizes are
      // intentional. Screen-space UI text is rendered separately at native DPR.
      autoRound: false,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        fixedStep: true,
        fps: 60,
        debug: false,
      },
    },
    scene: [BootScene, PreloadScene, IntroScene, MenuScene, WorldScene],
  };
}
