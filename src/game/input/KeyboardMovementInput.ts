import type { Input } from 'phaser';
import type { MovementInput, MovementState } from '@/game/input/MovementInput';

/** Scene-owned keys: Phaser resets them on blur and destroys them on shutdown. */
export class KeyboardMovementInput implements MovementInput {
  private readonly keys;

  constructor(keyboard: Input.Keyboard.KeyboardPlugin) {
    // The app has a fixed, non-scrolling game viewport. Avoid global key captures.
    const bind = (name: string) => keyboard.addKey(name, false);
    this.keys = {
      up: bind('UP'), down: bind('DOWN'), left: bind('LEFT'), right: bind('RIGHT'),
      w: bind('W'), a: bind('A'), s: bind('S'), d: bind('D'), shift: bind('SHIFT'),
    };
  }

  read(): MovementState {
    const k = this.keys;
    return {
      // OR aliases, then subtract opposite directions. Duplicate bindings
      // cannot increase a component; opposite keys cancel independently.
      x: Number(k.right.isDown || k.d.isDown) - Number(k.left.isDown || k.a.isDown),
      y: Number(k.down.isDown || k.s.isDown) - Number(k.up.isDown || k.w.isDown),
      sprint: k.shift.isDown,
    };
  }
}
