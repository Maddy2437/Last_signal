import { UI_COLOR, uiText, setUiModal } from '@/game/ui/UiText';
import type { Scene, GameObjects } from 'phaser';
import { SURVIVAL_STATS, type SurvivalStat } from '@/game/config/survivalConfig';
import type { SurvivalReadout } from '@/game/systems/SurvivalSystem';
import { createSceneButton } from '@/game/scenes/sceneButton';

const STYLE = {
  health: { label: 'HEALTH', color: 0xc7807c },
  hunger: { label: 'HUNGER', color: 0xd0ad72 },
  thirst: { label: 'THIRST', color: 0x86b6c6 },
} as const;
const FONT = { fontSize: '11px', color: UI_COLOR.primary };

/** Fixed, compact HUD; reads state without owning any survival calculations. */
export class SurvivalHud {
  private readonly rows: {
    stat: SurvivalStat;
    fill: GameObjects.Rectangle;
    value: GameObjects.Text;
    lastShown: string;
  }[];
  private readonly warning: GameObjects.Text;
  private readonly damage: GameObjects.Text;
  private damageUntil = 0;
  private ended = false;

  constructor(private readonly scene: Scene, state: SurvivalReadout) {
    scene.add.rectangle(632, 44, 158, 66, UI_COLOR.panel, 0.88)
      .setOrigin(1, 0).setStrokeStyle(1, UI_COLOR.border).setScrollFactor(0).setDepth(11);
    this.rows = SURVIVAL_STATS.map((stat, i) => {
      const y = 57 + i * 20;
      const { label, color } = STYLE[stat];
      uiText(scene, 481, y, label, { ...FONT, fontSize: '10px', fontStyle: 'bold' })
        .setOrigin(0, 0.5).setScrollFactor(0).setDepth(12);
      scene.add.rectangle(526, y, 66, 7, UI_COLOR.track)
        .setOrigin(0, 0.5).setScrollFactor(0).setDepth(12);
      const fill = scene.add.rectangle(526, y, 66, 7, color)
        .setName('survival-bar:' + stat).setOrigin(0, 0.5).setScrollFactor(0).setDepth(13);
      const value = uiText(scene, 626, y, '', FONT).setName('survival-value:' + stat)
        .setOrigin(1, 0.5).setScrollFactor(0).setDepth(12);
      return { stat, fill, value, lastShown: '' };
    });
    this.warning = uiText(scene, 632, 114, '', { ...FONT, color: '#e0b67e', fontStyle: 'bold',
      backgroundColor: '#101713', padding: { x: 3, y: 2 } })
      .setName('survival-warning').setOrigin(1, 0).setScrollFactor(0).setDepth(12).setVisible(false);
    this.damage = uiText(scene, 632, 132, '', { ...FONT, color: '#e1a798', fontStyle: 'bold',
      backgroundColor: '#101713', padding: { x: 3, y: 2 } })
      .setName('damage-feedback').setOrigin(1, 0).setScrollFactor(0).setDepth(12).setVisible(false);
    this.update(state);
  }

  update(state: SurvivalReadout): void {
    for (const row of this.rows) {
      const amount = state.value(row.stat);
      const percent = amount / state.maximum(row.stat);
      row.fill.setDisplaySize(66 * percent, 7).setVisible(amount > 0);
      const shown = amount > 0 && amount < 0.1 ? '<0.1' : (Math.floor(amount * 10) / 10).toFixed(1);
      if (shown !== row.lastShown) {
        row.value.setText(shown);
        row.lastShown = shown;
      }
    }
    const hunger = state.isCritical('hunger');
    const thirst = state.isCritical('thirst');
    const warning = !state.alive ? '' : state.value('health') <= 20 ? 'CRITICAL HEALTH' : hunger && thirst ? 'LOW HUNGER / THIRST' :
      hunger ? 'LOW HUNGER' : thirst ? 'LOW THIRST' : '';
    if (this.warning.text !== warning) this.warning.setText(warning);
    this.warning.setVisible(warning.length > 0);
  }

  showDamage(amount: number, now: number): void {
    this.damageUntil = now + 450;
    this.damage.setText('HIT -' + Number(amount.toFixed(1)) + ' HP').setVisible(true);
  }

  updateDamage(now: number): void {
    if (now >= this.damageUntil) this.clearDamage();
  }

  clearDamage(): void {
    this.damageUntil = 0;
    this.damage.setVisible(false);
  }

  showGameOver(restart: () => void, menu: () => void, load: () => void, canLoad: boolean): void {
    if (this.ended) return;
    this.ended = true;
    const { scene } = this;
    setUiModal(scene, 30);
    scene.add.rectangle(0, 0, 640, 360, 0x080d12, 0.88)
      .setOrigin(0).setScrollFactor(0).setDepth(30).setInteractive();
    scene.add.rectangle(320, 180, 430, 218, 0x172127, 1)
      .setStrokeStyle(1, 0x687e6d).setScrollFactor(0).setDepth(31);
    uiText(scene, 320, 130, 'RUN ENDED', {
      ...FONT, fontSize: '27px', fontStyle: 'bold', color: '#d0aaa0',
    }, { display: true }).setName('game-over-title').setOrigin(0.5).setScrollFactor(0).setDepth(32);
    uiText(scene, 320, 164, canLoad ? 'Health reached zero. Restart or load a checkpoint.' : 'Health reached zero. No checkpoint available.', {
      ...FONT, fontSize: '13px', color: '#c8d1c5', align: 'center', wordWrap: { width: 380 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(32);
    const buttons = [
      createSceneButton(scene, 224, 218, 'RESTART / ENTER', restart),
      createSceneButton(scene, 416, 218, 'MENU / ESC', menu),
    ];
    const loadButton = createSceneButton(scene, 320, 260, 'LOAD SAVE', load);
    loadButton.background.setName('game-over-load');
    if (!canLoad) {
      loadButton.background.disableInteractive().setFillStyle(0x202725);
      loadButton.text.setColor('#a0a9a2');
    }
    buttons.push(loadButton);
    for (const button of buttons) {
      button.background.setScrollFactor(0).setDepth(32);
      button.text.setScrollFactor(0).setDepth(33);
    }
  }
}
