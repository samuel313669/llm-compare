// Pure SVG <defs> Library: Patterns, Textures, Filters, Gradients, and ClipPaths
// Zero external images, zero Canvas, zero WebGL — 100% pure procedural SVG primitives.

export function buildMasterDefs() {
  return `
    <!-- Unified Strong-Beat Postal Transition ClipPath -->
    <clipPath id="postal-wipe-clip">
      <path id="postal-wipe-path" d="M0,0 L1920,0 L1920,1080 L0,1080 Z" />
    </clipPath>

    <!-- World-specific Framing ClipPaths -->
    <clipPath id="clip-4x3-film">
      <rect x="240" y="30" width="1440" height="1020" rx="36" ry="36" />
    </clipPath>
    <clipPath id="clip-widescreen-239">
      <rect x="0" y="138" width="1920" height="804" />
    </clipPath>
    <clipPath id="clip-ink-scroll">
      <rect x="520" y="44" width="880" height="992" rx="4" />
    </clipPath>
    <clipPath id="clip-ukiyoe-print">
      <rect x="96" y="84" width="1728" height="912" />
    </clipPath>
    <clipPath id="clip-papercut-box">
      <rect x="130" y="86" width="1660" height="908" rx="18" />
    </clipPath>
    <clipPath id="clip-vapor-win">
      <rect x="250" y="170" width="1180" height="700" />
    </clipPath>

    <!-- ==================== SVG TEXTURE PATTERNS ==================== -->
    <!-- Intro/Outro Cream Drafting Paper Texture -->
    <pattern id="pat-draft-paper" width="64" height="64" patternUnits="userSpaceOnUse">
      <rect width="64" height="64" fill="#fbf8f1" />
      <path d="M0,32 H64 M32,0 V64" stroke="#efe8d8" stroke-width="0.6" />
      <circle cx="14" cy="19" r="0.8" fill="#e5dcc8" />
      <circle cx="47" cy="43" r="0.9" fill="#e8dfd0" />
      <path d="M8,52 Q16,49 23,53" stroke="#e6decb" stroke-width="0.7" fill="none" />
      <path d="M41,12 Q49,15 55,10" stroke="#e6decb" stroke-width="0.6" fill="none" />
    </pattern>

    <!-- Xuan Rice Paper Texture (World 13 Ink Wash) -->
    <pattern id="pat-xuan-paper" width="80" height="80" patternUnits="userSpaceOnUse">
      <rect width="80" height="80" fill="#f3ecd8" />
      <path d="M4,16 Q22,12 38,19 M44,58 Q62,53 77,61 M12,67 Q25,72 35,65 M50,24 Q64,29 73,21"
            stroke="#e4d9be" stroke-width="0.9" fill="none" opacity="0.75" />
      <circle cx="26" cy="41" r="1.1" fill="#dfd2b4" opacity="0.55" />
      <circle cx="66" cy="14" r="0.8" fill="#dfd2b4" opacity="0.55" />
    </pattern>

    <!-- Edo Woodblock Baren Woodgrain (World 14 Ukiyo-e) -->
    <pattern id="pat-woodgrain" width="160" height="48" patternUnits="userSpaceOnUse">
      <path d="M0,8 Q40,3 80,8 T160,8 M0,20 Q45,25 90,19 T160,20 M0,34 Q35,30 80,35 T160,34 M0,44 Q50,47 105,42 T160,44"
            stroke="#cbbba0" stroke-width="0.9" fill="none" opacity="0.38" />
    </pattern>

    <!-- Aged Occult Broadsheet Newsprint (World 10) -->
    <pattern id="pat-newsprint" width="72" height="72" patternUnits="userSpaceOnUse">
      <rect width="72" height="72" fill="#eadbc0" />
      <circle cx="12" cy="18" r="0.8" fill="#c9b38c" opacity="0.6" />
      <circle cx="54" cy="27" r="1.0" fill="#bfa67a" opacity="0.5" />
      <circle cx="33" cy="61" r="0.7" fill="#b89f74" opacity="0.5" />
      <path d="M0,36 H72" stroke="#dcc9a7" stroke-width="0.5" opacity="0.45" />
    </pattern>

    <!-- Ben-Day Halftone Dots (Worlds 1, 10, 17) -->
    <pattern id="pat-halftone-red" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
      <circle cx="7" cy="7" r="3.4" fill="#e6192e" opacity="0.42" />
    </pattern>
    <pattern id="pat-halftone-cyan" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
      <circle cx="6" cy="6" r="3.1" fill="#00b8ff" opacity="0.48" />
    </pattern>
    <pattern id="pat-halftone-yellow" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
      <circle cx="6" cy="6" r="3.5" fill="#ffe100" opacity="0.65" />
    </pattern>
    <pattern id="pat-halftone-magenta" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <circle cx="6" cy="6" r="3.2" fill="#ff1e8a" opacity="0.48" />
    </pattern>
    <pattern id="pat-halftone-sepia" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(22)">
      <circle cx="4" cy="4" r="1.8" fill="#4b3826" opacity="0.32" />
    </pattern>
    <pattern id="pat-halftone-dark" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
      <circle cx="5" cy="5" r="2.2" fill="#111111" opacity="0.24" />
    </pattern>

    <!-- Engineering Blueprint Orthographic Grid (World 12) -->
    <pattern id="pat-blueprint-sub" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#2d70b8" stroke-width="0.7" opacity="0.55" />
    </pattern>
    <pattern id="pat-blueprint-grid" width="100" height="100" patternUnits="userSpaceOnUse">
      <rect width="100" height="100" fill="#0b3b73" />
      <rect width="100" height="100" fill="url(#pat-blueprint-sub)" />
      <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#5aa9f5" stroke-width="1.4" opacity="0.65" />
    </pattern>

    <!-- Scanlines for CCTV / Cyberpunk / Vaporwave / Glitch (Worlds 11, 20, 21, 22) -->
    <pattern id="pat-scanlines" width="8" height="6" patternUnits="userSpaceOnUse">
      <rect width="8" height="2" y="0" fill="#000000" opacity="0.22" />
    </pattern>

    <!-- Hazard Diagonal Stripes (World 11 Industrial Tech) -->
    <pattern id="pat-hazard" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="14" height="28" fill="#f5b800" />
      <rect x="14" width="14" height="28" fill="#1a1d21" />
    </pattern>

    <!-- Street Brick Wall (World 18 Graffiti) -->
    <pattern id="pat-bricks" width="96" height="48" patternUnits="userSpaceOnUse">
      <rect width="96" height="48" fill="#5e3429" />
      <rect x="2" y="2" width="44" height="20" rx="2" fill="#7a4233" />
      <rect x="50" y="2" width="44" height="20" rx="2" fill="#6f3b2e" />
      <rect x="-22" y="26" width="44" height="20" rx="2" fill="#733d2f" />
      <rect x="26" y="26" width="44" height="20" rx="2" fill="#824838" />
      <rect x="74" y="26" width="44" height="20" rx="2" fill="#6c392c" />
    </pattern>

    <!-- Corrugated Roller Shutter (World 18 Graffiti) -->
    <pattern id="pat-shutter" width="32" height="18" patternUnits="userSpaceOnUse">
      <rect width="32" height="18" fill="#7b838c" />
      <rect width="32" height="5" y="0" fill="#9aa3ad" />
      <rect width="32" height="4" y="13" fill="#545b63" />
    </pattern>

    <!-- Postal Airmail Chevron Edge -->
    <pattern id="pat-airmail" width="48" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
      <rect width="16" height="24" fill="#d93829" />
      <rect x="16" width="16" height="24" fill="#fbf8f1" />
      <rect x="32" width="16" height="24" fill="#1f4e8c" />
    </pattern>

    <!-- ==================== SVG FILTERS ==================== -->
    <!-- Organic Ink Bleed (World 13) -->
    <filter id="flt-ink-wash" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="13" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
    </filter>

    <!-- Aerosol Spray Edge (World 18) -->
    <filter id="flt-spray" x="-15%" y="-15%" width="130%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves="2" seed="18" result="sp" />
      <feDisplacementMap in="SourceGraphic" in2="sp" scale="6" />
    </filter>

    <!-- Layered Paper-Cut Diorama Soft Shadow (World 15) -->
    <filter id="flt-papercut-shadow" x="-10%" y="-10%" width="125%" height="125%">
      <feDropShadow dx="6" dy="9" stdDeviation="6" flood-color="#1b1426" flood-opacity="0.38" />
    </filter>

    <!-- Luminous Neon / Star Glow (Worlds 2, 7, 20, 21) -->
    <filter id="flt-glow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <!-- Strong Backlight Anime Bloom (World 9) -->
    <filter id="flt-sun-bloom" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="12" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>

    <!-- ==================== GRADIENTS ==================== -->
    <linearGradient id="grad-star-sky" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="#050816" />
      <stop offset="55%" stop-color="#0d1736" />
      <stop offset="100%" stop-color="#1b2654" />
    </linearGradient>

    <linearGradient id="grad-fantasy-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4da8ff" />
      <stop offset="65%" stop-color="#9be0ff" />
      <stop offset="100%" stop-color="#dff8eb" />
    </linearGradient>

    <linearGradient id="grad-campus-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#35a7ff" />
      <stop offset="65%" stop-color="#a8e0ff" />
      <stop offset="100%" stop-color="#f5fbff" />
    </linearGradient>

    <linearGradient id="grad-galgame-sky" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="#ffd1df" />
      <stop offset="55%" stop-color="#ffe9df" />
      <stop offset="100%" stop-color="#fff8f4" />
    </linearGradient>

    <linearGradient id="grad-anime-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0d4fb8" />
      <stop offset="52%" stop-color="#3798f5" />
      <stop offset="88%" stop-color="#9ee4ff" />
      <stop offset="100%" stop-color="#fff2c9" />
    </linearGradient>

    <radialGradient id="grad-anime-sun" cx="58%" cy="44%" r="42%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98" />
      <stop offset="22%" stop-color="#fff1b8" stop-opacity="0.78" />
      <stop offset="60%" stop-color="#7cd4ff" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#3798f5" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="grad-ukiyoe-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2b4c70" />
      <stop offset="28%" stop-color="#8aa3b0" />
      <stop offset="75%" stop-color="#ead8b8" />
      <stop offset="100%" stop-color="#e2be8f" />
    </linearGradient>

    <linearGradient id="grad-cyber-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#050511" />
      <stop offset="55%" stop-color="#140b2e" />
      <stop offset="100%" stop-color="#271242" />
    </linearGradient>

    <linearGradient id="grad-vapor-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2b0f54" />
      <stop offset="45%" stop-color="#b8338a" />
      <stop offset="80%" stop-color="#ff71ce" />
      <stop offset="100%" stop-color="#01cdfe" />
    </linearGradient>

    <linearGradient id="grad-idol-stage" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#190836" />
      <stop offset="55%" stop-color="#3b1066" />
      <stop offset="100%" stop-color="#120624" />
    </linearGradient>
  `;
}
