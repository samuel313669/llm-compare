// ============================================================================
// Handcrafted Tournament-Grade Staunton Vector SVG Chess Pieces
// Pure Vanilla JS, Zero Dependencies, Zero Unicode Chess Emojis, Zero SVG IDs.
// Clone-safe and high-contrast on both light wood/cream and dark walnut/green.
// ============================================================================

const PIECE_NAMES_ZH = Object.freeze({
  K: '王',
  Q: '后',
  R: '车',
  B: '象',
  N: '马',
  P: '兵',
});

const CHESS_PIECES_SVG = (() => {
  // Warm pearl ivory palette for White pieces
  const W_FILL = '#fffdf8';
  const W_SHADE = '#e4d8c3';
  const W_HIGHLIGHT = '#ffffff';
  const W_STROKE = '#1b1c1f';

  // Deep turned-ebony obsidian palette for Black pieces
  const B_FILL = '#222428';
  const B_SHEEN = '#434852';
  const B_STROKE = '#111214';
  const B_DETAIL = '#ece7dc';

  function wrapSvg(body) {
    return (
      '<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" class="chess-piece-svg" aria-hidden="true">' +
      body +
      '</svg>'
    );
  }

  // --------------------------------------------------------------------------
  // KING (Cross finial, central lotus, twin-arch crown, 3-band curved base)
  // --------------------------------------------------------------------------
  const wK = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Cross finial
      `<path d="M 22.5 11.6 L 22.5 5.6 M 19.6 8.2 L 25.4 8.2" stroke-width="1.75"/>` +
      // Central crown lotus
      `<path d="M 22.5 24.2 C 22.5 24.2 26.8 17.5 25.4 14.2 C 25.4 14.2 24.4 11.6 22.5 11.6 C 20.6 11.6 19.6 14.2 19.6 14.2 C 18.2 17.5 22.5 24.2 22.5 24.2 Z" fill="${W_FILL}"/>` +
      `<path d="M 22.5 23.6 C 22.5 23.6 26.0 17.5 24.8 14.5 C 24.4 13.4 23.6 12.2 22.5 12.2 L 22.5 23.6 Z" fill="${W_SHADE}" opacity="0.52" stroke="none"/>` +
      // Twin-arch crown & pedestal silhouette
      `<path d="M 11.5 37.0 C 17.0 40.4 28.0 40.4 33.5 37.0 L 33.5 30.0 C 33.5 30.0 39.5 25.5 37.5 19.5 C 36.3 15.9 29.0 14.8 25.0 19.5 L 22.5 23.8 L 20.0 19.5 C 16.0 14.8 8.7 15.9 7.5 19.5 C 5.5 25.5 11.5 30.0 11.5 30.0 Z" fill="${W_FILL}"/>` +
      // Subtle sculpted shading on right lobe & pedestal
      `<path d="M 25.5 28.5 L 33.0 29.8 C 33.0 29.8 38.6 25.4 36.8 19.8 C 35.8 16.8 31.2 15.8 27.5 18.2 C 31.5 17.5 34.2 19.8 33.8 23.6 C 33.4 26.2 30.2 28.2 25.5 28.5 Z" fill="${W_SHADE}" opacity="0.6" stroke="none"/>` +
      `<path d="M 26.8 28.3 C 29.5 28.6 31.8 29.3 33.0 30.0 L 33.0 36.8 C 31.0 38.0 28.8 38.8 26.5 39.1 Z" fill="${W_SHADE}" opacity="0.55" stroke="none"/>` +
      // Left specular sheen
      `<path d="M 11.8 27.5 C 8.6 24.4 8.2 20.6 10.2 18.4 C 11.6 17.0 13.6 17.0 14.8 17.6 C 11.8 18.4 10.6 21.0 11.4 24.2 C 11.7 25.5 12.2 26.6 11.8 27.5 Z" fill="${W_HIGHLIGHT}" opacity="0.75" stroke="none"/>` +
      // Re-stroke outer crown edge crisply over shading + center seam + 3 base bands
      `<path d="M 11.5 37.0 C 17.0 40.4 28.0 40.4 33.5 37.0 L 33.5 30.0 C 33.5 30.0 39.5 25.5 37.5 19.5 C 36.3 15.9 29.0 14.8 25.0 19.5 L 22.5 23.8 L 20.0 19.5 C 16.0 14.8 8.7 15.9 7.5 19.5 C 5.5 25.5 11.5 30.0 11.5 30.0 Z"/>` +
      `<path d="M 22.5 23.8 L 22.5 28.0"/>` +
      `<path d="M 11.5 30.0 C 17.0 27.2 28.0 27.2 33.5 30.0" stroke-width="1.35"/>` +
      `<path d="M 11.5 33.5 C 17.0 30.7 28.0 30.7 33.5 33.5" stroke-width="1.35"/>` +
      `<path d="M 11.5 37.0 C 17.0 34.2 28.0 34.2 33.5 37.0" stroke-width="1.35"/>` +
    `</g>`
  );

  const bK = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Cross finial with delicate pale bevel core for dark-square visibility
      `<path d="M 22.5 11.6 L 22.5 5.6 M 19.6 8.2 L 25.4 8.2" stroke="${B_STROKE}" stroke-width="2.2"/>` +
      `<path d="M 22.5 11.0 L 22.5 6.2 M 20.2 8.2 L 24.8 8.2" stroke="${B_DETAIL}" stroke-width="0.65" opacity="0.65"/>` +
      // Central crown lotus
      `<path d="M 22.5 24.2 C 22.5 24.2 26.8 17.5 25.4 14.2 C 25.4 14.2 24.4 11.6 22.5 11.6 C 20.6 11.6 19.6 14.2 19.6 14.2 C 18.2 17.5 22.5 24.2 22.5 24.2 Z" fill="${B_FILL}"/>` +
      // Twin-arch crown & pedestal silhouette
      `<path d="M 11.5 37.0 C 17.0 40.4 28.0 40.4 33.5 37.0 L 33.5 30.0 C 33.5 30.0 39.5 25.5 37.5 19.5 C 36.3 15.9 29.0 14.8 25.0 19.5 L 22.5 23.8 L 20.0 19.5 C 16.0 14.8 8.7 15.9 7.5 19.5 C 5.5 25.5 11.5 30.0 11.5 30.0 Z" fill="${B_FILL}"/>` +
      // Subtle sculpted ebony sheen on left flank
      `<path d="M 12.2 28.2 C 8.4 24.8 8.2 20.4 10.4 18.2 C 11.6 17.0 13.4 16.8 14.8 17.5 C 11.6 18.2 10.2 21.0 11.2 24.5 C 11.6 26.0 12.3 27.2 12.2 28.2 Z" fill="${B_SHEEN}" opacity="0.6" stroke="none"/>` +
      // Crisp pale-ivory inner tournament lines
      `<path d="M 22.5 22.6 L 22.5 14.2" stroke="${B_DETAIL}" stroke-width="1.15" opacity="0.88"/>` +
      `<path d="M 12.8 28.5 C 9.2 24.8 9.2 19.8 12.6 18.4 C 16.2 17.0 19.6 20.5 21.4 24.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 32.2 28.5 C 35.8 24.8 35.8 19.8 32.4 18.4 C 28.8 17.0 25.4 20.5 23.6 24.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.3 30.0 C 17.4 27.4 27.6 27.4 32.7 30.0" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.3 33.5 C 17.4 30.9 27.6 30.9 32.7 33.5" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.3 37.0 C 17.4 34.4 27.6 34.4 32.7 37.0" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
    `</g>`
  );

  // --------------------------------------------------------------------------
  // QUEEN (5-pointed coronet with 5 pearls, sculpted collar & flared base)
  // --------------------------------------------------------------------------
  const QUEEN_CROWN =
    'M 9.5 26.5 L 7.2 13.8 L 13.6 23.4 L 14.5 10.2 L 19.2 22.8 L 22.5 8.6 ' +
    'L 25.8 22.8 L 30.5 10.2 L 31.4 23.4 L 37.8 13.8 L 35.5 26.5 ' +
    'C 27.5 24.6 17.5 24.6 9.5 26.5 Z';

  const QUEEN_BASE =
    'M 9.5 26.5 C 9.5 28.4 11.0 29.4 11.5 31.4 C 12.4 32.8 12.4 33.6 11.7 35.0 ' +
    'C 10.5 36.2 10.8 37.4 11.5 38.0 C 18.0 40.4 27.0 40.4 33.5 38.0 ' +
    'C 34.2 37.4 34.5 36.2 33.3 35.0 C 32.6 33.6 32.6 32.8 33.5 31.4 ' +
    'C 34.0 29.4 35.5 28.4 35.5 26.5 C 27.5 24.6 17.5 24.6 9.5 26.5 Z';

  const wQ = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // 5-pointed crown body
      `<path d="${QUEEN_CROWN}" fill="${W_FILL}"/>` +
      // Warm shading on right half of crown
      `<path d="M 22.5 10.5 L 25.6 23.4 L 30.3 11.6 L 31.2 24.0 L 37.1 15.0 L 34.9 26.0 C 30.5 25.0 26.5 24.8 22.5 24.8 Z" fill="${W_SHADE}" opacity="0.52" stroke="none"/>` +
      `<path d="${QUEEN_CROWN}"/>` +
      // Pedestal & flared base
      `<path d="${QUEEN_BASE}" fill="${W_FILL}"/>` +
      // Pedestal shading
      `<path d="M 26.5 25.5 C 29.8 25.7 32.8 26.0 34.9 26.6 C 34.7 28.4 33.4 29.4 32.9 31.4 C 32.0 32.8 32.0 33.6 32.7 35.0 C 33.8 36.2 33.5 37.2 32.9 37.8 C 30.8 38.6 28.5 39.2 26.2 39.4 Z" fill="${W_SHADE}" opacity="0.56" stroke="none"/>` +
      `<path d="${QUEEN_BASE}"/>` +
      // Collar rings
      `<path d="M 11.5 31.4 C 17.5 29.6 27.5 29.6 33.5 31.4" stroke-width="1.35"/>` +
      `<path d="M 11.7 35.0 C 17.5 33.2 27.5 33.2 33.3 35.0" stroke-width="1.35"/>` +
      `<path d="M 11.5 38.0 C 17.5 36.2 27.5 36.2 33.5 38.0" stroke-width="1.35"/>` +
      // 5 coronet pearls
      `<circle cx="6.8" cy="12.8" r="1.9" fill="${W_FILL}"/>` +
      `<circle cx="14.2" cy="9.2" r="1.9" fill="${W_FILL}"/>` +
      `<circle cx="22.5" cy="7.5" r="2.0" fill="${W_FILL}"/>` +
      `<circle cx="30.8" cy="9.2" r="1.9" fill="${W_FILL}"/>` +
      `<circle cx="38.2" cy="12.8" r="1.9" fill="${W_FILL}"/>` +
    `</g>`
  );

  const bQ = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // 5-pointed crown body
      `<path d="${QUEEN_CROWN}" fill="${B_FILL}"/>` +
      // Subtle sculpted ebony highlight on left spikes
      `<path d="M 10.2 25.4 L 8.2 15.2 L 13.3 23.6 L 14.6 12.2 L 17.2 24.6 C 14.5 24.8 12.2 25.0 10.2 25.4 Z" fill="${B_SHEEN}" opacity="0.48" stroke="none"/>` +
      // Pedestal & flared base
      `<path d="${QUEEN_BASE}" fill="${B_FILL}"/>` +
      // Crisp pale-ivory collar rings & crown base detail
      `<path d="M 10.5 26.4 C 17.8 24.7 27.2 24.7 34.5 26.4" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.3 31.4 C 17.8 29.7 27.2 29.7 32.7 31.4" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.4 35.0 C 17.8 33.3 27.2 33.3 32.6 35.0" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.4 37.8 C 17.8 36.2 27.2 36.2 32.6 37.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      // 5 coronet pearls with tiny ivory glints for dark-square crispness
      `<circle cx="6.8" cy="12.8" r="1.9" fill="${B_FILL}"/>` +
      `<circle cx="14.2" cy="9.2" r="1.9" fill="${B_FILL}"/>` +
      `<circle cx="22.5" cy="7.5" r="2.0" fill="${B_FILL}"/>` +
      `<circle cx="30.8" cy="9.2" r="1.9" fill="${B_FILL}"/>` +
      `<circle cx="38.2" cy="12.8" r="1.9" fill="${B_FILL}"/>` +
      `<circle cx="6.3" cy="12.3" r="0.55" fill="${B_DETAIL}" opacity="0.82" stroke="none"/>` +
      `<circle cx="13.7" cy="8.7" r="0.55" fill="${B_DETAIL}" opacity="0.82" stroke="none"/>` +
      `<circle cx="22.0" cy="7.0" r="0.6" fill="${B_DETAIL}" opacity="0.85" stroke="none"/>` +
      `<circle cx="30.3" cy="8.7" r="0.55" fill="${B_DETAIL}" opacity="0.82" stroke="none"/>` +
      `<circle cx="37.7" cy="12.3" r="0.55" fill="${B_DETAIL}" opacity="0.82" stroke="none"/>` +
    `</g>`
  );

  // --------------------------------------------------------------------------
  // ROOK (Crenellated battlement turret, battered stone tower, stepped plinth)
  // --------------------------------------------------------------------------
  const ROOK_SILHOUETTE =
    'M 9.0 39.0 L 9.0 35.8 L 11.5 35.8 L 11.5 32.5 L 13.5 29.5 L 14.2 17.8 ' +
    'L 11.0 15.0 L 11.0 9.5 L 15.5 9.5 L 15.5 13.0 L 19.5 13.0 L 19.5 9.5 ' +
    'L 25.5 9.5 L 25.5 13.0 L 29.5 13.0 L 29.5 9.5 L 34.0 9.5 L 34.0 15.0 ' +
    'L 30.8 17.8 L 31.5 29.5 L 33.5 32.5 L 33.5 35.8 L 36.0 35.8 L 36.0 39.0 Z';

  const wR = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="${ROOK_SILHOUETTE}" fill="${W_FILL}"/>` +
      // Subtle right-side architectural shading
      `<path d="M 29.8 10.2 L 33.4 10.2 L 33.4 14.8 L 30.2 17.6 L 30.9 29.5 L 32.9 32.5 L 32.9 35.8 L 35.4 35.8 L 35.4 38.4 L 27.2 38.4 L 27.2 35.8 L 26.6 29.5 L 26.2 17.8 L 27.2 15.0 L 27.2 13.4 L 29.8 13.4 Z" fill="${W_SHADE}" opacity="0.58" stroke="none"/>` +
      // Crisp outer stroke + stone course horizontal dividers
      `<path d="${ROOK_SILHOUETTE}"/>` +
      `<path d="M 11.0 15.0 L 34.0 15.0" stroke-width="1.35"/>` +
      `<path d="M 14.2 17.8 L 30.8 17.8" stroke-width="1.35"/>` +
      `<path d="M 13.5 29.5 L 31.5 29.5" stroke-width="1.35"/>` +
      `<path d="M 11.5 32.5 L 33.5 32.5" stroke-width="1.35"/>` +
      `<path d="M 11.5 35.8 L 33.5 35.8" stroke-width="1.35"/>` +
    `</g>`
  );

  const bR = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="${ROOK_SILHOUETTE}" fill="${B_FILL}"/>` +
      // Subtle left-flank carved stone sheen
      `<path d="M 11.8 10.2 L 14.8 10.2 L 14.8 14.4 L 17.6 17.8 L 17.0 29.5 L 15.6 32.5 L 15.6 35.8 L 14.2 38.4 L 9.8 38.4 L 9.8 36.4 L 12.2 36.4 L 12.2 32.6 L 14.2 29.5 L 14.8 17.8 L 11.8 15.0 Z" fill="${B_SHEEN}" opacity="0.52" stroke="none"/>` +
      // Re-stroke outer boundary cleanly
      `<path d="${ROOK_SILHOUETTE}"/>` +
      // Crisp pale-ivory masonry course bands (inset slightly so caps stay inside outer stroke)
      `<path d="M 12.0 15.0 L 33.0 15.0" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 15.0 17.8 L 30.0 17.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 14.4 29.5 L 30.6 29.5" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.4 32.5 L 32.6 32.5" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.4 35.8 L 32.6 35.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
    `</g>`
  );

  // --------------------------------------------------------------------------
  // BISHOP (Finial ball, miter dome with Staunton cleft, collar & twin ribbons)
  // --------------------------------------------------------------------------
  const BISHOP_MITER =
    'M 15.0 25.6 C 12.2 21.6 13.4 13.6 22.5 10.2 ' +
    'C 25.0 11.1 26.4 11.9 27.4 12.9 L 22.5 17.7 L 24.0 19.2 L 29.8 15.6 ' +
    'C 31.8 18.6 32.0 22.6 30.0 25.6 C 27.2 27.0 17.8 27.0 15.0 25.6 Z';

  const BISHOP_COLLAR =
    'M 15.0 25.6 C 17.8 27.0 27.2 27.0 30.0 25.6 L 31.2 28.4 ' +
    'C 31.2 29.6 30.0 30.4 30.0 32.2 C 27.5 34.2 17.5 34.2 15.0 32.2 ' +
    'C 15.0 30.4 13.8 29.6 13.8 28.4 Z';

  const BISHOP_RIBBONS =
    'M 15.0 32.2 C 15.0 34.2 11.6 35.3 9.0 36.2 L 9.0 38.8 ' +
    'C 12.5 37.8 18.8 39.2 22.5 36.8 C 26.2 39.2 32.5 37.8 36.0 38.8 ' +
    'L 36.0 36.2 C 33.4 35.3 30.0 34.2 30.0 32.2 C 27.5 34.2 17.5 34.2 15.0 32.2 Z';

  const wB = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Sweeping twin-ribbon base
      `<path d="${BISHOP_RIBBONS}" fill="${W_FILL}"/>` +
      `<path d="M 24.5 33.6 C 27.2 33.4 29.0 32.8 29.8 32.4 C 30.0 34.4 33.2 35.5 35.5 36.4 L 35.5 38.2 C 32.2 37.3 26.5 38.6 22.8 36.4 Z" fill="${W_SHADE}" opacity="0.55" stroke="none"/>` +
      `<path d="${BISHOP_RIBBONS}"/>` +
      `<path d="M 13.5 36.4 C 17.2 35.8 20.4 35.3 22.5 34.1 C 24.6 35.3 27.8 35.8 31.5 36.4" stroke-width="1.25"/>` +
      // Collar & pedestal
      `<path d="${BISHOP_COLLAR}" fill="${W_FILL}"/>` +
      `<path d="M 25.8 26.5 C 27.6 26.3 29.0 26.0 29.8 25.8 L 30.8 28.4 C 30.8 29.6 29.6 30.4 29.6 32.1 C 28.2 33.1 26.8 33.6 25.2 33.8 Z" fill="${W_SHADE}" opacity="0.58" stroke="none"/>` +
      `<path d="${BISHOP_COLLAR}"/>` +
      `<path d="M 14.3 28.8 C 17.8 27.5 27.2 27.5 30.7 28.8" stroke-width="1.3"/>` +
      // Miter dome with diagonal Staunton cleft
      `<path d="${BISHOP_MITER}" fill="${W_FILL}"/>` +
      `<path d="M 29.4 16.4 C 31.2 19.2 31.2 22.6 29.6 25.2 C 27.6 26.1 25.4 26.4 23.6 26.4 C 26.8 23.8 27.8 20.6 26.2 18.2 Z" fill="${W_SHADE}" opacity="0.6" stroke="none"/>` +
      `<path d="M 16.8 23.8 C 14.4 20.4 15.2 15.4 20.8 11.8 C 17.4 15.0 16.4 19.8 18.2 23.6 Z" fill="${W_HIGHLIGHT}" opacity="0.75" stroke="none"/>` +
      `<path d="${BISHOP_MITER}"/>` +
      // Finial ball
      `<circle cx="22.5" cy="8.0" r="2.2" fill="${W_FILL}"/>` +
    `</g>`
  );

  const bB = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Sweeping twin-ribbon base
      `<path d="${BISHOP_RIBBONS}" fill="${B_FILL}"/>` +
      // Collar & pedestal
      `<path d="${BISHOP_COLLAR}" fill="${B_FILL}"/>` +
      // Miter dome with diagonal Staunton cleft
      `<path d="${BISHOP_MITER}" fill="${B_FILL}"/>` +
      // Subtle sculpted ebony sheen on left cheek of miter
      `<path d="M 16.6 24.0 C 13.8 20.5 14.8 14.8 21.0 11.4 C 17.2 14.8 16.2 20.0 18.2 24.0 Z" fill="${B_SHEEN}" opacity="0.6" stroke="none"/>` +
      // Finial ball with subtle pale glint
      `<circle cx="22.5" cy="8.0" r="2.2" fill="${B_FILL}"/>` +
      `<circle cx="21.9" cy="7.5" r="0.6" fill="${B_DETAIL}" opacity="0.78" stroke="none"/>` +
      // Crisp pale-ivory cleft accent, collar rings & ribbon wave
      `<path d="M 27.1 13.2 L 22.5 17.7 L 24.0 19.2 L 29.4 15.8" stroke="${B_DETAIL}" stroke-width="1.15"/>` +
      `<path d="M 15.8 25.8 C 18.2 27.0 26.8 27.0 29.2 25.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 14.8 28.8 C 18.0 27.6 27.0 27.6 30.2 28.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 15.8 32.2 C 18.2 34.0 26.8 34.0 29.2 32.2" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
      `<path d="M 12.2 36.6 C 16.6 35.8 20.2 35.5 22.5 34.3 C 24.8 35.5 28.4 35.8 32.8 36.6" stroke="${B_DETAIL}" stroke-width="1.2"/>` +
    `</g>`
  );

  // --------------------------------------------------------------------------
  // KNIGHT (Sculpted Staunton horse head, twin ears, almond eye, nostril & mane)
  // --------------------------------------------------------------------------
  const KNIGHT_FAR_EAR =
    'M 16.5 12.2 C 16.2 10.0 17.0 8.2 18.1 8.0 C 18.8 8.4 19.2 9.4 19.4 10.4 Z';

  const KNIGHT_BODY =
    'M 13.0 36.0 C 13.5 30.6 17.2 26.6 21.4 23.1 ' +
    'C 19.5 24.3 17.5 24.6 15.6 24.0 C 14.5 25.5 12.6 26.4 11.0 26.0 ' +
    'C 9.2 25.5 8.2 23.8 9.0 22.0 C 10.2 19.2 12.6 16.5 14.8 14.0 ' +
    'C 16.0 12.6 17.5 11.2 19.2 10.2 C 19.6 8.2 20.3 6.8 21.3 6.8 ' +
    'C 22.2 6.8 22.7 8.4 23.1 9.8 C 29.8 10.2 35.2 15.8 35.8 24.2 ' +
    'C 36.2 29.2 35.4 33.2 34.5 36.0 Z';

  const KNIGHT_PLINTH =
    'M 11.4 36.0 L 35.4 36.0 C 36.0 36.0 36.4 36.5 36.4 37.1 L 36.4 38.4 ' +
    'C 36.4 39.1 35.9 39.5 35.2 39.5 L 11.6 39.5 C 10.9 39.5 10.4 39.1 10.4 38.4 ' +
    'L 10.4 37.1 C 10.4 36.5 10.8 36.0 11.4 36.0 Z';

  const wN = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Far ear behind head
      `<path d="${KNIGHT_FAR_EAR}" fill="${W_SHADE}"/>` +
      // Sculpted horse head, neck & mane
      `<path d="${KNIGHT_BODY}" fill="${W_FILL}"/>` +
      // Warm mane & neck shading on right side
      `<path d="M 23.5 10.4 C 29.6 10.8 34.8 16.2 35.3 24.2 C 35.7 29.0 34.9 32.8 34.0 35.5 L 30.8 35.5 C 32.0 32.2 32.8 28.6 32.6 24.8 C 32.3 18.0 29.0 13.0 23.5 11.6 Z" fill="${W_SHADE}" opacity="0.72" stroke="none"/>` +
      `<path d="M 21.8 23.6 C 24.6 25.0 26.8 29.0 26.6 35.5 L 30.8 35.5 C 31.8 31.6 32.4 27.8 32.2 24.4 C 31.8 18.4 28.6 14.2 24.2 12.6 C 26.2 16.5 25.0 20.8 21.8 23.6 Z" fill="${W_SHADE}" opacity="0.32" stroke="none"/>` +
      // Re-stroke crisp horse silhouette
      `<path d="${KNIGHT_BODY}"/>` +
      // Plinth base
      `<path d="${KNIGHT_PLINTH}" fill="${W_FILL}"/>` +
      `<path d="M 28.0 36.6 L 35.4 36.6 C 35.7 36.6 35.8 36.9 35.8 37.2 L 35.8 38.4 C 35.8 38.8 35.5 38.9 35.1 38.9 L 28.0 38.9 Z" fill="${W_SHADE}" opacity="0.58" stroke="none"/>` +
      `<path d="${KNIGHT_PLINTH}"/>` +
      // Expressive eye, nostril, mouth, cheek & mane ridge
      `<path d="M 15.1 16.2 C 15.7 15.1 17.3 14.9 17.9 15.7 C 17.3 16.6 15.8 16.8 15.1 16.2 Z" fill="${W_STROKE}" stroke="none"/>` +
      `<circle cx="16.2" cy="15.7" r="0.45" fill="${W_HIGHLIGHT}" stroke="none"/>` +
      `<ellipse cx="11.0" cy="22.8" rx="0.72" ry="1.15" transform="rotate(30 11.0 22.8)" fill="${W_STROKE}" stroke="none"/>` +
      `<path d="M 11.2 25.5 C 12.2 25.1 13.0 24.6 13.7 23.9" stroke-width="1.15"/>` +
      `<path d="M 20.4 18.6 C 21.7 20.4 21.5 22.1 19.6 23.3" stroke-width="1.25"/>` +
      `<path d="M 24.2 11.6 C 29.6 12.9 32.8 18.0 33.1 25.0 C 33.2 29.0 32.4 32.4 31.5 35.2" stroke-width="1.25"/>` +
    `</g>`
  );

  const bN = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Far ear behind head
      `<path d="${KNIGHT_FAR_EAR}" fill="${B_FILL}"/>` +
      // Sculpted horse head, neck & mane
      `<path d="${KNIGHT_BODY}" fill="${B_FILL}"/>` +
      // Subtle sculpted ebony sheen along forehead & chest
      `<path d="M 10.0 22.2 C 11.2 19.4 13.5 16.6 15.8 14.2 C 17.0 12.9 18.2 11.8 19.5 11.0 C 17.2 13.8 14.2 17.8 12.2 21.6 C 11.4 23.0 10.2 23.2 10.0 22.2 Z" fill="${B_SHEEN}" opacity="0.58" stroke="none"/>` +
      // Plinth base
      `<path d="${KNIGHT_PLINTH}" fill="${B_FILL}"/>` +
      // Crisp pale-ivory anatomical highlights (eye, nostril, mouth, jaw, mane, chest, plinth)
      `<path d="M 15.1 16.2 C 15.7 15.1 17.3 14.9 17.9 15.7 C 17.3 16.6 15.8 16.8 15.1 16.2 Z" fill="${B_DETAIL}" stroke="none"/>` +
      `<circle cx="16.6" cy="15.8" r="0.52" fill="${B_STROKE}" stroke="none"/>` +
      `<ellipse cx="11.0" cy="22.8" rx="0.72" ry="1.15" transform="rotate(30 11.0 22.8)" fill="${B_DETAIL}" stroke="none"/>` +
      `<path d="M 11.4 25.2 C 12.4 24.8 13.2 24.3 13.9 23.6" stroke="${B_DETAIL}" stroke-width="1.05"/>` +
      `<path d="M 20.4 18.6 C 21.7 20.4 21.5 22.1 19.6 23.3" stroke="${B_DETAIL}" stroke-width="1.2"/>` +
      `<path d="M 20.6 10.6 C 20.8 9.2 21.1 8.4 21.5 8.1" stroke="${B_DETAIL}" stroke-width="1.0" opacity="0.82"/>` +
      `<path d="M 24.2 11.6 C 29.6 12.9 32.8 18.0 33.1 25.0 C 33.2 29.0 32.4 32.4 31.5 35.2" stroke="${B_DETAIL}" stroke-width="1.3"/>` +
      `<path d="M 14.6 34.8 C 15.3 30.3 18.4 26.8 22.3 23.7" stroke="${B_DETAIL}" stroke-width="1.15" opacity="0.88"/>` +
      `<path d="M 11.8 36.1 L 35.0 36.1" stroke="${B_DETAIL}" stroke-width="1.2"/>` +
    `</g>`
  );

  // --------------------------------------------------------------------------
  // PAWN (Classic spherical head, turned collar ring, flared bell base)
  // --------------------------------------------------------------------------
  const PAWN_COLLAR =
    'M 17.0 18.8 C 17.0 17.6 19.0 17.2 22.5 17.2 C 26.0 17.2 28.0 17.6 28.0 18.8 ' +
    'C 28.0 20.0 26.0 20.6 22.5 20.6 C 19.0 20.6 17.0 20.0 17.0 18.8 Z';

  const PAWN_BODY =
    'M 18.5 20.4 C 18.2 25.2 16.2 29.4 13.5 32.5 C 11.8 34.4 11.2 36.2 11.2 39.0 ' +
    'L 33.8 39.0 C 33.8 36.2 33.2 34.4 31.5 32.5 C 28.8 29.4 26.8 25.2 26.5 20.4 Z';

  const wP = wrapSvg(
    `<g fill="none" stroke="${W_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Bell body & flared base
      `<path d="${PAWN_BODY}" fill="${W_FILL}"/>` +
      `<path d="M 24.4 20.8 L 26.1 20.8 C 26.4 25.4 28.4 29.6 31.0 32.6 C 32.6 34.4 33.2 36.2 33.2 38.4 L 26.6 38.4 C 26.8 34.5 25.8 28.6 24.4 20.8 Z" fill="${W_SHADE}" opacity="0.58" stroke="none"/>` +
      `<path d="${PAWN_BODY}"/>` +
      `<path d="M 11.7 35.8 C 16.5 34.8 28.5 34.8 33.3 35.8" stroke-width="1.35"/>` +
      // Turned collar
      `<path d="${PAWN_COLLAR}" fill="${W_FILL}"/>` +
      // Spherical head with subtle crescent shade & glint
      `<circle cx="22.5" cy="13.5" r="4.3" fill="${W_FILL}"/>` +
      `<path d="M 23.6 9.8 C 25.8 10.6 26.8 13.0 25.8 15.2 C 25.0 16.8 23.2 17.5 21.4 17.2 C 23.4 16.6 24.6 15.0 24.6 13.0 C 24.6 11.6 24.2 10.5 23.6 9.8 Z" fill="${W_SHADE}" opacity="0.62" stroke="none"/>` +
      `<circle cx="21.0" cy="12.0" r="1.05" fill="${W_HIGHLIGHT}" opacity="0.85" stroke="none"/>` +
      `<circle cx="22.5" cy="13.5" r="4.3"/>` +
    `</g>`
  );

  const bP = wrapSvg(
    `<g fill="none" stroke="${B_STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
      // Bell body & flared base
      `<path d="${PAWN_BODY}" fill="${B_FILL}"/>` +
      // Subtle sculpted ebony flank sheen on left
      `<path d="M 19.2 21.2 C 18.9 25.8 16.8 29.8 14.1 32.8 C 12.6 34.5 12.0 36.2 12.0 38.2 L 15.4 38.2 C 15.4 35.5 16.2 33.4 17.6 31.2 C 19.4 28.4 20.2 25.0 20.4 21.2 Z" fill="${B_SHEEN}" opacity="0.52" stroke="none"/>` +
      `<path d="${PAWN_BODY}"/>` +
      // Turned collar
      `<path d="${PAWN_COLLAR}" fill="${B_FILL}"/>` +
      // Spherical head
      `<circle cx="22.5" cy="13.5" r="4.3" fill="${B_FILL}"/>` +
      // Crisp pale-ivory specular arc, collar groove & base molding ring
      `<path d="M 19.6 12.6 C 19.9 11.2 21.0 10.4 22.2 10.3" stroke="${B_DETAIL}" stroke-width="1.05" opacity="0.78"/>` +
      `<path d="M 18.0 19.3 C 20.2 20.1 24.8 20.1 27.0 19.3" stroke="${B_DETAIL}" stroke-width="1.2"/>` +
      `<path d="M 12.4 35.8 C 17.0 34.8 28.0 34.8 32.6 35.8" stroke="${B_DETAIL}" stroke-width="1.25"/>` +
    `</g>`
  );

  return Object.freeze({
    wK,
    wQ,
    wR,
    wB,
    wN,
    wP,
    bK,
    bQ,
    bR,
    bB,
    bN,
    bP,
  });
})();

/**
 * Returns the inline vector SVG markup for a chess piece code (e.g. 'wQ', 'bN').
 * Optionally appends extra CSS class name(s) onto the root <svg> element.
 * Returns '' for unknown/invalid piece codes.
 */
function getPieceSvg(code, extraClass = '') {
  if (typeof code !== 'string' || !Object.prototype.hasOwnProperty.call(CHESS_PIECES_SVG, code)) {
    return '';
  }
  const baseSvg = CHESS_PIECES_SVG[code];
  if (!extraClass || typeof extraClass !== 'string') {
    return baseSvg;
  }
  const cleaned = extraClass.trim().replace(/["<>]/g, '').replace(/\s+/g, ' ');
  if (!cleaned) {
    return baseSvg;
  }
  return baseSvg.replace('class="chess-piece-svg"', `class="chess-piece-svg ${cleaned}"`);
}

// #region node-exports
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CHESS_PIECES_SVG,
    PIECE_NAMES_ZH,
    getPieceSvg,
  };
}
// #endregion node-exports
