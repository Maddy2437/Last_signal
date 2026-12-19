/** Day 3 test arena dimensions and tunable movement values, in world pixels. */
export const WORLD_CONFIG = {
  width: 1280,
  height: 720,
  spawn: { x: 640, y: 360 },
  player: {
    textureSize: 24,
    bodySize: 24,
    walkSpeed: 112,
    sprintSpeed: 176,
  },
  camera: {
    lerp: 0.16,
  },
} as const;
