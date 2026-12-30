/**
 * Master Static SVG <defs> Library
 *
 * All filters, patterns, and shared gradients are defined ONCE statically in the
 * root <svg> so frame-by-frame updates stay ultra-fast (60fps even at 4K) while
 * providing rich SVG-only textures: rag/xuan paper, ink bleed, Ben-Day halftones,
 * woodblock grain, blueprint grids, CRT scanlines, neon glows, paper-cut shadows,
 * and chromatic glitch filters.
 */

export function buildMasterDefs() {
  return `
  <!-- ============ PATTERNS (Blazing-Fast Pure SVG Textures) ============ -->

  <!-- Blueprint Fine + Major Grid -->
  <pattern id="pat-blueprint" width="120" height="120" patternUnits="userSpaceOnUse">
    <path d="M24 0V120 M48 0V120 M72 0V120 M96 0V120 M0 24H120 M0 48H120 M0 72H120 M0 96H120"
          stroke="rgba(160,215,255,0.16)" stroke-width="1" fill="none"/>
    <path d="M120 0H0V120" stroke="rgba(195,232,255,0.38)" stroke-width="1.5" fill="none"/>
  </pattern>

  <!-- Pop Art Ben-Day Halftone Dots -->
  <pattern id="pat-benday-red" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(22)">
    <circle cx="7" cy="7" r="3.4" fill="#D91E2A" opacity="0.55"/>
  </pattern>
  <pattern id="pat-benday-blue" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
    <circle cx="7" cy="7" r="3.2" fill="#0066CC" opacity="0.45"/>
  </pattern>
  <pattern id="pat-benday-black" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
    <circle cx="6" cy="6" r="2.5" fill="#111" opacity="0.28"/>
  </pattern>

  <!-- Newsprint / Retro Occult Halftone -->
  <pattern id="pat-newsprint" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <circle cx="4" cy="4" r="1.35" fill="#2A211B" opacity="0.24"/>
  </pattern>

  <!-- Ukiyo-e Woodblock Horizontal Woodgrain -->
  <pattern id="pat-woodgrain" width="240" height="48" patternUnits="userSpaceOnUse">
    <path d="M0 8 Q60 5 120 9 T240 7" stroke="#A6906A" stroke-width="1" fill="none" opacity="0.16"/>
    <path d="M0 22 Q80 26 160 20 T240 23" stroke="#8C7450" stroke-width="0.9" fill="none" opacity="0.14"/>
    <path d="M0 37 Q70 34 150 39 T240 36" stroke="#A6906A" stroke-width="1.1" fill="none" opacity="0.15"/>
  </pattern>

  <!-- Warm Sketchbook / Xuan Paper Fiber Texture -->
  <pattern id="pat-paper-fiber" width="180" height="180" patternUnits="userSpaceOnUse">
    <rect width="180" height="180" fill="none"/>
    <path d="M12 24 L26 22 M74 18 L82 23 M132 45 L149 42 M40 92 L58 95 M112 118 L128 114 M22 152 L39 149 M152 162 L166 158"
          stroke="#B8A98E" stroke-width="0.8" opacity="0.22" stroke-linecap="round"/>
    <circle cx="45" cy="36" r="0.9" fill="#9E8E74" opacity="0.24"/>
    <circle cx="128" cy="76" r="1.1" fill="#9E8E74" opacity="0.18"/>
    <circle cx="88" cy="142" r="0.8" fill="#9E8E74" opacity="0.22"/>
    <circle cx="160" cy="24" r="1" fill="#9E8E74" opacity="0.2"/>
  </pattern>

  <!-- Graffiti Urban Brick Wall -->
  <pattern id="pat-brick" width="96" height="48" patternUnits="userSpaceOnUse">
    <rect width="96" height="48" fill="#4E2D26"/>
    <rect x="2" y="2" width="44" height="20" rx="1" fill="#5D372E"/>
    <rect x="50" y="2" width="44" height="20" rx="1" fill="#56322A"/>
    <rect x="-22" y="26" width="44" height="20" rx="1" fill="#59342C"/>
    <rect x="26" y="26" width="44" height="20" rx="1" fill="#633B31"/>
    <rect x="74" y="26" width="44" height="20" rx="1" fill="#543028"/>
  </pattern>

  <!-- CRT / CCTV / Glitch Scanlines -->
  <pattern id="pat-scanlines" width="8" height="6" patternUnits="userSpaceOnUse">
    <rect width="8" height="2" fill="#000" opacity="0.28"/>
  </pattern>

  <!-- Industrial Hazard Stripes -->
  <pattern id="pat-hazard" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="16" height="32" fill="#F5C700"/>
    <rect x="16" width="16" height="32" fill="#181A1D"/>
  </pattern>

  <!-- Airmail Envelope Border Stripes -->
  <pattern id="pat-airmail" width="36" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
    <rect width="10" height="16" fill="#D93B3B"/>
    <rect x="10" width="8" height="16" fill="#FBF7EE"/>
    <rect x="18" width="10" height="16" fill="#2A5EA8"/>
    <rect x="28" width="8" height="16" fill="#FBF7EE"/>
  </pattern>

  <!-- ============ FILTERS (Targeted, Fast, High-Craft SVG Effects) ============ -->

  <!-- Soft Neon Glow -->
  <filter id="f-glow" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="6" result="blur"/>
    <feMerge>
      <feMergeNode in="blur"/>
      <feMergeNode in="SourceGraphic"/>
    </feMerge>
  </filter>

  <!-- Intense Cyber / Stage Bloom -->
  <filter id="f-bloom" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur stdDeviation="12" result="b1"/>
    <feGaussianBlur stdDeviation="4" result="b2"/>
    <feMerge>
      <feMergeNode in="b1"/>
      <feMergeNode in="b2"/>
      <feMergeNode in="SourceGraphic"/>
    </feMerge>
  </filter>

  <!-- Paper-Cut Multi-Layer Shadow -->
  <filter id="f-paper-shadow" x="-15%" y="-15%" width="130%" height="135%">
    <feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#0E071B" flood-opacity="0.45"/>
  </filter>

  <!-- Soft Card Shadow -->
  <filter id="f-card-shadow" x="-12%" y="-12%" width="128%" height="132%">
    <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.22"/>
  </filter>

  <!-- Chinese Ink Soft Bleed Edge (used on targeted ink elements) -->
  <filter id="f-ink-bleed" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="4.5" xChannelSelector="R" yChannelSelector="G"/>
  </filter>

  <!-- Graffiti Overspray Speckle Edge -->
  <filter id="f-spray" x="-15%" y="-15%" width="130%" height="130%">
    <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" seed="19" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
  </filter>

  <!-- Subtle Motion Blur Horizontal (Modern Anime Commuter Train) -->
  <filter id="f-blur-x" x="-20%" y="-5%" width="140%" height="110%">
    <feGaussianBlur stdDeviation="14 0"/>
  </filter>

  <!-- Depth-of-field Soft Bokeh Blur -->
  <filter id="f-bokeh" x="-25%" y="-25%" width="150%" height="150%">
    <feGaussianBlur stdDeviation="5"/>
  </filter>

  <!-- ============ SHARED GRADIENTS ============ -->

  <!-- Space Opera Deep Sky -->
  <linearGradient id="g-space" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#050816"/>
    <stop offset="52%" stop-color="#0D173A"/>
    <stop offset="100%" stop-color="#191642"/>
  </linearGradient>

  <!-- Fantasy Sky -->
  <linearGradient id="g-fantasy-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#328EE6"/>
    <stop offset="55%" stop-color="#7FD0FF"/>
    <stop offset="100%" stop-color="#DDF6FF"/>
  </linearGradient>

  <!-- Fantasy Gold Metallic -->
  <linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FFF2B2"/>
    <stop offset="35%" stop-color="#E5B952"/>
    <stop offset="70%" stop-color="#B88224"/>
    <stop offset="100%" stop-color="#F7DC88"/>
  </linearGradient>

  <!-- Bright Campus Sky -->
  <linearGradient id="g-campus-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#1E96FF"/>
    <stop offset="55%" stop-color="#7CD1FF"/>
    <stop offset="100%" stop-color="#F1FAFF"/>
  </linearGradient>

  <!-- Galgame Sakura Sunset -->
  <linearGradient id="g-galgame-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#8EC5FC"/>
    <stop offset="55%" stop-color="#E0C3FC"/>
    <stop offset="100%" stop-color="#FFDCE8"/>
  </linearGradient>

  <!-- Modern Anime Dramatic Backlit Sky -->
  <linearGradient id="g-anime-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#0E3888"/>
    <stop offset="36%" stop-color="#2876D4"/>
    <stop offset="72%" stop-color="#89CEFA"/>
    <stop offset="100%" stop-color="#FFE6B8"/>
  </linearGradient>

  <!-- Modern Anime Sunburst -->
  <radialGradient id="g-anime-sun" cx="62%" cy="32%" r="48%">
    <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
    <stop offset="18%" stop-color="#FFF2B8" stop-opacity="0.88"/>
    <stop offset="48%" stop-color="#FFA86B" stop-opacity="0.34"/>
    <stop offset="100%" stop-color="#FFA86B" stop-opacity="0"/>
  </radialGradient>

  <!-- Vaporwave Sunset -->
  <linearGradient id="g-vapor-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#1E0B36"/>
    <stop offset="35%" stop-color="#6F2DBD"/>
    <stop offset="68%" stop-color="#FF71CE"/>
    <stop offset="100%" stop-color="#01CDFE"/>
  </linearGradient>

  <!-- Vaporwave Sun -->
  <linearGradient id="g-vapor-sun" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#FFF36B"/>
    <stop offset="50%" stop-color="#FF71CE"/>
    <stop offset="100%" stop-color="#B967FF"/>
  </linearGradient>

  <!-- Cyberpunk Night Sky -->
  <linearGradient id="g-cyber-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#04050E"/>
    <stop offset="50%" stop-color="#100A28"/>
    <stop offset="100%" stop-color="#240E3B"/>
  </linearGradient>

  <!-- Paper-Cut Warm Backlight -->
  <radialGradient id="g-papercut-back" cx="52%" cy="34%" r="60%">
    <stop offset="0%" stop-color="#FFF5D6"/>
    <stop offset="45%" stop-color="#F7C27D"/>
    <stop offset="100%" stop-color="#51346E"/>
  </radialGradient>

  <!-- Xuan Paper Scroll -->
  <linearGradient id="g-xuan" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#F6EFE0"/>
    <stop offset="50%" stop-color="#EFE5CE"/>
    <stop offset="100%" stop-color="#E4D6B8"/>
  </linearGradient>

  <!-- Envelope Paper Shading -->
  <linearGradient id="g-env-paper" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#FFFDF8"/>
    <stop offset="100%" stop-color="#EFE6D5"/>
  </linearGradient>
  `;
}
