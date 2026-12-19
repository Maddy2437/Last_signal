import type { Scene, GameObjects } from 'phaser';
import { SHELTER_CONFIG as config } from '@/game/config/shelterConfig';
import type { Interactable, InteractionResult } from '@/game/objects/Interactable';
import type { ShelterSystem } from '@/game/systems/ShelterSystem';
import type { SurvivalReadout } from '@/game/systems/SurvivalSystem';

/** An accessible doorway plus a compact cutaway pocket, not a traversable interior. */
export class Shelter implements Interactable {
  readonly id = config.id;
  private readonly room: GameObjects.Graphics;
  private readonly entry: GameObjects.Graphics;

  constructor(scene: Scene, private readonly system: ShelterSystem, private readonly survival: SurvivalReadout,
    private readonly onTransition: (inside: boolean) => void) {
    const { x, y, width, height } = config.room;
    const door = config.entrance;
    const entry = scene.add.graphics().setName('safehouse-entrance').setDepth(2);
    this.entry = entry;
    // Mark the secured garage bay without changing the underlying static body.
    entry.fillStyle(0x223a34).fillRect(x, y, width, height);
    for (let row = y + 6; row < y + height - 4; row += 7) {
      entry.fillStyle(0x182d2b).fillRect(x + 3, row, width - 6, 2);
      entry.fillStyle(0x4c5751).fillRect(x + 3, row + 2, width - 6, 1);
    }
    entry.fillStyle(0x9b8054).fillRect(x + 7, y + 8, 10, 5);
    entry.lineStyle(2, 0x6a927d).strokeRect(x + 1, y + 1, width - 2, height - 2);
    entry.fillStyle(0x101a19).fillRect(door.x - 13, 216, 26, 8);
    entry.fillStyle(0x557962).fillRect(door.x - 9, 218, 18, 6);
    entry.fillStyle(0xb3c2a0).fillRect(door.x - 2, 222, 4, 2);
    // Approach marker: an illuminated threshold and painted chevrons.
    entry.fillStyle(0x476855).fillRect(door.x - 12, door.y - 9, 24, 18);
    entry.lineStyle(1, 0x99b69b).strokeRect(door.x - 12, door.y - 9, 24, 18);
    entry.fillStyle(0xc6d5a9).fillTriangle(door.x, door.y - 6, door.x - 4, door.y, door.x + 4, door.y);
    scene.add.text(door.x, 229, 'SAFEHOUSE', { fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: '#c0d2ba',
      backgroundColor: '#172921', padding: { x: 3, y: 2 } }).setOrigin(0.5).setDepth(5);

    // A minimal procedural cutaway only while sheltered. Walls remain solid
    // to the Wanderer. The player has a fixed rest spot, not a new walkable map.
    const room = scene.add.graphics().setDepth(3).setName('safehouse-room').setVisible(false);
    this.room = room;
    room.fillStyle(0x151e1c).fillRect(x, y, width, height);
    room.fillStyle(0x514d3d).fillRect(x + 5, y + 5, width - 10, height - 10);
    room.lineStyle(2, 0x6f917b).strokeRect(x + 1, y + 1, width - 2, height - 2);
    for (let row = y + 12; row < y + height - 5; row += 12) {
      room.lineStyle(1, 0x3c392f).lineBetween(x + 5, row, x + width - 5, row);
    }
    room.fillStyle(0x1d2825).fillRect(x + 8, y + 11, 14, 30);
    room.fillStyle(0x75897a).fillRect(x + 9, y + 12, 12, 28);
    room.fillStyle(0xb4bda8).fillRect(x + 10, y + 13, 10, 6);
    room.fillStyle(0x4e6456).fillRect(x + 10, y + 21, 10, 18);
    room.fillStyle(0x8c7752).fillRect(x + 6, y + 5, 12, 3);
    room.fillStyle(0xd3b278).fillRect(x + 9, y + 6, 5, 2);
    room.fillStyle(0x25322b).fillRect(x + width - 18, y + 7, 11, 13);
    room.fillStyle(0x9c9575).fillRect(x + width - 16, y + 9, 7, 4);
    room.fillStyle(0x78917e).fillRect(x + width - 17, y + 17, 9, 2);
    room.lineStyle(1, 0x92b39b).strokeRect(config.interior.x - 14, config.interior.y - 14, 28, 28);
    room.fillStyle(0x59735c).fillRect(door.x - 9, y + height - 5, 18, 5);
  }

  get available(): boolean { return this.entry.active; }
  get x(): number { return (this.system.protected ? config.interior : config.entrance).x; }
  get y(): number { return (this.system.protected ? config.interior : config.entrance).y; }
  get prompt(): string { return this.system.protected ? 'LEAVE SAFEHOUSE' : 'ENTER SAFEHOUSE'; }

  interact(): InteractionResult {
    const result = this.system.protected ? this.system.leave(this.survival) : this.system.enter(this.survival);
    if (result.status === 'success') {
      this.room.setVisible(this.system.protected);
      this.onTransition(this.system.protected);
    }
    return result;
  }
}
