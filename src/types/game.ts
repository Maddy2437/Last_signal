import type { Types } from 'phaser';

/**
 * Viewport settings shared by future game configuration
 * and the UI host. No scene, parent element, or runtime objects yet.
 */
export type GameViewportConfig = Readonly<
  Required<
    Pick<
      Types.Core.GameConfig,
      'width' | 'height' | 'backgroundColor' | 'pixelArt'
    >
  >
>;
