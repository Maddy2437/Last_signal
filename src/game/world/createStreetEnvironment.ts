import type { Scene, GameObjects } from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { STREET_LAYOUT, type StreetObstacle } from '@/game/config/streetLayout';

const TEXTURE_KEY = 'abandoned-street-release';
type Graphics = GameObjects.Graphics;
type Building = (typeof STREET_LAYOUT.buildings)[number];

function rect(g: Graphics, color: number, x: number, y: number, w: number, h: number, alpha = 1): void {
  g.fillStyle(color, alpha).fillRect(x, y, w, h);
}

// Repeatable details; no per-frame random work or external assets.
function noise(seed: number): number {
  let n = Math.imul(seed ^ 0x6d2b79f5, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function paintGround(g: Graphics): void {
  const { width, height } = WORLD_CONFIG;
  const { road, sidewalks } = STREET_LAYOUT;
  rect(g, 0x252c2b, 0, 0, width, height);
  // Service alleys and rear yards share a subdued weathered paving palette.
  for (let y = 0; y < height; y += 24) {
    for (let x = 0; x < width; x += 24) {
      rect(g, (x / 24 + y / 24) % 3 === 0 ? 0x2a3231 : 0x28312e, x, y, 23, Math.min(23, height - y));
    }
  }
  rect(g, 0x33373a, road.x, road.y, road.width, road.height);
  rect(g, 0x282c2e, 0, road.y, width, 5);
  rect(g, 0x292e30, 0, road.y + road.height - 5, width, 5);
  for (const sidewalk of sidewalks) {
    const { y, height: h } = sidewalk;
    rect(g, 0x464c4c, 0, y, width, h);
    for (let x = 0; x < width; x += 32) {
      for (let row = 0; row < 2; row++) {
        const shade = (x / 32 + row * 3) % 4 === 0 ? 0x4b5150 : 0x424948;
        rect(g, shade, x + 1, y + row * 28 + 1, 30, 26);
      }
    }
    const curb = y < road.y ? y + h - 5 : y;
    rect(g, 0x606663, 0, curb, width, 2);
    rect(g, 0x333a39, 0, curb + 2, width, 3);
  }
  // Patchwork asphalt, worn parallel tire tracks, puddles at the gutters.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(noise(i * 137 + 5) * width);
    const y = road.y + 5 + Math.floor(noise(i * 241 + 17) * (road.height - 10));
    rect(g, i % 3 === 0 ? 0x52605b : 0x20282d, x, y, 1 + i % 4, 1, 0.26);
  }
  for (const [x, y, w] of [[54, 320, 42], [247, 410, 37], [567, 302, 61], [703, 419, 32], [1044, 290, 50], [1178, 421, 43]]) {
    rect(g, 0x202c33, x, y, w, 5, 0.9);
    rect(g, 0x293a42, x + 4, y + 1, w - 8, 3);
    rect(g, 0x536168, x + 6, y + 1, w / 3, 1, 0.55);
  }
  for (const x of [82, 368, 599, 925, 1192]) {
    rect(g, 0x1c262a, x, 327, 49, 3, 0.32);
    rect(g, 0x1c262a, x + 7, 344, 48, 2, 0.32);
  }
  // Faded center-line paint, storm drains, isolated surface repairs.
  for (let x = 20; x < width; x += 96) {
    rect(g, 0x707064, x, 359, 38, 2, 0.55);
    rect(g, 0x33373a, x + 6, 359, 6, 1, 0.75);
  }
  for (const x of [180, 550, 960, 1220]) {
    for (const y of [292, 423]) {
      rect(g, 0x222728, x, y, 18, 5);
      for (let i = 2; i < 17; i += 3) rect(g, 0x505652, x + i, y + 1, 1, 3);
    }
  }
  // Worn crosswalk beside the central service alley.
  for (let y = 302; y < 425; y += 14) {
    rect(g, 0x747772, 534, y, 28, 5, 0.5);
    rect(g, 0x33373a, 547, y, 3, 2, 0.8);
  }
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(noise(i * 173) * (width - 20));
    const y = road.y + 10 + Math.floor(noise(i * 331 + 42) * (road.height - 20));
    rect(g, i % 3 === 0 ? 0x404546 : 0x292e31, x, y, 3 + i % 11, 1 + i % 2, 0.47);
  }
  for (const [x, y] of [[190, 335], [478, 389], [760, 312], [1020, 377], [112, 454], [653, 263]]) {
    g.lineStyle(1, 0x212827, 0.8).beginPath().moveTo(x, y)
      .lineTo(x + 8, y + 4).lineTo(x + 12, y + 2).lineTo(x + 20, y + 11).strokePath();
    g.lineBetween(x + 12, y + 2, x + 16, y - 5);
  }
}

function paintBuilding(g: Graphics, building: Building): void {
  const { x, y, width: w, height: h, facing, roof } = building;
  const front = facing === 'south' ? y + h - 17 : y;
  const roofY = facing === 'north' ? y + 17 : y;
  const roofH = h - 17;
  rect(g, 0x151e20, x + 4, y + 4, w, h, 0.48);
  rect(g, 0x161f23, x, y, w, h);
  rect(g, 0x3b484e, x + 3, roofY + 3, w - 6, roofH - 6);
  rect(g, 0x46565d, x + 3, roofY + 3, w - 6, 3);
  rect(g, 0x4c5b61, x + 3, roofY + 3, 3, roofH - 6);
  rect(g, 0x28363c, x + 7, roofY + 7, w - 14, roofH - 14);
  rect(g, roof === 'patched' ? 0x303d42 : 0x344249, x + 10, roofY + 10, w - 20, roofH - 20);
  if (roof === 'ribbed') {
    for (let i = 14; i < w - 14; i += 9) {
      rect(g, 0x28363d, x + i, roofY + 11, 2, roofH - 22);
      rect(g, 0x425159, x + i + 2, roofY + 11, 1, roofH - 22);
    }
  } else {
    for (let j = 16; j < roofH - 10; j += 31) {
      rect(g, 0x26343a, x + 10, roofY + j, w - 20, 1, 0.75);
    }
    // HVAC housing, vent stack, and weathered roofing repairs.
    rect(g, 0x202c30, x + 29, roofY + 31, 40, 28);
    rect(g, 0x4d5a5d, x + 30, roofY + 30, 37, 24);
    rect(g, 0x344246, x + 34, roofY + 34, 29, 16);
    for (let i = 0; i < 5; i++) rect(g, 0x647073, x + 37 + i * 5, roofY + 37, 2, 10);
    rect(g, 0x242f33, x + w - 48, roofY + 34, 16, 18);
    rect(g, 0x566368, x + w - 47, roofY + 34, 13, 13);
    rect(g, 0x2a3639, x + w - 43, roofY + 38, 5, 5);
    if (roof === 'patched') {
      rect(g, 0x444c4b, x + 83, roofY + 70, 54, 40);
      rect(g, 0x222e32, x + 87, roofY + 75, 44, 3, 0.6);
    }
  }
  // Surface wear, tar repairs and rust around rooftop equipment.
  for (let i = 0; i < Math.floor(w * h / 330); i++) {
    const rx = x + 12 + Math.floor(noise(i * 173 + x) * (w - 28));
    const ry = roofY + 10 + Math.floor(noise(i * 251 + y) * (roofH - 22));
    rect(g, i % 3 === 0 ? 0x62706e : 0x17292e, rx, ry, 2 + i % 5, 1 + i % 2, 0.26);
  }
  rect(g, 0x1b292e, x + w - 36, roofY + roofH - 35, 20, 17);
  rect(g, 0x565d58, x + w - 37, roofY + roofH - 36, 17, 13);
  for (let i = 0; i < 5; i++) rect(g, 0x303d3d, x + w - 35 + i * 3, roofY + roofH - 34, 1, 8);
  // Dark street-facing wall with boarded windows and recessed entry.
  rect(g, 0x28353a, x + 2, front + 1, w - 4, 16);
  rect(g, 0x4a575a, x + 2, front + 1, w - 4, 2);
  for (let i = 18; i < w - 29; i += 34) {
    rect(g, 0x121c20, x + i, front + 5, 22, 9);
    if ((i + x) % 3 === 0) {
      rect(g, 0x4e5146, x + i + 2, front + 7, 18, 2);
      rect(g, 0x383e38, x + i + 2, front + 11, 18, 2);
    } else {
      rect(g, 0x526169, x + i + 1, front + 6, 19, 1, 0.7);
      rect(g, 0x344950, x + i + 9, front + 6, 1, 6);
      g.lineStyle(1, 0x657273, 0.6).lineBetween(x + i + 2, front + 7, x + i + 8, front + 12);
    }
  }
  const door = x + Math.floor(w / 2) - 11;
  rect(g, 0x131d20, door - 2, front + 3, 26, 14);
  rect(g, 0x4e5653, door + 1, front + 4, 20, 12);
  rect(g, 0x283435, door + 4, front + 5, 14, 10);
  rect(g, 0x72766c, door + 15, front + 10, 2, 2);
  // Small threshold remains inside the footprint.
  rect(g, 0x6a716b, door - 3, front + 15, 28, 2);
  if (building.sign) {
    // A worn signboard above the entry.
    rect(g, 0x202a2b, x + w / 2 - 42, facing === 'south' ? front - 12 : front + 18, 84, 10);
    rect(g, 0x515b57, x + w / 2 - 42, facing === 'south' ? front - 12 : front + 18, 84, 1);
  }
}

function paintProp(g: Graphics, prop: StreetObstacle): void {
  const { x, y, width: w, height: h, kind, id } = prop;
  if (kind === 'car' || kind === 'van') {
    const shell = kind === 'van' ? 0x60645c : id === 'west-car' ? 0x545c5a : 0x595050;
    rect(g, 0x151d20, x + 3, y + 3, w, h, 0.65);
    rect(g, 0x171e20, x + 8, y, 14, 5);
    rect(g, 0x171e20, x + w - 22, y, 14, 5);
    rect(g, 0x171e20, x + 8, y + h - 5, 14, 5);
    rect(g, 0x171e20, x + w - 22, y + h - 5, 14, 5);
    rect(g, 0x222b2d, x, y + 6, w, h - 12);
    rect(g, shell, x + 2, y + 3, w - 4, h - 6);
    rect(g, 0x777b71, x + 5, y + 3, w - 10, 1, 0.7);
    rect(g, 0x233239, x + 17, y + 5, 13, h - 10);
    rect(g, 0x43565c, x + 18, y + 6, 2, h - 12);
    rect(g, shell, x + 31, y + 4, w - 49, h - 8);
    rect(g, 0x323d40, x + w - 17, y + 5, 10, h - 10);
    rect(g, 0x62685f, x + 33, y + 6, w - 52, 1);
    rect(g, 0x909188, x + 2, y + 7, 3, 5);
    rect(g, 0x909188, x + 2, y + h - 12, 3, 5);
    rect(g, 0x7e514d, x + w - 5, y + 7, 3, 5);
    rect(g, 0x7e514d, x + w - 5, y + h - 12, 3, 5);
    rect(g, 0x89715b, x + 10, y + 4, 6, 2, 0.8);
    rect(g, 0x222a2c, x + 23, y + 9, 1, 9);
    rect(g, 0x9a8b76, x + w - 26, y + h - 5, 9, 1, 0.45);
    rect(g, 0x353b39, x + 32, y + 9, w - 50, 1, 0.65);
    rect(g, 0x6c5347, x + 6, y + h - 6, 8, 2, 0.8);
    g.lineStyle(1, 0x708084, 0.5).lineBetween(x + 20, y + 7, x + 28, y + h - 7);
  } else if (kind === 'rubble') {
    rect(g, 0x313938, x, y, w, h);
    for (let i = 0; i < 6; i++) {
      const cx = x + 1 + i % 3 * Math.floor(w / 3);
      const cy = y + 2 + Math.floor(i / 3) * 8;
      rect(g, i % 2 ? 0x656760 : 0x4c5551, cx, cy, Math.floor(w / 3) - 2, 7);
      rect(g, 0x88877b, cx, cy, Math.floor(w / 3) - 2, 1, 0.75);
    }
    g.lineStyle(1, 0x83705c).lineBetween(x + 3, y + h - 2, x + w - 4, y + 2);
  } else if (kind === 'lamp') {
    rect(g, 0x272f2d, x, y, w, h);
    rect(g, 0x626963, x + 1, y + 1, w - 2, h - 2);
    rect(g, 0x222e30, x + 4, y + 2, 3, 6);
    // Pole and unlit fixture project away from the pedestrian route.
    const north = y < STREET_LAYOUT.road.y;
    const end = north ? y - 20 : y + 25;
    g.lineStyle(2, 0x222d30).lineBetween(x + 5, y + 5, x + 5, end);
    rect(g, 0x536066, x + 4, Math.min(y + 4, end), 1, Math.abs(end - y - 4));
    rect(g, 0x303c41, x + 2, end - 2, 13, 4);
    rect(g, 0x777b70, x + 9, end - 1, 5, 2);
  }
}

function paintDetail(g: Graphics): void {
  // Low, non-solid weeds and litter occupy mainly curbs and rear yards.
  for (let i = 0; i < 125; i++) {
    const x = 8 + Math.floor(noise(i * 193 + 7) * (WORLD_CONFIG.width - 16));
    const y = [18, 226, 285, 434, 490, 697][i % 6] + i % 4;
    rect(g, 0x394940, x, y, 6, 2);
    rect(g, 0x52604a, x + 2, y - 3, 2, 5);
    rect(g, 0x475744, x + 5, y - 1, 1, 3);
  }
  // Evacuation stencil, discarded paper and baggage: purely decorative.
  for (const x of [168, 686, 1002]) {
    rect(g, 0x8a8870, x, 274, 17, 2, 0.46);
    g.fillStyle(0x8a8870, 0.46).fillTriangle(x + 19, 275, x + 12, 270, x + 12, 280);
    rect(g, 0x353d3b, x + 2, 274, 3, 2);
  }
  for (const [x, y] of [[211, 261], [604, 456], [982, 270]]) {
    rect(g, 0x252d2c, x, y, 9, 6);
    rect(g, 0x6d6853, x + 1, y + 1, 7, 4);
    rect(g, 0x9a9278, x + 3, y, 3, 1);
  }
  for (const [x, y] of [[220, 263], [319, 416], [499, 249], [694, 464], [785, 290], [952, 274], [1010, 450], [1207, 358]]) {
    rect(g, 0x777970, x, y, 5, 3);
    rect(g, 0x4d5551, x + 4, y + 3, 3, 2);
    rect(g, 0x222b2b, x + 8, y - 2, 2, 2);
  }
  g.lineStyle(2, 0x161f21).strokeRect(1, 1, WORLD_CONFIG.width - 2, WORLD_CONFIG.height - 2);
}

/** Bake the original procedural blockout once per game. Scene re-entry owns
 * only the image and fresh physics bodies; the texture is reused. */
export function createStreetEnvironment(scene: Scene): void {
  if (!scene.textures.exists(TEXTURE_KEY)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    paintGround(g);
    paintDetail(g);
    for (const building of STREET_LAYOUT.buildings) paintBuilding(g, building);
    for (const prop of STREET_LAYOUT.props) paintProp(g, prop);
    g.generateTexture(TEXTURE_KEY, WORLD_CONFIG.width, WORLD_CONFIG.height);
    g.destroy();
  }
  scene.add.image(0, 0, TEXTURE_KEY).setOrigin(0);
  for (const building of STREET_LAYOUT.buildings) {
    if (!building.sign) continue;
    const y = building.facing === 'south' ? building.y + building.height - 24 : building.y + 23;
    scene.add.text(building.x + building.width / 2, y, building.sign, {
      fontFamily: 'monospace', fontSize: '7px', color: '#89948c',
    }).setOrigin(0.5);
  }
}
