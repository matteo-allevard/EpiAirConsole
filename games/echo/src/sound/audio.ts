import type { SoundSpec } from "@byoc/protocol";

/**
 * Sound recipes for ECHO. No AudioContext here: `main.ts` sends the recipe to each player's
 * phone through `game.feedback(...)`, so every player hears its own sounds in its own
 * headphones (E7-06bis).
 */
const SPECS: Record<string, SoundSpec> = {
  growl: { waveform: "sawtooth", frequency: 180, frequencyEnd: 120, durationMs: 400 },
  ping: { waveform: "sine", frequency: 1500, frequencyEnd: 1400, durationMs: 50 },
  echo_prey: { waveform: "triangle", frequency: 750, frequencyEnd: 700, durationMs: 300 },
  echo_predator: { waveform: "sawtooth", frequency: 180, frequencyEnd: 90, durationMs: 600 },
  whisper: { waveform: "sine", frequency: 500, frequencyEnd: 400, durationMs: 300 },
  damage: { waveform: "square", frequency: 350, frequencyEnd: 150, durationMs: 250 },
  wall: { waveform: "square", frequency: 90, frequencyEnd: 60, durationMs: 100 },
  objective: {
    waveform: "sine",
    frequency: 2400,
    frequencyEnd: 2200,
    durationMs: 500,
    harmonic: 1.5,
  },
  prey_ping: { waveform: "sine", frequency: 2400, frequencyEnd: 2000, durationMs: 60 },
  predator_ping: { waveform: "sawtooth", frequency: 400, frequencyEnd: 350, durationMs: 100 },
  alarm: { waveform: "sawtooth", frequency: 400, frequencyEnd: 200, durationMs: 200 },
};

/** Returns the synthesis recipe for a sound id, or null when the id is unknown. */
export function soundSpecOf(id: string): SoundSpec | null {
  return SPECS[id] ?? null;
}
