import { SAVE_CONFIG } from '@/game/config/saveConfig';
import type { GameSave } from './SaveState';
import type { WandererSnapshot } from '@/game/entities/Wanderer';
import type { RadioSnapshot } from '@/game/systems/RadioSystem';

type Source = Omit<GameSave, 'version' | 'savedAt' | 'playTimeSeconds' | 'enemy' | 'radio'> & {
  readonly playTimeMs: number;
  readonly enemy: Pick<WandererSnapshot, 'position' | 'facing' | 'state' | 'patrolIndex'>;
  readonly radio: Pick<RadioSnapshot, 'frequencyMHz' | 'narrative'>;
};
const angle = (value: number) => Math.atan2(Math.sin(value), Math.cos(value));

/** Capture detached plain state, not Phaser entities. */
export function captureGameSave(source: Source, savedAt = Date.now()): GameSave {
  return { version: SAVE_CONFIG.legacyVersion, savedAt, playTimeSeconds: source.playTimeMs/1000,
    player: { position: { ...source.player.position }, facing: angle(source.player.facing) },
    survival: { ...source.survival },
    inventory: { capacity: source.inventory.capacity, stacks: source.inventory.stacks.map(s => ({ ...s })) },
    world: { collectedPickupIds: [...source.world.collectedPickupIds] },
    enemy: { position: { ...source.enemy.position }, facing: angle(source.enemy.facing),
      previousState: source.enemy.state, patrolIndex: source.enemy.patrolIndex },
    flashlight: { charge: source.flashlight.charge, on: source.flashlight.on },
    dayNight: { cycleElapsedMs: source.dayNight.cycleElapsedMs }, shelter: { inside: true },
    radio: { frequencyTick: Math.round(source.radio.frequencyMHz*10),
      discoveredTransmissionIds: [...source.radio.narrative.discoveredTransmissionIds] } };
}
