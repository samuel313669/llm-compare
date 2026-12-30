/** @typedef {'night' | 'dawn' | 'day' | 'dusk'} SkyPhase */

/** @param {number} hour 0–23 @returns {SkyPhase} */
export function skyPhaseForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 6 && h < 8) return 'dawn';
  if (h >= 8 && h < 18) return 'day';
  if (h >= 18 && h < 20) return 'dusk';
  return 'night';
}

/**
 * CSS linear-gradient for card sky backdrop.
 * @param {number} hour
 * @param {boolean} lightTheme
 */
export function skyGradientForHour(hour, lightTheme = false) {
  const phase = skyPhaseForHour(hour);
  if (lightTheme) {
    const map = {
      night: 'linear-gradient(160deg, #e8ecf4 0%, #d4dae8 45%, #c5cdd9 100%)',
      dawn: 'linear-gradient(160deg, #ffe8d6 0%, #ffd4c4 40%, #b8d4f0 100%)',
      day: 'linear-gradient(160deg, #dceeff 0%, #c9e4ff 50%, #e8f4ff 100%)',
      dusk: 'linear-gradient(160deg, #ffd8c2 0%, #c9b8e8 45%, #8ba4c9 100%)',
    };
    return map[phase];
  }
  const map = {
    night: 'linear-gradient(160deg, #0c1222 0%, #12182a 40%, #1a1f35 100%)',
    dawn: 'linear-gradient(160deg, #2a1f3d 0%, #4a3558 35%, #6b5a7a 100%)',
    day: 'linear-gradient(160deg, #1a3a5c 0%, #2d5a7b 45%, #3d6d8f 100%)',
    dusk: 'linear-gradient(160deg, #3d2a4a 0%, #5c3d52 40%, #2a2840 100%)',
  };
  return map[phase];
}