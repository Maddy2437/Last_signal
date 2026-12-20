import { uiText } from '@/game/ui/UiText';
import { AudioMixer } from '@/game/audio/AudioMixer';
import { readAudioPreferences, writeAudioPreferences } from '@/game/audio/AudioPreferences';
import { StreetLights } from '@/game/world/StreetLights';
import { SaveSystem } from '@/game/systems/SaveSystem';
import { validateSave } from '@/game/save/saveValidation';
import { captureGameSave } from '@/game/save/GameStateSerializer';
import type { GameSave } from '@/game/save/SaveState';
import { SaveHud } from '@/game/ui/SaveHud';
import { SURVIVAL_CONFIG } from '@/game/config/survivalConfig';
import { FLASHLIGHT_CONFIG } from '@/game/config/flashlightConfig';
import { RADIO_CONFIG } from '@/game/config/radioConfig';
import * as Phaser from 'phaser';
import { RadioSystem, type RadioSnapshot } from '@/game/systems/RadioSystem';
import { Radio } from '@/game/objects/Radio';
import { RadioHud } from '@/game/ui/RadioHud';
import type { Interactable } from '@/game/objects/Interactable';
import { RadioAudio, type RadioAudioSnapshot } from '@/game/audio/RadioAudio';
import { SHELTER_CONFIG } from '@/game/config/shelterConfig';
import { ShelterSystem, type ShelterSnapshot } from '@/game/systems/ShelterSystem';
import { Shelter } from '@/game/objects/Shelter';
import { ShelterHud } from '@/game/ui/ShelterHud';
import { WANDERER_CONFIG } from '@/game/config/enemyConfig';
import { EnemyAttackSystem, type AttackSnapshot } from '@/game/systems/EnemyAttackSystem';
import { DayNightSystem, type DayNightSnapshot } from '@/game/systems/DayNightSystem';
import { AmbientLighting } from '@/game/world/AmbientLighting';
import { FlashlightSystem, type FlashlightSnapshot } from '@/game/systems/FlashlightSystem';
import { FlashlightHud } from '@/game/ui/FlashlightHud';
import { TimeHud } from '@/game/ui/TimeHud';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { Player } from '@/game/entities/Player';
import { Wanderer, type WandererSnapshot } from '@/game/entities/Wanderer';
import { PlayerNoiseSystem, type MovementMode } from '@/game/systems/PlayerNoiseSystem';
import { ObstacleGeometry } from '@/game/world/ObstacleGeometry';
import { KeyboardMovementInput } from '@/game/input/KeyboardMovementInput';
import { createStreetEnvironment } from '@/game/world/createStreetEnvironment';
import { createStreetCollisions } from '@/game/world/createStreetCollisions';
import { createSceneButton } from '@/game/scenes/sceneButton';
import { INTERACTION_RADIUS, INVENTORY_CAPACITY, STREET_PICKUPS, ITEM_IDS, ITEM_DEFINITIONS } from '@/game/config/itemConfig';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';
import { InteractionSystem } from '@/game/systems/InteractionSystem';
import { InventorySystem, type InventorySnapshot } from '@/game/systems/InventorySystem';
import { ItemPickup } from '@/game/objects/ItemPickup';
import { InteractionHud } from '@/game/ui/InteractionHud';
import { SurvivalSystem } from '@/game/systems/SurvivalSystem';
import { consumeResource } from '@/game/systems/ResourceConsumption';
import { SurvivalHud } from '@/game/ui/SurvivalHud';
import type { SurvivalState } from '@/game/config/survivalConfig';

export class WorldScene extends Phaser.Scene {
  private inventory?: InventorySystem;
  private survival?: SurvivalSystem;
  private wanderer?: Wanderer;
  private attack?: EnemyAttackSystem;
  private dayNight?: DayNightSystem;
  private flashlight?: FlashlightSystem;
  private shelter?: ShelterSystem;
  private radio?: RadioSystem;
  private radioAudio?: RadioAudio;
  private audioMixer?: AudioMixer;
  getAudioSnapshot() { return this.audioMixer?.snapshot(); }
  private simulationTime = 0;
  getPlayTimeSeconds(): number { return this.simulationTime / 1000; }

  /** Read-only game-state boundary for future inventory consumers. */
  getInventorySnapshot(): InventorySnapshot | undefined {
    return this.inventory?.snapshot();
  }

  getSurvivalSnapshot(): SurvivalState | undefined {
    return this.survival?.snapshot();
  }

  getWandererSnapshot(): WandererSnapshot | undefined {
    return this.wanderer?.snapshot();
  }

  getAttackSnapshot(): AttackSnapshot | undefined {
    return this.attack?.snapshot();
  }

  getTimeSnapshot(): DayNightSnapshot | undefined {
    return this.dayNight?.snapshot();
  }

  getFlashlightSnapshot(): FlashlightSnapshot | undefined {
    return this.flashlight?.snapshot();
  }

  getShelterSnapshot(): ShelterSnapshot | undefined {
    return this.shelter && this.survival ? this.shelter.snapshot(this.survival) : undefined;
  }

  getRadioSnapshot(): RadioSnapshot | undefined {
    return this.radio?.snapshot();
  }

  getRadioAudioSnapshot(): RadioAudioSnapshot | undefined {
    return this.radioAudio?.snapshot();
  }

  constructor() {
    super(SCENE_KEYS.world);
  }

  create(data: { save?: unknown } = {}): void {
    if (data.save === undefined) { this.buildWorld(); return; }
    const result = validateSave(data.save);
    if (!result.ok) { this.scene.start(SCENE_KEYS.menu, { loadError: result.message }); return; }
    try { this.buildWorld(result.value); }
    catch {
      this.scene.start(SCENE_KEYS.menu, { loadError: 'Could not restore checkpoint. Saved data retained.' });
    }
  }

  private buildWorld(saved?: GameSave): void {
    const { width, height, spawn, camera: cameraConfig } = WORLD_CONFIG;
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('WorldScene requires the keyboard input plugin.');

    this.physics.world.setBounds(0, 0, width, height);
    createStreetEnvironment(this);

    const player = new Player(this, spawn.x, spawn.y, new KeyboardMovementInput(keyboard));
    const geometry = new ObstacleGeometry(STREET_OBSTACLES, width, height);
    const wanderer = new Wanderer(this, geometry);
    if (saved) {
      player.setRotation(saved.player.facing + Math.PI/2);
      wanderer.restorePatrol(saved.enemy.position, saved.enemy.facing, saved.enemy.patrolIndex);
    }
    this.wanderer = wanderer;
    const dayNight = new DayNightSystem();
    if (saved) dayNight.advance(saved.dayNight.cycleElapsedMs);
    this.dayNight = dayNight;
    const flashlight = new FlashlightSystem(saved ? { ...FLASHLIGHT_CONFIG, initialCharge: saved.flashlight.charge } : undefined);
    if (saved?.flashlight.on) flashlight.toggle();
    this.flashlight = flashlight;
    const flashlightHud = new FlashlightHud(this);
    flashlightHud.update(flashlight);
    const lighting = new AmbientLighting(this, spawn.x, spawn.y);
    const streetLights = new StreetLights(this);
    const timeHud = new TimeHud(this);
    timeHud.update(dayNight.minuteOfDay, dayNight.phase);
    createStreetCollisions(this, player, wanderer);
    const noise = new PlayerNoiseSystem();
    this.simulationTime = (saved?.playTimeSeconds ?? 0) * 1000;
    let movementMode: MovementMode = 'still';
    let activeDelta = 0;
    let enemyBefore = { x: wanderer.x, y: wanderer.y };
    let lastAttack = false;
    let enemyChasing = false;
    let wasResting = false;
    let beforeMovement = { x: player.body.center.x, y: player.body.center.y };

    let leaving = false;
    const inventory = new InventorySystem(INVENTORY_CAPACITY, saved?.inventory.stacks);
    this.inventory = inventory;
    const survival = new SurvivalSystem(saved ? { ...SURVIVAL_CONFIG, initial: saved.survival } : undefined);
    this.survival = survival;
    const shelter = new ShelterSystem();
    this.shelter = shelter;
    const shelterHud = new ShelterHud(this);
    const refreshShelter = () => shelterHud.update(shelter.snapshot(survival), this.radio?.isOpen ?? false);
    refreshShelter();
    const radio = new RadioSystem(RADIO_CONFIG, saved?.radio);
    this.radio = radio;
    const mixer = new AudioMixer(true);
    this.audioMixer = mixer;
    let preferences = readAudioPreferences();
    const worldAudioKeys = /^(Key[WASDEQRFGM]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Digit[123])$/;
    const startAudio = (event: KeyboardEvent) => {
      if (event.isTrusted && !event.repeat && !leaving && survival.alive && worldAudioKeys.test(event.code)) mixer.ensure();
    };
    keyboard.on('keydown', startAudio);
    const radioAudio = new RadioAudio(mixer);
    this.radioAudio = radioAudio;
    const radioHud = new RadioHud(this);
    const attack = new EnemyAttackSystem(WANDERER_CONFIG);
    this.attack = attack;
    let playerTintUntil = 0;
    // Reject pickups behind solid footprints even if their centers are in range.
    const interactions = new InteractionSystem(INTERACTION_RADIUS, (from, to) =>
      shelter.protected ? to === shelterObject || to === radioObject : geometry.clear(from, to));
    const pickups = new Map<string, ItemPickup>();
    const collected = new Set(saved?.world.collectedPickupIds);
    for (const placement of STREET_PICKUPS) {
      if (collected.has(placement.id)) continue;
      const pickup = new ItemPickup(this, placement, inventory, flashlight);
      pickups.set(placement.id, pickup);
      interactions.register(pickup);
    }
    const saves = new SaveSystem();
    const saveHud = new SaveHud(this);
    const interactKey = keyboard.addKey('E', false);
    const hud = new InteractionHud(this, inventory.snapshot());
    const survivalHud = new SurvivalHud(this, survival);
    const shelterObject = new Shelter(this, shelter, survival, inside => {
      const position = inside ? SHELTER_CONFIG.interior : SHELTER_CONFIG.entrance;
      player.moveToShelter(position.x, position.y, inside);
      movementMode = 'still';
      mixer.cue('switch');
      beforeMovement = { ...position };
      if (inside) {
        attack.cancelCurrent();
        wanderer.setAttackFeedback(false);
      }
      lighting.follow(player.x, player.y, player.facingAngle);
      refreshShelter();
      radioObject.updateVisibility();
      if (!inside) {
        radio.close();
        radioAudio.silence();
      }
      refreshRadio();
    });
    interactions.register(shelterObject);
    const radioObject = new Radio(this, radio, shelter, survival);
    interactions.register(radioObject);
    const isRadio = (object: Interactable) => object === radioObject;
    const isRegularInteraction = (object: Interactable) => !isRadio(object);
    let lastRadioMode = false;
    const refreshRadio = (): void => {
      const state = radio.snapshot();
      radioHud.update(state, Boolean(interactions.nearest(player.body.center, isRadio)),
        radioAudio.snapshot().status === 'unavailable');
      radioAudio.update(state);
      if (state.open !== lastRadioMode) {
        lastRadioMode = state.open;
        headerControls.setText(state.open ? 'RADIO MODE   ARROWS TUNE   F POWER   ENTER LOCK   ESC CLOSE' : regularControls);
        button.text.setText(state.open ? 'CLOSE RADIO' : 'MENU / ESC');
        hud.setRadioMode(state.open);
        refreshShelter();
        flashlightHud.update(flashlight, state.open);
      }
    };
    // Phaser 3.90 processes the pending DOM event queue on every keyboard
    // event, but clears it only at POST_STEP. A fast E tap followed by R/F
    // between frames can replay the same keydown after its keyup. Ignore
    // those identical event objects as well as OS repeats. Weak references
    // avoid retaining input history, and genuine distinct taps still work.
    const processedPresses = new WeakSet<KeyboardEvent>();
    const acceptPress = (event: KeyboardEvent): boolean => {
      if (event.repeat || processedPresses.has(event)) return false;
      processedPresses.add(event);
      return true;
    };
    const tryInteract = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving || !survival.alive || radio.isOpen) return;
      const result = interactions.interact(player.body.center, isRegularInteraction);
      if (result) {
        if (result.status === 'success') {
          if (!result.message.includes('SAFEHOUSE') && !result.message.includes('left safehouse')) mixer.cue('pickup');
          hud.updateInventory(inventory.snapshot());
          flashlightHud.update(flashlight);
        }
        hud.showFeedback(result, this.time.now);
        hud.updateTarget(interactions.nearest(player.body.center, isRegularInteraction));
      }
    };
    interactKey.on('down', tryInteract);
    const saveKey = keyboard.addKey('G', false);
    const trySave = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving || !survival.alive || radio.isOpen) return;
      if (!shelter.protected) {
        saveHud.show('Save only inside safehouse', false, this.simulationTime);
        return;
      }
      if (shelter.snapshot(survival).resting) {
        saveHud.show('Finish resting before saving', false, this.simulationTime);
        return;
      }
      const result = saves.save(captureGameSave({
        playTimeMs: this.simulationTime,
        player: { position: { x: player.body.center.x, y: player.body.center.y }, facing: player.facingAngle },
        survival: survival.snapshot(), inventory: inventory.snapshot(),
        world: { collectedPickupIds: STREET_PICKUPS.filter(p => !pickups.get(p.id)?.available).map(p => p.id) },
        enemy: wanderer.snapshot(), flashlight: flashlight.snapshot(), dayNight: dayNight.snapshot(),
        shelter: { inside: true }, radio: radio.snapshot(),
      }));
      if (result.ok) mixer.cue('use');
      saveHud.show(result.ok ? 'GAME SAVED / CHECKPOINT' : result.code === 'corrupt' ? 'Checkpoint snapshot invalid. Save again.' : result.message, result.ok, this.simulationTime);
    };
    saveKey.on('down', trySave);
    const radioKey = keyboard.addKey('Q', false);
    const tryRadio = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving || !survival.alive || radio.isOpen) return;
      const result = interactions.interact(player.body.center, isRadio);
      if (result?.status === 'success') {
        mixer.cue('radio');
        player.setVelocity(0, 0);
        hud.updateTarget(undefined);
        hud.clearFeedback();
        refreshRadio();
      } else if (result) hud.showFeedback(result, this.time.now);
    };
    radioKey.on('down', tryRadio);
    // Taps tune one step. Intentional holds scan at a capped cadence, not
    // the OS repeat rate; keys held before opening never begin a scan.
    let tuningHold: { direction: -1 | 1; remainingMs: number } | undefined;
    const tuneBindings = ([-1, 1] as const).map(direction => {
      const key = keyboard.addKey(direction < 0 ? 'LEFT' : 'RIGHT', false);
      const tune = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
        if (!acceptPress(event) || leaving || !survival.alive || !radio.isOpen) return;
        if (!radio.snapshot().powered) return;
        radio.tune(direction); mixer.cue('radio');
        tuningHold = { direction, remainingMs: 350 };
        refreshRadio();
      };
      key.on('down', tune);
      return { key, tune, direction };
    });
    const advanceTuning = (delta: number): void => {
      if (!tuningHold) return;
      const active = tuneBindings.find(binding => binding.direction === tuningHold?.direction);
      if (!radio.isOpen || !radio.snapshot().powered || !active?.key.isDown ||
          tuneBindings.some(binding => binding !== active && binding.key.isDown)) {
        tuningHold = undefined;
        return;
      }
      // At most one step per update; no burst after a huge simulation delta.
      tuningHold.remainingMs -= delta;
      if (tuningHold.remainingMs <= 0) {
        radio.tune(tuningHold.direction); mixer.cue('radio');
        tuningHold.remainingMs = Math.max(1, 90 + tuningHold.remainingMs);
        if (delta > 90) tuningHold.remainingMs = 90;
      }
    };
    const restKey = keyboard.addKey('R', false);
    const tryRest = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving || !survival.alive || radio.isOpen) return;
      const result = shelter.startRest(survival);
      if (result.status === 'success') mixer.cue('switch');
      refreshShelter();
      hud.showFeedback(result, this.time.now);
    };
    restKey.on('down', tryRest);
    const flashlightKey = keyboard.addKey('F', false);
    const toggleFlashlight = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving || !survival.alive) return;
      if (radio.isOpen) {
        tuningHold = undefined;
        radio.togglePower();
        radioAudio.powerChanged(radio.snapshot());
        refreshRadio();
        return;
      }
      flashlight.toggle();
      mixer.cue('switch');
      lighting.update(dayNight.nightFactor, flashlight.on);
      lighting.follow(player.x, player.y, player.facingAngle);
      flashlightHud.update(flashlight);
    };
    flashlightKey.on('down', toggleFlashlight);
    const numberCodes = { 1: Phaser.Input.Keyboard.KeyCodes.ONE,
      2: Phaser.Input.Keyboard.KeyCodes.TWO, 3: Phaser.Input.Keyboard.KeyCodes.THREE } as const;
    const useBindings = ITEM_IDS.map(id => {
      const key = keyboard.addKey(numberCodes[ITEM_DEFINITIONS[id].useKey], false);
      const use = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
        if (!acceptPress(event) || leaving || !survival.alive || radio.isOpen) return;
        const result = consumeResource(inventory, survival, id);
        if (result.status === 'success') {
          mixer.cue('use');
          hud.updateInventory(inventory.snapshot());
          survivalHud.update(survival);
          refreshShelter();
        }
        hud.showFeedback(result, this.time.now);
      };
      key.on('down', use);
      return { key, use };
    });
    const updateInteractions = (): void => {
      if (leaving || !survival.alive) return;
      const position = player.body.center;
      lighting.follow(player.x, player.y, player.facingAngle);
      const moved = Math.hypot(position.x-beforeMovement.x, position.y-beforeMovement.y);
      const enemyMoved = Math.hypot(wanderer.body.center.x-enemyBefore.x, wanderer.body.center.y-enemyBefore.y) > 0.05;
      const actualMode = moved > 0.05 && !shelter.protected && !radio.isOpen ? movementMode : 'still';
      if (!shelter.protected) noise.observe(this.simulationTime, position, movementMode, moved);
      player.animate(activeDelta, actualMode);
      wanderer.animate(activeDelta, enemyMoved, lastAttack);
      mixer.advance(activeDelta, actualMode !== 'still', actualMode === 'sprint',
        Math.hypot(position.x-wanderer.x, position.y-wanderer.y), enemyMoved, shelter.protected);
      hud.updateTarget(radio.isOpen ? undefined : interactions.nearest(position, isRegularInteraction));
      hud.updateFeedback(this.time.now);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, updateInteractions);
    const camera = this.cameras.main;
    camera.setBounds(0, 0, width, height);
    camera.centerOn(spawn.x, spawn.y);
    // Rounding scroll during lerp can stall several pixels short of the
    // target (Phaser floors each frame). Keep scroll fractional; textures
    // still use nearest-neighbor pixel-art sampling.
    camera.startFollow(player, false, cameraConfig.lerp, cameraConfig.lerp);

    const back = (): void => {
      if (leaving) return;
      if (radio.isOpen) {
        tuningHold = undefined;
        radio.close();
        radioAudio.silence();
        refreshRadio();
        hud.updateTarget(interactions.nearest(player.body.center, isRegularInteraction));
        return;
      }
      leaving = true;
      player.setVelocity(0, 0);
      wanderer.stopMovement();
      attack.disable();
      dayNight.pause();
      flashlight.pause();
      shelter.endRun();
      this.scene.start(SCENE_KEYS.menu, {});
    };
    const escapeKey = keyboard.addKey('ESC', false);
    const tryEscape = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (acceptPress(event)) back();
    };
    escapeKey.on('down', tryEscape);
    const restart = (): void => {
      if (leaving || survival.alive) return;
      leaving = true;
      this.scene.restart({});
    };
    const restartKey = keyboard.addKey('ENTER', false);
    const tryRestart = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!acceptPress(event) || leaving) return;
      if (radio.isOpen && survival.alive) {
        radio.lock();
        mixer.cue('radio');
        refreshRadio();
      } else restart();
    };
    restartKey.on('down', tryRestart);

    // One run-end path, whether elapsed depletion or an enemy hit ends it.
    const endRun = (): void => {
      attack.disable();
      dayNight.pause();
      flashlight.pause();
      shelter.endRun();
      radio.endRun();
      radioAudio.dispose();
      mixer.finish();
      radioObject.updateVisibility();
      refreshRadio();
      refreshShelter();
      lighting.update(dayNight.nightFactor, false);
      flashlightHud.update(flashlight);
      player.setVelocity(0, 0).clearTint();
      wanderer.stopMovement();
      wanderer.setAttackFeedback(false);
      this.physics.world.pause();
      camera.stopFollow();
      hud.updateTarget(undefined);
      hud.clearFeedback();
      survivalHud.clearDamage();
      saveHud.update(false, false, this.simulationTime);
      survivalHud.showGameOver(restart, back, () => {
        if (leaving) return;
        const result = saves.load();
        leaving = true;
        if (result.ok) this.scene.restart({ save: result.value });
        else this.scene.start(SCENE_KEYS.menu, { loadError: result.message });
      }, saves.hasSave());
    };

    // All systems share the simulation clock; no independent damage timers.
    const updatePlayer = (_time: number, delta: number): void => {
      if (leaving || !survival.alive || !Number.isFinite(delta) || delta <= 0) return;
      const activeMs = shelter.advance(delta, survival);
      activeDelta = activeMs;
      const resting = shelter.snapshot(survival).resting;
      if (wasResting && !resting && survival.alive && shelter.protected) mixer.cue('rest');
      wasResting = resting;
      refreshShelter();
      this.simulationTime += activeMs;
      saveHud.update(shelter.protected, !radio.isOpen, this.simulationTime);
      dayNight.advance(activeMs);
      flashlight.advance(activeMs);
      radio.advance(activeMs);
      if (survival.alive) advanceTuning(activeMs);
      refreshRadio();
      flashlightHud.update(flashlight, radio.isOpen);
      const darkness = dayNight.nightFactor;
      lighting.update(darkness, flashlight.on);
      streetLights.update(darkness, shelter.protected);
      timeHud.update(dayNight.minuteOfDay, dayNight.phase);
      if (!survival.alive) {
        survivalHud.update(survival);
        endRun();
        return;
      }
      beforeMovement = { x: player.body.center.x, y: player.body.center.y };
      movementMode = shelter.protected || radio.isOpen ? 'still' : player.updateMovement();
      enemyBefore = { x: wanderer.body.center.x, y: wanderer.body.center.y };
      wanderer.updateBehaviour(delta, beforeMovement, noise.recent(this.simulationTime), this.simulationTime, darkness, shelter.protected);
      const enemy = wanderer.snapshot();
      const chasing = enemy.state === 'CHASE' && enemy.visible && !shelter.protected;
      if (chasing && !enemyChasing) mixer.cue('chase');
      enemyChasing = chasing;
      const result = attack.step(this.simulationTime, { state: enemy.state, enemy: enemy.position,
        player: beforeMovement, playerProtected: shelter.protected, visible: enemy.visible, clear: enemy.visible && geometry.clear(enemy.position, beforeMovement) }, survival);
      if (result.active && !lastAttack) mixer.cue('attack');
      lastAttack = result.active;
      if (result.active) wanderer.stopMovement();
      wanderer.setAttackFeedback(result.active);
      if (result.hit > 0) {
        mixer.cue('attack');
        player.setTint(0xe4a79b);
        playerTintUntil = this.simulationTime + 200;
        survivalHud.showDamage(result.hit, this.simulationTime);
      }
      if (this.simulationTime >= playerTintUntil && playerTintUntil > 0) {
        player.clearTint();
        playerTintUntil = 0;
      }
      survivalHud.updateDamage(this.simulationTime);
      survivalHud.update(survival);
      if (!survival.alive) endRun();
    };
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);

    // A small camera-fixed control strip for the street blockout.
    this.add.rectangle(0, 0, 640, 38, 0x101915, 0.94)
      .setOrigin(0).setScrollFactor(0).setDepth(10);
    uiText(this, 12, 7, 'ABANDONED STREET', {
      color: '#c0d2ba', fontSize: '11px', fontStyle: 'bold',
    }, { display: true }).setScrollFactor(0).setDepth(11);
    const soundLabel = uiText(this, 400, 7, preferences.muted ? 'M: SOUND OFF' : 'M: SOUND ON', {
      color: '#b4bcae', fontSize: '11px',
    }, { keys: true }).setOrigin(1, 0).setScrollFactor(0).setDepth(11).setName('sound-status');
    const muteKey = keyboard.addKey('M', false);
    const toggleMute = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
      if (!acceptPress(event) || !survival.alive || leaving) return;
      mixer.ensure();
      preferences = { ...preferences, muted: !preferences.muted };
      mixer.setPreferences(preferences); writeAudioPreferences(preferences);
      soundLabel.setText(preferences.muted ? 'M: SOUND OFF' : 'M: SOUND ON');
    };
    muteKey.on('down', toggleMute);
    const regularControls = 'WASD / ARROWS  MOVE   SHIFT  SPRINT   E  INTERACT   F  LIGHT';
    const headerControls = uiText(this, 12, 20, regularControls, {
      color: '#bcc8ba', fontSize: '11px',
    }, { keys: true }).setScrollFactor(0).setDepth(11);
    const button = createSceneButton(this, 566, 19, 'MENU / ESC', back, 132, 28);
    button.background.setScrollFactor(0).setDepth(11);
    button.text.setScrollFactor(0).setDepth(12);

    const detach = (): void => {
      keyboard.off('keydown', startAudio);
      muteKey.off('down', toggleMute);
      mixer.dispose();
      this.audioMixer = undefined;
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, updateInteractions);
      interactKey.off('down', tryInteract);
      saveKey.off('down', trySave);
      flashlightKey.off('down', toggleFlashlight);
      restKey.off('down', tryRest);
      radioKey.off('down', tryRadio);
      for (const { key, tune } of tuneBindings) key.off('down', tune);
      escapeKey.off('down', tryEscape);
      radio.endRun();
      radioAudio.dispose();
      this.radio = undefined;
      this.radioAudio = undefined;
      restartKey.off('down', tryRestart);
      for (const { key, use } of useBindings) key.off('down', use);
      interactions.clear();
      this.inventory = undefined;
      this.survival = undefined;
      attack.disable();
      this.attack = undefined;
      dayNight.pause();
      flashlight.pause();
      this.dayNight = undefined;
      this.flashlight = undefined;
      shelter.endRun();
      this.shelter = undefined;
      this.wanderer = undefined;
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      this.events.off(Phaser.Scenes.Events.DESTROY, detach);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    this.events.once(Phaser.Scenes.Events.DESTROY, detach);
    if (saved) {
      const restored = shelterObject.interact();
      if (restored.status !== 'success') throw new Error('Could not restore shelter.');
      camera.centerOn(player.x, player.y);
      lighting.update(dayNight.nightFactor, flashlight.on);
      saveHud.show('CHECKPOINT LOADED', true, this.simulationTime);
      saveHud.update(true, true, this.simulationTime);
      hud.updateTarget(interactions.nearest(player.body.center, isRegularInteraction));
    }
  }
}
