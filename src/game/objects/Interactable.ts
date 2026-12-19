export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

export interface InteractionResult {
  readonly status: 'success' | 'blocked';
  readonly message: string;
}

/** World objects expose eligibility, position, prompt and an action; no pickup-specific API. */
export interface Interactable extends WorldPoint {
  readonly id: string;
  readonly available: boolean;
  readonly prompt: string;
  interact(): InteractionResult;
}
