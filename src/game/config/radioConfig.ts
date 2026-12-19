/** Fictional receiver frequencies, represented in integer tenths of MHz. */
export interface RadioTransmission {
  readonly id: string;
  readonly frequencyTick: number;
  readonly title: string;
  readonly chunks: readonly { readonly text: string; readonly durationMs: number }[];
}

export interface RadioConfig {
  readonly minimumTick: number;
  readonly maximumTick: number;
  readonly initialTick: number;
  readonly stepTicks: number;
  readonly strongRangeTicks: number;
  readonly lockRangeTicks: number;
  readonly detectionRangeTicks: number;
  readonly transmissions: readonly RadioTransmission[];
}

export const RADIO_POSITION = { x: 1128, y: 164 } as const;

export const RADIO_CONFIG = {
  minimumTick: 800,
  maximumTick: 1080,
  initialTick: 900,
  stepTicks: 1,
  strongRangeTicks: 5,
  lockRangeTicks: 1,
  detectionRangeTicks: 25,
  transmissions: [{
    id: 'silence-emergency-001',
    frequencyTick: 967,
    title: 'Unknown Emergency Transmission',
    chunks: [
      { text: 'Is anyone receiving this transmission?', durationMs: 3500 },
      { text: 'This is an emergency broadcast from the northern evacuation zone.', durationMs: 5500 },
      { text: 'The evacuation route is no longer secure.', durationMs: 4000 },
      { text: 'We have lost contact with the remaining stations.', durationMs: 4500 },
      { text: 'If anyone can hear this... do not come looking for us.', durationMs: 5000 },
      { text: 'They are listening.', durationMs: 3000 },
      { text: 'Repeat. Do not attempt to reach the evacuation zone.', durationMs: 5000 },
      { text: 'End transmission.', durationMs: 3000 },
    ],
  }],
} as const satisfies RadioConfig;
