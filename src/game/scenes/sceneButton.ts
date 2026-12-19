import type { Scene, GameObjects } from 'phaser';

/** Small Phaser-native button shared by the menu and development world. */
export function createSceneButton(
  scene: Scene,
  x: number,
  y: number,
  label: string,
  onActivate: () => void,
  width = 176, height = 36,
): { background: GameObjects.Rectangle; text: GameObjects.Text } {
  const background = scene.add.rectangle(x, y, width, height, 0x1b3026)
    .setStrokeStyle(1, 0x70897f)
    .setInteractive({ useHandCursor: true });

  const text = scene.add.text(x, y, label, {
    fontFamily: 'monospace',
    fontSize: height < 30 ? '11px' : '13px',
    fontStyle: 'bold',
    color: '#d8f0d8',
  }).setOrigin(0.5);

  background.on('pointerover', () => {
    background.setFillStyle(0x385344);
    text.setColor('#ffffff');
  });
  background.on('pointerout', () => {
    background.setFillStyle(0x1b3026);
    text.setColor('#d8f0d8');
  });
  background.on('pointerup', onActivate);
  // Phaser owns the display objects and their input events, and destroys
  // them when this scene shuts down.
  return { background, text };
}
