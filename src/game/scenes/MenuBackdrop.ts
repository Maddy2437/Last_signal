import type { Scene } from 'phaser';

/** One original low-resolution skyline, painted in integer pixel coordinates. */
export function createMenuBackdrop(scene: Scene): void {
  const key = 'menu-city-night';
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    const r = (c: number, x: number, y: number, w: number, h: number, a = 1) => g.fillStyle(c, a).fillRect(x, y, w, h);
    r(0x111c25, 0, 0, 640, 360);
    for (let y = 0; y < 180; y += 12) r(0x33404b, 0, y, 640, 12, y / 500);
    // Distant skyline behind the street, largely unlit.
    for (let i = 0; i < 20; i++) {
      const x = i * 35 - 9, h = 32 + (i * 47 % 96);
      r(0x1b2931, x, 174 - h, 31, h);
      r(0x26343b, x + 4, 178 - h, 24, 2);
      if (i % 4 === 0) r(0x26343a, x + 16, 164 - h, 1, 12);
      for (let j = 0; j < h - 12; j += 9) for (let k = 5; k < 27; k += 8)
        r((i + j + k) % 11 === 0 ? 0x5c5441 : 0x17232b, x + k, 182 - h + j, 3, 4);
    }
    // Foreground silhouettes and the empty street receding to the horizon.
    for (const [x, y, w, h] of [[0, 16, 109, 217], [84, 75, 72, 139], [496, 49, 78, 169], [563, 5, 77, 229]]) {
      r(0x0d171c, x, y, w, h);
      r(0x1b292c, x, y, w, 2);
      for (let yy = y + 14; yy < y + h - 14; yy += 18) for (let xx = x + 9; xx < x + w - 8; xx += 17) {
        r(0x080f13, xx, yy, 10, 12);
        if ((xx + yy) % 7 === 0) r(0x4f4937, xx + 2, yy + 2, 6, 7, 0.55);
      }
    }
    g.fillStyle(0x1d292c).fillTriangle(320, 168, 0, 360, 640, 360);
    g.lineStyle(2, 0x374044, 0.65).lineBetween(320, 168, 48, 360).lineBetween(320, 168, 592, 360);
    for (let i = 0; i < 9; i++) r(0x7c7662, 319 - i / 2, 174 + i * i * 2.3, 2 + i, 1 + i / 2, 0.35);
    for (const [x, y] of [[130, 186], [510, 186], [215, 167], [420, 167]]) {
      r(0x0b1719, x, y - 57, 2, 62); r(0x0d191c, x, y - 57, 14, 3);
      r(0xcaa46a, x + 9, y - 54, 5, 2, 0.75);
      g.fillStyle(0xa57643, 0.08).fillTriangle(x + 11, y - 50, x - 17, y + 7, x + 39, y + 7);
    }
    g.lineStyle(1, 0x0b151a).lineBetween(0, 39, 320, 65).lineBetween(320, 65, 640, 28);
    g.lineBetween(0, 46, 320, 75).lineBetween(320, 75, 640, 36);
    // Silent relay antenna on the skyline.
    g.lineStyle(2, 0x0e191e).lineBetween(320, 32, 320, 121);
    g.lineStyle(1, 0x0e191e).lineBetween(302, 55, 338, 55).lineBetween(308, 77, 332, 77);
    r(0xb98b61, 319, 31, 3, 3, 0.55);
    r(0x0b1418, 0, 0, 640, 360, 0.42);
    g.generateTexture(key, 640, 360); g.destroy();
  }
  scene.add.image(320, 180, key);
  const beacon = scene.add.rectangle(320, 32, 2, 2, 0xc4a06d, 0.35);
  scene.tweens.add({ targets: beacon, alpha: 0.8, duration: 2400, yoyo: true, repeat: -1 });
}
