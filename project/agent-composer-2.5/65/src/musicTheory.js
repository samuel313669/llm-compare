/** MIDI note helpers for procedural charts. */
const A4 = 69;

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - A4) / 12);
}

/** Lane 0–3 maps to scale degrees in a 4-note pattern (for key feedback). */
export const LANE_MIDI_OFFSET = [0, 2, 4, 7];

export function laneToMidi(baseMidi, lane) {
  return baseMidi + LANE_MIDI_OFFSET[lane % 4];
}