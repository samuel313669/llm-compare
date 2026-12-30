/** Shared game constants (Node + browser). */
export const LANE_COUNT = 4;
export const LANE_KEYS = ['d', 'f', 'j', 'k'];
export const LANE_LABELS = ['D', 'F', 'J', 'K'];

export const JUDGE_WINDOWS = {
  PERFECT: 45,
  GREAT: 90,
  GOOD: 135,
};

export const SCROLL_SPEED_MIN = 1.0;
export const SCROLL_SPEED_MAX = 2.5;
export const OFFSET_MIN = -100;
export const OFFSET_MAX = 100;

/** Distance from spawn (top) to hit line in abstract units; speed scales travel time. */
export const FALL_DISTANCE = 1.0;

/** Base seconds for a note to travel FALL_DISTANCE at scroll speed 1.0 */
export const BASE_FALL_SECONDS = 1.8;

export const SONGS = [
  {
    id: 'starlight',
    title: '星光小步舞',
    subtitle: '欢乐颂电音变奏',
    level: 1,
    bpm: 110,
    duration: 48,
  },
  {
    id: 'canon',
    title: '卡农',
    subtitle: 'Canon in D 霓虹钢琴版',
    level: 2,
    bpm: 128,
    duration: 56,
  },
  {
    id: 'cyber',
    title: '赛博脉冲',
    subtitle: 'Cyber Overdrive',
    level: 3,
    bpm: 152,
    duration: 52,
  },
];