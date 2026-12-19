import { WORLD_CONFIG } from "./worldConfig";

/** World-space rectangles are shared by the blockout renderer and Arcade bodies. */
export interface WorldRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StreetObstacle extends WorldRect {
  readonly id: string;
  readonly kind: 'building' | 'car' | 'van' | 'rubble' | 'lamp';
}

interface Building extends StreetObstacle {
  readonly kind: 'building';
  readonly facing: 'north' | 'south';
  readonly roof: 'flat' | 'ribbed' | 'patched';
  readonly sign?: string;
}

export const STREET_LAYOUT = {
  road: { x: 0, y: 288, width: WORLD_CONFIG.width, height: 144 },
  sidewalks: [
    { x: 0, y: 232, width: WORLD_CONFIG.width, height: 56 },
    { x: 0, y: 432, width: WORLD_CONFIG.width, height: 56 },
  ],
  buildings: [
    { id: 'clinic', kind: 'building', x: 64, y: 54, width: 218, height: 170, facing: 'south', roof: 'flat', sign: 'CLINIC' },
    { id: 'market', kind: 'building', x: 326, y: 44, width: 188, height: 180, facing: 'south', roof: 'patched', sign: 'MARKET' },
    { id: 'north-residence', kind: 'building', x: 590, y: 42, width: 220, height: 182, facing: 'south', roof: 'flat' },
    { id: 'garage', kind: 'building', x: 870, y: 58, width: 300, height: 166, facing: 'south', roof: 'ribbed', sign: 'AUTO SERVICE' },
    { id: 'south-residence', kind: 'building', x: 72, y: 496, width: 234, height: 170, facing: 'north', roof: 'patched' },
    { id: 'diner', kind: 'building', x: 360, y: 496, width: 204, height: 168, facing: 'north', roof: 'flat', sign: 'DINER' },
    { id: 'service', kind: 'building', x: 642, y: 496, width: 230, height: 176, facing: 'north', roof: 'ribbed' },
    { id: 'storage', kind: 'building', x: 930, y: 496, width: 260, height: 172, facing: 'north', roof: 'patched' },
  ] satisfies Building[],
  props: [
    { id: 'west-car', kind: 'car', x: 392, y: 300, width: 76, height: 30 },
    { id: 'east-car', kind: 'car', x: 830, y: 388, width: 78, height: 32 },
    { id: 'east-van', kind: 'van', x: 1100, y: 300, width: 84, height: 32 },
    { id: 'north-rubble', kind: 'rubble', x: 288, y: 250, width: 28, height: 22 },
    { id: 'south-rubble', kind: 'rubble', x: 520, y: 462, width: 36, height: 20 },
    { id: 'east-rubble', kind: 'rubble', x: 898, y: 466, width: 28, height: 22 },
    ...[108, 478, 840, 1140].map((x, i) => ({ id: 'north-lamp-' + i, kind: 'lamp' as const, x, y: 236, width: 10, height: 10 })),
    ...[128, 386, 740, 1120].map((x, i) => ({ id: 'south-lamp-' + i, kind: 'lamp' as const, x, y: 476, width: 10, height: 10 })),
  ] satisfies StreetObstacle[],
} as const;

export const STREET_OBSTACLES: readonly StreetObstacle[] = [
  ...STREET_LAYOUT.buildings,
  ...STREET_LAYOUT.props,
];
