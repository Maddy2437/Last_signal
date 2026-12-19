/** Independence from Phaser keyboard objects lets other input sources be added later. */
export interface MovementState {
  readonly x: number;
  readonly y: number;
  readonly sprint: boolean;
}

export interface MovementInput {
  read(): MovementState;
}
