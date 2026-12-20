import type { GameObjects, Scene, Types } from 'phaser';

export const UI_FONT = {
  display: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  body: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;

export const UI_COLOR = {
  primary: '#e2e8de', secondary: '#b4c0b4', accent: '#c5e1bd',
  warning: '#e8c18a', danger: '#e8ada0',
  panel: 0x111915, border: 0x526658, divider: 0x52645a, track: 0x303b35,
} as const;

type Options = { display?: boolean; keys?: boolean };
type Entry = { text: GameObjects.Text; node: HTMLDivElement; options: Options; signature: string; content: string };
const layers = new WeakMap<Scene, TextLayer>();
const keyPattern = /(\[[A-Z0-9]+\]|\b(?:WASD|ARROWS?|SHIFT|ENTER|ESC|TAB)\b|[←→]|\b[EFGQRM123](?=[: ]))/gi;

/**
 * Scene-owned, non-interactive browser typography at the canvas's CSS size.
 * Phaser Text remains the scene's authoritative text/visibility object; its
 * native draw is suppressed, not its lifecycle. World art stays in Phaser.
 */
class TextLayer {
  private readonly root = document.createElement('div');
  private readonly entries = new Set<Entry>();
  private readonly canvas: HTMLCanvasElement;
  private readonly host: HTMLElement;
  private readonly observer: ResizeObserver;
  private scale = 1;
  private dirty = true;
  private minDepth = -Infinity;
  private disposed = false;

  constructor(private readonly scene: Scene) {
    this.canvas = scene.sys.game.canvas;
    this.host = this.canvas.parentElement!;
    this.root.className = 'game-ui-text-layer';
    this.root.dataset.uiLayer = scene.sys.settings.key;
    this.root.setAttribute('aria-hidden', 'true');
    this.host.appendChild(this.root);
    this.observer = new ResizeObserver(this.invalidate);
    this.observer.observe(this.host);
    this.observer.observe(this.canvas);
    scene.scale.on('resize', this.invalidate);
    scene.sys.game.events.on('postrender', this.sync);
    scene.events.once('shutdown', this.dispose);
    scene.events.once('destroy', this.dispose);
  }

  add(text: GameObjects.Text, options: Options): void {
    const node = document.createElement('div');
    node.className = 'game-ui-text';
    node.dataset.uiText = '';
    this.root.appendChild(node);
    const entry = { text, node, options, signature: '', content: '' };
    this.entries.add(entry);
    text.setAlpha(0);
    text.once('destroy', () => { node.remove(); this.entries.delete(entry); });
  }

  modal(depth?: number): void { this.minDepth = depth ?? -Infinity; }

  opacity(text: GameObjects.Text, alpha: number): void {
    for (const entry of this.entries) if (entry.text === text) {
      const value = String(Math.round(Math.max(0, Math.min(1, alpha)) * 100) / 100);
      if (entry.node.style.opacity !== value) entry.node.style.opacity = value;
      return;
    }
  }

  private invalidate = (): void => { this.dirty = true; };

  private fit(): void {
    const canvas = this.canvas.getBoundingClientRect();
    const host = this.host.getBoundingClientRect();
    this.scale = canvas.width / this.canvas.width;
    Object.assign(this.root.style, {
      left: (canvas.left - host.left) + 'px', top: (canvas.top - host.top) + 'px',
      width: canvas.width + 'px', height: canvas.height + 'px',
    });
    this.dirty = false;
  }

  private sync = (): void => {
    if (this.disposed) return;
    if (this.dirty) this.fit();
    const dpr = window.devicePixelRatio || 1;
    const px = (value: number) => value * this.scale + 'px';
    const snap = (value: number) => Math.round(value * this.scale * dpr) / dpr + 'px';
    for (const entry of this.entries) {
      const { text, node, options } = entry;
      const parent = text.parentContainer; // Current UI containers use translation only.
      const visible = text.visible && (!parent || parent.visible) &&
        (parent?.depth ?? text.depth) >= this.minDepth && text.text.length > 0;
      if (node.hidden === visible) node.hidden = !visible;
      if (!visible) continue;
      const style = text.style;
      const size = Number.parseFloat(String(style.fontSize));
      const signature = JSON.stringify([this.scale, dpr, text.name, text.text, text.x, text.y,
        text.originX, text.originY, text.depth, parent?.x, parent?.y, parent?.depth,
        size, style.color, style.backgroundColor, style.fontStyle, style.align, style.wordWrapWidth,
        text.padding, text.lineSpacing, text.letterSpacing]);
      if (entry.signature === signature) continue;
      entry.signature = signature;
      node.dataset.uiText = text.name;
      Object.assign(node.style, {
        left: snap(text.x + (parent?.x ?? 0)), top: snap(text.y + (parent?.y ?? 0)),
        transform: 'translate(' + (-text.originX * 100) + '%, ' + (-text.originY * 100) + '%)',
        fontFamily: options.display ? UI_FONT.display : UI_FONT.body,
        fontSize: px(size), fontWeight: style.fontStyle.includes('bold') ? '700' : '500',
        lineHeight: px(size * 1.18 + (text.lineSpacing || 0)),
        letterSpacing: px(text.letterSpacing || 0),
        textAlign: style.align || 'left',
        color: typeof style.color === 'string' ? style.color : UI_COLOR.primary,
        backgroundColor: style.backgroundColor || 'transparent',
        padding: [text.padding.top, text.padding.right, text.padding.bottom, text.padding.left].map(v => px(v ?? 0)).join(' '),
        maxWidth: style.wordWrapWidth ? px(style.wordWrapWidth + (text.padding.left ?? 0) + (text.padding.right ?? 0)) : 'none',
        whiteSpace: style.wordWrapWidth ? 'pre-wrap' : 'pre',
        zIndex: String((parent?.depth ?? text.depth) + 1),
      });
      if (entry.content !== text.text) {
        entry.content = text.text;
        // Do not interpret narrative or UI strings as HTML.
        if (options.keys) {
          const pattern = text.text.startsWith('[') ? /(\[[A-Z0-9]+\])/g : keyPattern;
          node.replaceChildren(...text.text.split(pattern).map((part, index) => {
            if (index % 2 === 0) return document.createTextNode(part);
            const key = document.createElement('span');
            key.className = 'game-ui-key';
            key.textContent = part;
            return key;
          }));
        } else node.textContent = text.text;
      }
    }
  };

  private dispose = (): void => {
    if (this.disposed) return;
    this.disposed = true;
    this.observer.disconnect();
    this.scene.scale.off('resize', this.invalidate);
    this.scene.sys.game.events.off('postrender', this.sync);
    this.scene.events.off('shutdown', this.dispose);
    this.scene.events.off('destroy', this.dispose);
    this.root.remove();
    this.entries.clear();
    layers.delete(this.scene);
  };
}

/** Fixed screen-space text, in logical game coordinates. Not for world labels. */
export function uiText(scene: Scene, x: number, y: number, value: string,
  style: Types.GameObjects.Text.TextStyle = {}, options: Options = {}): GameObjects.Text {
  let layer = layers.get(scene);
  if (!layer) { layer = new TextLayer(scene); layers.set(scene, layer); }
  const text = scene.add.text(x, y, value, {
    color: UI_COLOR.primary, fontSize: '11px', ...style,
    fontFamily: options.display ? UI_FONT.display : UI_FONT.body,
  });
  layer.add(text, options);
  return text;
}

/** Match a full-screen modal's Phaser depth; underlying text must not bleed through. */
export function setUiModal(scene: Scene, depth?: number): void { layers.get(scene)?.modal(depth); }

/** Animate native screen-space type without making the Phaser raster visible. */
export function setUiTextOpacity(scene: Scene, text: GameObjects.Text, alpha: number): void {
  layers.get(scene)?.opacity(text, alpha);
}
