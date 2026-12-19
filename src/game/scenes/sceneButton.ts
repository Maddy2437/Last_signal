import type { Scene, GameObjects } from 'phaser';

/** Small Phaser-native button shared by the menu and development world. */
export function createSceneButton(
  scene: Scene,
  x: number,
  y: number,
  label: string,
  onActivate: () => void,
): { background: GameObjects.Rectangle; text: GameObjects.Text } {
  const background = scene.add.rectangle(x, y, 176, 36, 0x1b3026)
    .setStrokeStyle(1, 0x9fc59f)
    .setInteractive({ useHandCursor: true });

  const text = scene.add.text(x, y, label, {
    fontFamily: 'monospace',
    fontSize: '14px',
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
