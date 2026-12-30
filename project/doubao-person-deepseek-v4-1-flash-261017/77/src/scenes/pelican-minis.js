// Twenty-two small pelicans for the outro group photo. Each one redraws the character
// (and its bike) by the rules of one world's medium — not a recolour of a shared shape.
// Local coordinates: ground at y=0, figure rises to about y=-155, width about ±65.

const MINIS = [
  // 00 Red-Black Collage — sharp paper-cut silhouette, red highlight, jagged scrap
  () => `
    <polygon points="-66,-4 -52,-34 -62,-52 -44,-64 -50,-90 -26,-100 -18,-128 8,-116 26,-138 38,-114 64,-110 50,-92 62,-74 42,-60 56,-34 30,-22 38,-4" fill="#f7f0de" stroke="#141212" stroke-width="2.5"/>
    <polygon points="-8,-44 -50,-30 -42,-16 -58,-4 48,-4 38,-24 50,-38 20,-34 10,-24 -10,-26" fill="#d51f26"/>
    <circle cx="-38" cy="-16" r="18" fill="none" stroke="#141212" stroke-width="6"/>
    <circle cx="38" cy="-16" r="18" fill="none" stroke="#d51f26" stroke-width="6"/>
    <path d="M-38 -16 L0 -48 L38 -16 M0 -48 L28 -48 M-38 -16 L28 -50" fill="none" stroke="#141212" stroke-width="4.5" stroke-linejoin="round"/>
    <polygon points="-42,-62 -30,-108 0,-120 30,-112 54,-112 34,-96 26,-72 36,-48 -2,-38 -34,-44" fill="#141212"/>
    <path d="M-30 -96 L8 -114 L30 -108 L8 -82 Z" fill="#d51f26"/>
    <path d="M18 -82 L26 -98 L52 -98 L34 -86 Z" fill="#f7f0de"/>
    <circle cx="27" cy="-108" r="3.2" fill="#f7f0de"/>
    <polygon points="52,-112 84,-106 54,-96" fill="#d51f26" stroke="#141212" stroke-width="2.5"/>
    <polygon points="-70,-132 -60,-124 -52,-132 -52,-114 -70,-114" fill="#d51f26"/>
    <polygon points="48,-146 52,-136 62,-134 54,-128 55,-118 48,-123 40,-118 42,-128 34,-134 44,-136" fill="#d51f26"/>
  `,

  // 01 Interstellar Railway — dark silhouette with gold linework and stardust
  () => `
    <g fill="none" stroke="#e9bd52" stroke-width="2.4">
      <circle cx="0" cy="-126" r="38" stroke-dasharray="2 6" opacity=".6"/>
      <path d="M-62 -144 l8 -8 l8 8 l-8 8 z M56 -134 l5 -5 l5 5 l-5 5 z"/>
    </g>
    <circle cx="-38" cy="-17" r="19" fill="#081127" stroke="#e9bd52" stroke-width="3.5"/>
    <circle cx="38" cy="-17" r="19" fill="#081127" stroke="#e9bd52" stroke-width="3.5"/>
    <path d="M-38 -17 L-2 -48 L38 -17 M-2 -48 L27 -49 M-38 -17 L28 -51" fill="none" stroke="#e9bd52" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M-40 -62 C-48 -90 -32 -112 -10 -114 C10 -116 28 -106 30 -88 C34 -70 28 -50 12 -42 C-8 -34 -34 -40 -40 -62 Z" fill="#0c1a3d" stroke="#e9bd52" stroke-width="2.6"/>
    <path d="M8 -108 C8 -124 20 -136 34 -136 C44 -136 50 -128 48 -118 L78 -112 L48 -104 C44 -94 34 -88 24 -92 C14 -96 8 -100 8 -108 Z" fill="#0c1a3d" stroke="#e9bd52" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M48 -118 L78 -112 L48 -104 Z" fill="#1b3266" stroke="#e9bd52" stroke-width="2.2"/>
    <circle cx="34" cy="-120" r="3.2" fill="#ffe38b"/>
    <path d="M-28 -80 Q-4 -54 22 -78 Q2 -48 -24 -62 Z" fill="#14295a" stroke="#e9bd52" stroke-width="2"/>
    <circle cx="-30" cy="-124" r="2.4" fill="#ffe9a3"/><circle cx="42" cy="-96" r="2" fill="#ffe9a3"/>
    <circle cx="-10" cy="-98" r="1.8" fill="#ffd66b"/><circle cx="58" cy="-142" r="2.2" fill="#ffd66b"/>
    <path d="M-58 -28 Q-72 -22 -62 -10 M62 -26 Q76 -18 66 -8" stroke="#e9bd52" stroke-width="1.8" fill="none" stroke-dasharray="2 4"/>
    <rect x="34" y="-52" width="18" height="14" rx="2" fill="#ffcf6e" opacity=".9"/>
  `,

  // 02 Fantasy Adventure — clean outline, red cape, lantern, bright flat colour
  () => `
    <path d="M-22 -102 C-64 -106 -80 -62 -58 -44 C-48 -62 -44 -86 -22 -96 Z" fill="#c73b2e" stroke="#33261d" stroke-width="3.2" stroke-linejoin="round"/>
    <ellipse cx="-4" cy="2" rx="66" ry="8" fill="#6eb76a" opacity=".35"/>
    <circle cx="-38" cy="-16" r="19" fill="#fff6dd" stroke="#33261d" stroke-width="4.5"/>
    <path d="M-38 -16 L-38 -35 M-38 -16 L-22 -16" stroke="#c8a257" stroke-width="2"/>
    <circle cx="38" cy="-16" r="19" fill="#fff6dd" stroke="#33261d" stroke-width="4.5"/>
    <path d="M38 -16 L38 -35 M38 -16 L22 -16" stroke="#c8a257" stroke-width="2"/>
    <path d="M-38 -16 L-2 -46 L38 -16 M-2 -46 L27 -46 M-38 -16 L27 -48 M-2 -46 L-2 -16" fill="none" stroke="#7a5226" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-40 -58 C-48 -86 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -58 Z" fill="#fff9ea" stroke="#33261d" stroke-width="4"/>
    <path d="M10 -104 C10 -120 22 -132 36 -132 C48 -132 54 -122 52 -112 L84 -104 L52 -96 C46 -86 34 -82 24 -86 C14 -90 10 -96 10 -104 Z" fill="#fff9ea" stroke="#33261d" stroke-width="4" stroke-linejoin="round"/>
    <path d="M52 -112 L84 -104 L52 -96 Z" fill="#f3a62d" stroke="#33261d" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="35" cy="-115" r="3.6" fill="#2a2119"/>
    <path d="M-28 -76 Q-8 -52 20 -72 Q8 -44 -22 -58 Z" fill="#fff9ea" stroke="#33261d" stroke-width="3"/>
    <path d="M-30 -62 Q-38 -46 -26 -40 L4 -44 Q-8 -54 -16 -66 Z" fill="#c73b2e" stroke="#33261d" stroke-width="2.5"/>
    <path d="M28 -46 L44 -56 L48 -44 Z" fill="#e1a53b" stroke="#33261d" stroke-width="2.5"/>
    <circle cx="48" cy="-40" r="9" fill="#ffe177" stroke="#33261d" stroke-width="2.6"/>
    <path d="M48 -49 v-5" stroke="#33261d" stroke-width="2.5"/>
    <path d="M-24 -134 l6 10 l-12 0 z" fill="#fff" opacity=".75"/>
  `,

  // 03 Bright Campus — clean soft lines, pale-blue halo, white uniform
  () => `
    <ellipse cx="12" cy="-142" rx="30" ry="8" fill="none" stroke="#8bc9ff" stroke-width="5" opacity=".9"/>
    <ellipse cx="12" cy="-142" rx="40" ry="12" fill="#bfe4ff" opacity=".3"/>
    <circle cx="-38" cy="-16" r="19" fill="#f9fdff" stroke="#3f86ca" stroke-width="4"/>
    <circle cx="38" cy="-16" r="19" fill="#f9fdff" stroke="#3f86ca" stroke-width="4"/>
    <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#3f86ca" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#ffffff" stroke="#3f86ca" stroke-width="4.2"/>
    <path d="M10 -104 C10 -120 22 -130 36 -130 C48 -130 54 -120 52 -110 L82 -104 L52 -96 C46 -88 34 -84 24 -88 C14 -92 10 -96 10 -104 Z" fill="#ffffff" stroke="#3f86ca" stroke-width="4.2" stroke-linejoin="round"/>
    <path d="M52 -110 L82 -104 L52 -96 Z" fill="#ffc75a" stroke="#3f86ca" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="36" cy="-114" r="3.4" fill="#2c5d8f"/>
    <path d="M-22 -78 Q-2 -58 20 -76 Q6 -50 -18 -62 Z" fill="#e5f4ff" stroke="#3f86ca" stroke-width="3"/>
    <path d="M-26 -44 L6 -36 L-2 -26 L-34 -34 Z" fill="#75bdf8" stroke="#3f86ca" stroke-width="2.5"/>
    <rect x="-24" y="-74" width="16" height="26" rx="4" fill="#8cc8f8" stroke="#3f86ca" stroke-width="2.5"/>
    <path d="M-52 -98 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 z" fill="#8bc9ff"/>
    <path d="M68 -68 l2.4 5.6 l5.6 2.4 l-5.6 2.4 l-2.4 5.6 l-2.4 -5.6 l-5.6 -2.4 l5.6 -2.4 z" fill="#8bc9ff"/>
  `,

  // 04 Galgame Art — soft shojo portrait, blush, ribbon, sakura petals
  () => `
    <defs>
      <linearGradient id="mini-galgame-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffdfb"/><stop offset="0.55" stop-color="#ffeef2"/><stop offset="1" stop-color="#f7c7d6"/>
      </linearGradient>
    </defs>
    <circle cx="14" cy="-110" r="52" fill="#ffe3ec" opacity=".45"/>
    <path d="M-12 -128 C-12 -152 8 -166 30 -164 C48 -162 58 -148 54 -132 C62 -122 58 -110 48 -104 L20 -110 Z" fill="#f6d6c9" stroke="#b97588" stroke-width="2.4"/>
    <path d="M-6 -146 C-28 -140 -32 -112 -18 -98 C-10 -116 -2 -128 4 -140 Z" fill="#f6d6c9" stroke="#b97588" stroke-width="2.2"/>
    <circle cx="-38" cy="-16" r="19" fill="#fff8f8" stroke="#c77f96" stroke-width="3.5"/>
    <circle cx="38" cy="-16" r="19" fill="#fff8f8" stroke="#c77f96" stroke-width="3.5"/>
    <g stroke="#e7a3b6" stroke-width="2">
      <path d="M-38 -16 L-38 -35 M-38 -16 L-22 -16 M38 -16 L38 -35 M38 -16 L22 -16"/>
    </g>
    <path d="M-38 -16 L-2 -46 L38 -16 M-2 -46 L27 -47 M-38 -16 L27 -49" fill="none" stroke="#c77f96" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="url(#mini-galgame-grad)" stroke="#b97588" stroke-width="3"/>
    <path d="M10 -104 C10 -122 24 -134 40 -132 C52 -130 58 -120 54 -110 L82 -104 L54 -96 C46 -88 32 -86 22 -90 C14 -94 10 -98 10 -104 Z" fill="url(#mini-galgame-grad)" stroke="#b97588" stroke-width="3"/>
    <path d="M54 -110 L82 -104 L54 -96 Z" fill="#f5b35c" stroke="#a9685a" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M33 -117 Q39 -122 45 -117" fill="none" stroke="#8f4e63" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M31 -119 l-4 -3 M46 -119 l4 -3" stroke="#8f4e63" stroke-width="2"/>
    <ellipse cx="42" cy="-104" rx="7" ry="3.5" fill="#ffb2c4" opacity=".8"/>
    <path d="M-28 -78 Q-6 -55 20 -76 Q8 -48 -22 -60 Z" fill="#ffffff" stroke="#c77f96" stroke-width="2.4" opacity=".92"/>
    <path d="M-22 -44 L4 -32 L14 -42 L-12 -54 Z" fill="#f58eac" stroke="#b97588" stroke-width="2.2"/>
    <path d="M8 -42 L24 -38 L14 -28 Z M8 -42 L22 -50 L24 -38 Z" fill="#f58eac" stroke="#b97588" stroke-width="2"/>
    <g fill="#ffc0d2" stroke="#e888a5" stroke-width="1.2">
      <path d="M-58 -126 q7 -10 13 0 q-6 8 -13 0 z"/><path d="M64 -84 q7 -10 13 0 q-6 8 -13 0 z"/>
      <path d="M-48 -62 q6 -8 11 0 q-5 7 -11 0 z"/>
    </g>
    <path d="M-64 -108 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 z" fill="#fff"/>
  `,

  // 05 Chibi — two-head-tall, giant head, tiny bike, wobbly seat
  () => `
    <circle cx="-30" cy="-14" r="15" fill="#fff8ec" stroke="#6b4a52" stroke-width="4"/>
    <circle cx="30" cy="-14" r="15" fill="#fff8ec" stroke="#6b4a52" stroke-width="4"/>
    <path d="M-30 -14 L0 -38 L30 -14 M0 -38 L18 -38 M-30 -14 L19 -40" fill="none" stroke="#ff7fa5" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-28 -70 C-44 -64 -46 -42 -28 -34 C-10 -26 16 -26 30 -36 C46 -48 40 -68 22 -72 Z" fill="#b9f0e4" stroke="#6b4a52" stroke-width="3.4"/>
    <circle cx="6" cy="-98" r="44" fill="#fff9ef" stroke="#6b4a52" stroke-width="4.2"/>
    <path d="M6 -140 C28 -146 50 -132 50 -110 C52 -96 44 -88 34 -88 L10 -102 Z" fill="#fff9ef" stroke="#6b4a52" stroke-width="4"/>
    <path d="M32 -108 L78 -96 L36 -84 Z" fill="#ffb347" stroke="#6b4a52" stroke-width="3.2" stroke-linejoin="round"/>
    <ellipse cx="24" cy="-106" rx="7" ry="9" fill="#3c2a30"/><ellipse cx="24" cy="-108" rx="2.5" ry="3.4" fill="#fff"/>
    <ellipse cx="-8" cy="-100" rx="6" ry="8" fill="#3c2a30"/><ellipse cx="-8" cy="-102" rx="2.2" ry="3" fill="#fff"/>
    <ellipse cx="-4" cy="-84" rx="8" ry="4.5" fill="#ffb6c8"/><ellipse cx="34" cy="-90" rx="7" ry="4" fill="#ffb6c8"/>
    <path d="M18 -86 Q26 -80 34 -86" fill="none" stroke="#6b4a52" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M-18 -72 Q-8 -54 8 -64 Q0 -48 -14 -56 Z" fill="#fff9ef" stroke="#6b4a52" stroke-width="2.6"/>
    <path d="M-32 -78 q-12 -14 -2 -24 q8 8 10 20 z" fill="#ffd36b" stroke="#6b4a52" stroke-width="2.4"/>
    <path d="M54 -128 C60 -136 68 -134 68 -124 C68 -116 60 -114 56 -120 C62 -122 62 -126 56 -126" fill="#9fdcff" stroke="#4a9aca" stroke-width="2.2"/>
    <circle cx="-44" cy="-104" r="5" fill="#ffd1dc"/><circle cx="46" cy="-64" r="4" fill="#b9f0e4"/>
  `,

  // 06 Idol Rhythm Game — stage costume, twin-tail feathers, mic and glow stick
  () => `
    <g transform="rotate(-5)">
      <ellipse cx="40" cy="0" rx="46" ry="7" fill="#42e8ff" opacity=".35"/>
      <circle cx="-38" cy="-16" r="19" fill="#2b1750" stroke="#ff55aa" stroke-width="4"/>
      <circle cx="38" cy="-16" r="19" fill="#2b1750" stroke="#42e8ff" stroke-width="4"/>
      <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#ffe45c" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M-6 -118 C-26 -146 -48 -140 -44 -118 C-42 -104 -26 -102 -18 -112 C-30 -118 -34 -128 -24 -132 C-18 -134 -12 -126 -8 -118 Z" fill="#ff7cc0" stroke="#6b1f60" stroke-width="2.4"/>
      <path d="M24 -126 C42 -154 64 -146 60 -124 C58 -110 44 -110 38 -120 C48 -124 50 -134 40 -138 C34 -140 28 -132 24 -126 Z" fill="#56dcff" stroke="#22558a" stroke-width="2.4"/>
      <path d="M-40 -60 C-48 -88 -30 -110 -8 -112 C14 -114 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#fff6fb" stroke="#6b1f60" stroke-width="3.2"/>
      <path d="M-32 -58 L-4 -42 L16 -52 L26 -78 L8 -94 L-16 -98 L-34 -82 Z" fill="#ff4fa3" stroke="#6b1f60" stroke-width="2.6"/>
      <path d="M-20 -56 L-4 -46 L12 -54 L18 -72 L6 -82 L-10 -86 Z" fill="#42e8ff" stroke="#22558a" stroke-width="2"/>
      <path d="M10 -106 C10 -122 22 -134 38 -132 C52 -130 58 -118 54 -108 L84 -102 L54 -94 C46 -86 32 -84 22 -88 C14 -92 10 -98 10 -106 Z" fill="#fff6fb" stroke="#6b1f60" stroke-width="3.2"/>
      <path d="M54 -108 L84 -102 L54 -94 Z" fill="#ffd44d" stroke="#6b1f60" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M28 -118 L54 -112" stroke="#42e8ff" stroke-width="5" stroke-linecap="round"/>
      <circle cx="38" cy="-112" r="3.2" fill="#2b1750"/>
      <path d="M-26 -76 Q-4 -56 20 -72 Q8 -46 -20 -60 Z" fill="#fff" stroke="#6b1f60" stroke-width="2.4"/>
      <path d="M-46 -40 L-24 -24" stroke="#6b1f60" stroke-width="5" stroke-linecap="round"/>
      <circle cx="-48" cy="-42" r="7" fill="#ffe45c" stroke="#6b1f60" stroke-width="2.2"/>
      <path d="M46 -50 L64 -84" stroke="#42e8ff" stroke-width="6" stroke-linecap="round"/>
      <circle cx="64" cy="-84" r="6" fill="#ffe45c"/>
      <path d="M12 -66 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 l9 -4 z" fill="#ffe45c"/>
    </g>
  `,

  // 07 Rubber Hose Cartoon — 1930s black & white, pie eyes, hose limbs, white gloves
  () => `
    <g fill="#f4f1e6" stroke="#141312" stroke-width="4">
      <path d="M-58 -16 C-58 -38 -22 -38 -20 -16 C-18 4 -56 4 -58 -16 Z" fill="none"/>
      <path d="M18 -16 C20 -40 60 -38 58 -16 C56 6 18 4 18 -16 Z" fill="none"/>
      <path d="M-58 -16 C-44 -30 -34 -28 -26 -16 M-26 -16 C-38 -2 -48 -2 -58 -16" fill="none" stroke-width="4"/>
    </g>
    <circle cx="-38" cy="-18" r="4" fill="#141312"/><circle cx="38" cy="-18" r="4" fill="#141312"/>
    <path d="M-38 -18 L-2 -48 L38 -18 M-2 -48 L26 -48 M-38 -18 L26 -50" fill="none" stroke="#141312" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M-40 -58 C-48 -84 -30 -106 -8 -108 C14 -110 30 -100 32 -82 C36 -62 28 -42 10 -36 C-10 -28 -34 -34 -40 -58 Z" fill="#1a1817" stroke="#f4f1e6" stroke-width="2"/>
    <path d="M-32 -52 C-22 -38 10 -36 26 -50 C30 -68 18 -84 -2 -86 C-20 -86 -32 -72 -32 -52 Z" fill="#f4f1e6" stroke="#141312" stroke-width="3"/>
    <path d="M28 -98 C48 -114 30 -136 46 -150 C58 -160 70 -148 62 -136 C54 -124 66 -112 52 -98 Z" fill="#f4f1e6" stroke="#141312" stroke-width="4" fill-opacity="0"/>
    <path d="M22 -96 C30 -112 42 -110 44 -122 C46 -134 34 -140 42 -152" fill="none" stroke="#141312" stroke-width="5" stroke-linecap="round"/>
    <circle cx="44" cy="-126" r="22" fill="#1a1817" stroke="#141312" stroke-width="3"/>
    <ellipse cx="38" cy="-130" rx="9" ry="11" fill="#f4f1e6" stroke="#141312" stroke-width="2.4"/>
    <ellipse cx="56" cy="-128" rx="8" ry="10" fill="#f4f1e6" stroke="#141312" stroke-width="2.4"/>
    <path d="M48 -140 L52 -130 L46 -130 Z" fill="#141312"/>
    <path d="M32 -126 L38 -128 L38 -120 Z M52 -126 L58 -124 L52 -118 Z" fill="#141312"/>
    <path d="M58 -124 L90 -114 L60 -104 Z" fill="#d6d2c4" stroke="#141312" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M60 -114 L88 -114" stroke="#141312" stroke-width="2"/>
    <path d="M-30 -48 C-48 -44 -44 -30 -36 -34 C-44 -26 -32 -20 -28 -32" fill="#f4f1e6" stroke="#141312" stroke-width="4"/>
    <circle cx="-38" cy="-32" r="8" fill="#f4f1e6" stroke="#141312" stroke-width="3"/>
    <path d="M10 -44 C26 -34 32 -30 36 -38" fill="none" stroke="#141312" stroke-width="5" stroke-linecap="round"/>
    <circle cx="38" cy="-38" r="8" fill="#f4f1e6" stroke="#141312" stroke-width="3"/>
    <g fill="#141312"><rect x="-66" y="-162" width="12" height="10"/><rect x="54" y="-162" width="12" height="10"/><rect x="-66" y="-8" width="12" height="8"/><rect x="54" y="-8" width="12" height="8"/></g>
    <path d="M-56 -164 v-4 M-50 -164 v-4 M60 -164 v-4 M66 -164 v-4" stroke="#141312" stroke-width="2"/>
  `,

  // 08 Modern Digital Anime — rim light, lens flare, cinematic feather strands
  () => `
    <defs>
      <linearGradient id="mini-anime-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4b9ee8" stop-opacity=".55"/><stop offset="1" stop-color="#d7efff" stop-opacity=".05"/>
      </linearGradient>
    </defs>
    <rect x="-64" y="-162" width="128" height="162" rx="8" fill="url(#mini-anime-sky)" stroke="#f8fcff" stroke-width="1.6" opacity=".9"/>
    <path d="M-56 -134 q14 -18 34 -8 q14 -14 34 -2 q16 2 22 16 q-28 12 -52 4 q-22 8 -38 -10 z" fill="#ffffff" opacity=".65"/>
    <circle cx="46" cy="-128" r="24" fill="#fff5cf" opacity=".45"/>
    <circle cx="46" cy="-128" r="9" fill="#fffbe6"/>
    <circle cx="-38" cy="-16" r="19" fill="none" stroke="#18385c" stroke-width="4.5"/>
    <circle cx="38" cy="-16" r="19" fill="none" stroke="#18385c" stroke-width="4.5"/>
    <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#1d426d" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#26374d" stroke="#bfe9ff" stroke-width="2.6"/>
    <path d="M-30 -84 C-38 -104 -16 -118 2 -108 C14 -122 36 -114 34 -96 C46 -84 38 -56 18 -46 C0 -34 -28 -44 -30 -84 Z" fill="#354b63" opacity=".65"/>
    <path d="M10 -104 C10 -122 24 -134 40 -132 C52 -130 58 -118 54 -108 L86 -102 L54 -94 C46 -86 32 -84 22 -88 C14 -92 10 -98 10 -104 Z" fill="#2f435a" stroke="#d6f2ff" stroke-width="2.6"/>
    <path d="M54 -108 L86 -102 L54 -94 Z" fill="#e9b968" stroke="#fff1cb" stroke-width="2"/>
    <path d="M24 -128 Q38 -142 54 -130" fill="none" stroke="#d9f4ff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="38" cy="-114" r="3.4" fill="#eafcff"/>
    <path d="M-28 -76 Q-6 -55 20 -74 Q8 -48 -22 -60 Z" fill="#dfeef8" stroke="#f8fdff" stroke-width="1.8"/>
    <path d="M-40 -58 Q-56 -52 -64 -62 M-34 -44 Q-52 -36 -62 -44 M20 -46 Q38 -36 48 -44" fill="none" stroke="#bfe9ff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
    <g fill="#fff7d6"><circle cx="58" cy="-140" r="2.5"/><circle cx="68" cy="-122" r="1.8"/><circle cx="-46" cy="-120" r="2"/><circle cx="12" cy="-148" r="1.6"/></g>
    <path d="M46 -110 L74 -104" stroke="#fff9e2" stroke-width="1.6" opacity=".7"/>
    <path d="M30 -30 Q54 -46 76 -38 Q58 -28 36 -26 Z" fill="#fffdf5" stroke="#7ba9ca" stroke-width="1.6"/>
    <path d="M40 -38 L64 -36 L44 -30 Z" fill="#f1d493"/>
  `,

  // 09 Retro Occult Print — sepia halftone, astrolabe halo, misregistered ink
  () => `
    <circle cx="8" cy="-108" r="53" fill="none" stroke="#3d2f1f" stroke-width="2" stroke-dasharray="2 4"/>
    <circle cx="8" cy="-108" r="44" fill="none" stroke="#3d2f1f" stroke-width="1.4"/>
    <polygon points="8,-154 16,-120 48,-108 16,-96 8,-62 0,-96 -32,-108 0,-120" fill="none" stroke="#3d2f1f" stroke-width="1.3"/>
    <g transform="translate(3 2)" opacity=".5">
      <circle cx="-38" cy="-16" r="19" fill="none" stroke="#3d2f1f" stroke-width="4"/>
      <circle cx="38" cy="-16" r="19" fill="none" stroke="#3d2f1f" stroke-width="4"/>
      <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#b99a67"/>
    </g>
    <circle cx="-38" cy="-16" r="19" fill="none" stroke="#3b2d1d" stroke-width="4.5"/>
    <circle cx="38" cy="-16" r="19" fill="none" stroke="#3b2d1d" stroke-width="4.5"/>
    <g fill="#3b2d1d"><circle cx="-38" cy="-35" r="2"/><circle cx="-19" cy="-16" r="2"/><circle cx="-38" cy="3" r="2"/><circle cx="-57" cy="-16" r="2"/><circle cx="38" cy="-35" r="2"/><circle cx="57" cy="-16" r="2"/><circle cx="38" cy="3" r="2"/><circle cx="19" cy="-16" r="2"/></g>
    <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#3b2d1d" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#d8c096" stroke="#3b2d1d" stroke-width="3.4"/>
    <g fill="#3b2d1d" opacity=".55">
      <circle cx="-28" cy="-72" r="2.4"/><circle cx="-16" cy="-62" r="2.8"/><circle cx="-4" cy="-52" r="2.4"/><circle cx="8" cy="-44" r="2"/>
      <circle cx="-22" cy="-84" r="1.8"/><circle cx="-10" cy="-74" r="2.2"/><circle cx="2" cy="-64" r="2"/><circle cx="14" cy="-56" r="1.6"/>
    </g>
    <path d="M10 -104 C10 -122 24 -132 38 -130 C50 -128 56 -118 52 -108 L80 -102 L52 -94 C44 -86 32 -86 22 -90 C14 -94 10 -98 10 -104 Z" fill="#d8c096" stroke="#3b2d1d" stroke-width="3.4"/>
    <path d="M52 -108 L80 -102 L52 -94 Z" fill="#b4522f" stroke="#3b2d1d" stroke-width="2.4"/>
    <circle cx="36" cy="-113" r="3.2" fill="#3b2d1d"/>
    <path d="M-26 -76 Q-6 -56 20 -74 Q8 -50 -20 -62 Z" fill="#c8ad7d" stroke="#3b2d1d" stroke-width="2.4"/>
    <g fill="#3b2d1d" opacity=".25"><rect x="-58" y="-152" width="22" height="1.6"/><rect x="-58" y="-146" width="32" height="1.6"/><rect x="28" y="-60" width="36" height="1.6"/><rect x="24" y="-54" width="40" height="1.6"/></g>
    <text x="0" y="-164" text-anchor="middle" font-family="Georgia,serif" font-size="8" font-weight="700" letter-spacing="2" fill="#3b2d1d">MYSTIC POST</text>
  `,

  // 10 Industrial Tech — modular workwear, helmet, goggles, hazard yellow/black
  () => `
    <g stroke="#1b1d1f" stroke-width="3">
      <circle cx="-38" cy="-16" r="19" fill="#3a3f43"/>
      <circle cx="38" cy="-16" r="19" fill="#3a3f43"/>
    </g>
    <circle cx="-38" cy="-16" r="9" fill="none" stroke="#ffd400" stroke-width="3" stroke-dasharray="3 3"/>
    <circle cx="38" cy="-16" r="9" fill="none" stroke="#ffd400" stroke-width="3" stroke-dasharray="3 3"/>
    <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#2e3235" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-40 -60 L-34 -90 L-10 -102 L16 -98 L32 -76 L32 -52 L10 -36 L-16 -36 Z" fill="#747b7f" stroke="#1b1d1f" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M-34 -66 L-12 -48 L-2 -62 L-20 -86 Z" fill="#ffd400" stroke="#1b1d1f" stroke-width="2.2"/>
    <path d="M-26 -82 l10 -8 M-32 -72 l8 -6" stroke="#1b1d1f" stroke-width="4.5"/>
    <rect x="-26" y="-52" width="10" height="8" fill="#f4f1e8" stroke="#1b1d1f" stroke-width="2"/>
    <path d="M6 -96 C6 -117 22 -128 39 -126 C52 -124 59 -111 54 -100 L84 -96 L54 -88 C46 -80 30 -80 20 -84 C12 -88 8 -92 6 -96 Z" fill="#8b9296" stroke="#1b1d1f" stroke-width="3.2"/>
    <path d="M10 -116 Q24 -130 40 -124 L36 -112 Q24 -118 14 -108 Z" fill="#ffd400" stroke="#1b1d1f" stroke-width="2.4"/>
    <path d="M54 -96 L84 -96 L54 -88 Z" fill="#c7cdd0" stroke="#1b1d1f" stroke-width="2.4"/>
    <rect x="22" y="-114" width="30" height="13" rx="5" fill="#1c2a33" stroke="#ffd400" stroke-width="2"/>
    <path d="M29 -108 H45" stroke="#5de2ff" stroke-width="2.4"/>
    <path d="M-28 -74 Q-6 -54 18 -72 Q6 -48 -20 -60 Z" fill="#666d71" stroke="#1b1d1f" stroke-width="2.4"/>
    <rect x="-45" y="-58" width="12" height="34" rx="2" fill="#ffd400" stroke="#1b1d1f" stroke-width="2.2"/>
    <path d="M-42 -52 h6 M-42 -46 h6 M-42 -40 h6 M-42 -34 h6" stroke="#1b1d1f" stroke-width="2"/>
    <rect x="42" y="-144" width="17" height="17" fill="#ffd400" stroke="#1b1d1f" stroke-width="2"/>
    <text x="50.5" y="-131" text-anchor="middle" font-family="Consolas,monospace" font-size="11" font-weight="700" fill="#1b1d1f">22</text>
    <path d="M-62 -136 l16 -14 l16 14 z" fill="none" stroke="#1b1d1f" stroke-width="2.4"/>
    <text x="-46" y="-139" text-anchor="middle" font-family="Consolas,monospace" font-size="7" fill="#1b1d1f">CAM</text>
  `,

  // 11 Blueprint — white technical linework on a blue sheet, dimension arrows
  () => `
    <rect x="-66" y="-162" width="132" height="160" fill="#194f96" stroke="#eaf4ff" stroke-width="2"/>
    <g stroke="#bfdcff" stroke-width=".7" opacity=".5">
      <path d="M-46 -162 V-2 M-26 -162 V-2 M-6 -162 V-2 M14 -162 V-2 M34 -162 V-2 M54 -162 V-2"/>
      <path d="M-66 -142 H66 M-66 -122 H66 M-66 -102 H66 M-66 -82 H66 M-66 -62 H66 M-66 -42 H66 M-66 -22 H66"/>
    </g>
    <g fill="none" stroke="#f2f8ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="-38" cy="-16" r="19"/><circle cx="38" cy="-16" r="19"/>
      <circle cx="-38" cy="-16" r="4"/><circle cx="38" cy="-16" r="4"/>
      <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50"/>
      <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z"/>
      <path d="M10 -104 C10 -120 22 -132 38 -130 C50 -128 56 -118 52 -108 L82 -102 L52 -94 C44 -86 32 -86 22 -90 C14 -94 10 -98 10 -104 Z"/>
      <path d="M52 -108 L82 -102 L52 -94 Z"/>
      <path d="M-26 -76 Q-6 -54 20 -74"/>
    </g>
    <circle cx="36" cy="-113" r="2.8" fill="#f2f8ff"/>
    <g stroke="#f2f8ff" stroke-width="1.2" fill="none">
      <path d="M-56 -142 H56 M-56 -146 v8 M56 -146 v8"/>
      <path d="M-48 -142 l6 -3 v6 z M48 -142 l-6 -3 v6 z" fill="#f2f8ff"/>
      <path d="M60 -52 V-146 M56 -52 h8 M56 -146 h8"/>
    </g>
    <text x="0" y="-148" text-anchor="middle" font-family="Consolas,monospace" font-size="7.5" fill="#f2f8ff">L = 22.0</text>
    <text x="64" y="-108" font-family="Consolas,monospace" font-size="7" fill="#f2f8ff" transform="rotate(90 64 -108)">H = 155</text>
    <text x="-60" y="-168" font-family="Consolas,monospace" font-size="7" fill="#bfdcff">FIG. 22 / 1:1</text>
  `,

  // 12 Chinese Ink Painting — a few wet/dry brush strokes, one-stroke wheel circles, red seal
  () => `
    <path d="M-62 -108 q20 -18 42 -6 q16 -14 35 -2 q14 6 8 14 q-28 3 -54 -2 q-18 4 -31 -4 z" fill="#cfc8b8" opacity=".35"/>
    <path d="M-32 -104 q12 8 26 2 M-42 -88 q16 8 32 2 M12 -92 q16 4 28 -4" fill="none" stroke="#8d887c" stroke-width="3" stroke-linecap="round" opacity=".45"/>
    <g fill="none" stroke="#25231f" stroke-linecap="round" stroke-linejoin="round">
      <path d="M-56 -16 C-46 -40 -14 -38 -18 -14 C-20 4 -54 6 -56 -16" stroke-width="6"/>
      <path d="M20 -16 C30 -40 60 -32 58 -14 C56 6 24 4 20 -16" stroke-width="5" opacity=".85"/>
      <path d="M-54 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" stroke-width="4.5"/>
    </g>
    <path d="M-44 -62 C-52 -88 -34 -110 -10 -114 C14 -118 32 -102 32 -84 C38 -64 28 -42 8 -36 C-12 -28 -36 -38 -44 -62 Z" fill="#3a3833" opacity=".88"/>
    <path d="M-34 -74 C-34 -96 -12 -110 6 -104 C-10 -98 -24 -86 -26 -68 Z" fill="#f1ebdd" opacity=".75"/>
    <path d="M8 -104 C8 -122 22 -134 40 -132 C54 -130 60 -118 54 -106 L84 -100 L54 -92 C46 -84 32 -84 22 -88 C14 -92 8 -98 8 -104 Z" fill="#33312d"/>
    <path d="M54 -106 L84 -100 L54 -92 Z" fill="#6c675d"/>
    <path d="M20 -116 C36 -128 52 -120 52 -106" fill="none" stroke="#f2ecdf" stroke-width="3" opacity=".5" stroke-dasharray="8 6"/>
    <circle cx="38" cy="-113" r="2.8" fill="#f4eee2"/>
    <path d="M-34 -72 C-12 -58 10 -58 24 -72 C18 -48 -12 -44 -34 -72 Z" fill="#57534b"/>
    <path d="M-58 -36 q10 -8 22 -16 M-52 -28 q8 -6 16 -10" fill="none" stroke="#55524b" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
    <g transform="translate(46 -58) scale(0.7)"><rect width="24" height="24" rx="2" fill="#b43628"/><rect x="3" y="3" width="18" height="18" fill="none" stroke="#f4e9d8" stroke-width="1.5"/><path d="M7 8 h10 M12 6 v12 M7 16 h10" stroke="#f4e9d8" stroke-width="1.8"/></g>
    <path d="M-60 -140 q18 6 30 0" fill="none" stroke="#2a2824" stroke-width="2" stroke-linecap="round" opacity=".55"/>
  `,

  // 13 Ukiyo-e — indigo/cream flat woodblock planes, key lines, curled wave at wheels
  () => `
    <path d="M-62 -10 q10 -26 26 -8 q8 -20 22 -2 q12 -22 26 -2 q10 -20 26 0 q8 -12 22 2 v20 h-122 z" fill="#2b5d9c" stroke="#14263e" stroke-width="3"/>
    <path d="M-46 -16 q8 -10 14 0 M-14 -14 q8 -10 14 0 M18 -16 q8 -10 14 0" fill="none" stroke="#f3e8c9" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="-38" cy="-26" r="18" fill="none" stroke="#14263e" stroke-width="4.5"/>
    <circle cx="38" cy="-26" r="18" fill="none" stroke="#14263e" stroke-width="4.5"/>
    <path d="M-38 -26 L-2 -56 L38 -26 M-2 -56 L27 -56 M-38 -26 L27 -58" fill="none" stroke="#14263e" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M-40 -68 C-48 -95 -30 -116 -8 -118 C14 -120 30 -110 32 -92 C36 -72 28 -52 10 -46 C-10 -38 -34 -44 -40 -68 Z" fill="#3a6aa8" stroke="#14263e" stroke-width="3.4"/>
    <path d="M-34 -72 C-22 -56 8 -54 26 -68 C24 -52 12 -44 -8 -44 C-24 -44 -34 -54 -34 -72 Z" fill="#f3e8c9" stroke="#14263e" stroke-width="2.4"/>
    <path d="M8 -112 C8 -130 22 -142 38 -140 C52 -138 58 -126 54 -116 L86 -109 L54 -101 C46 -93 32 -93 22 -97 C12 -101 8 -106 8 -112 Z" fill="#e8ddc0" stroke="#14263e" stroke-width="3.4"/>
    <path d="M54 -116 L86 -109 L54 -101 Z" fill="#d5a84c" stroke="#14263e" stroke-width="2.6"/>
    <circle cx="38" cy="-121" r="3.4" fill="#14263e"/>
    <path d="M24 -122 q6 -6 12 0" fill="none" stroke="#14263e" stroke-width="2.4"/>
    <path d="M-26 -84 Q-6 -64 20 -82 Q8 -58 -20 -70 Z" fill="#f3e8c9" stroke="#14263e" stroke-width="2.4"/>
    <rect x="-64" y="-156" width="26" height="42" fill="#f3e8c9" stroke="#14263e" stroke-width="2.4"/>
    <rect x="-60" y="-152" width="18" height="34" fill="none" stroke="#c84832" stroke-width="1.4"/>
    <text x="-51" y="-128" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-weight="700" font-size="18" fill="#14263e">驿</text>
    <path d="M52 -148 q12 -10 20 0 q-8 8 -20 0 z" fill="#f3e8c9" stroke="#14263e" stroke-width="1.8"/>
  `,

  // 14 Paper Cut — white cut-paper figure with soft shadow, red backing, hollow details
  () => `
    <g transform="translate(5 6)" opacity=".28">
      <circle cx="-38" cy="-16" r="19" fill="#3a241e"/><circle cx="38" cy="-16" r="19" fill="#3a241e"/>
      <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#3a241e"/>
      <path d="M10 -104 C10 -120 22 -132 38 -130 C50 -128 56 -118 52 -108 L82 -102 L52 -94 C44 -86 32 -86 22 -90 C14 -94 10 -98 10 -104 Z" fill="#3a241e"/>
    </g>
    <path d="M-22 -108 C-58 -104 -70 -72 -48 -52 C-44 -70 -38 -90 -16 -98 Z" fill="#d9483f"/>
    <g fill="#fbf5e8" stroke="#fbf5e8" stroke-width="1.5" stroke-linejoin="round">
      <circle cx="-38" cy="-16" r="19" fill="none" stroke="#fbf5e8" stroke-width="5.5"/>
      <circle cx="38" cy="-16" r="19" fill="none" stroke="#fbf5e8" stroke-width="5.5"/>
      <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#fbf5e8" stroke-width="4.5"/>
      <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z"/>
      <path d="M10 -104 C10 -120 22 -132 38 -130 C50 -128 56 -118 52 -108 L82 -102 L52 -94 C44 -86 32 -86 22 -90 C14 -94 10 -98 10 -104 Z"/>
      <path d="M52 -108 L82 -102 L52 -94 Z"/>
      <path d="M-26 -76 Q-6 -54 20 -74 Q8 -46 -20 -60 Z"/>
    </g>
    <g fill="#d9483f">
      <circle cx="-38" cy="-16" r="5"/><circle cx="38" cy="-16" r="5"/>
      <circle cx="13" cy="-140" r="5"/><circle cx="9" cy="-96" r="5"/><circle cx="-14" cy="-112" r="4"/>
      <circle cx="38" cy="-114" r="4"/>
      <path d="M-20 -70 l4 8 l-8 0 z M-2 -66 l4 8 l-8 0 z M16 -68 l4 8 l-8 0 z"/>
      <path d="M36 -106 l8 -4 l-8 -4 z"/><path d="M58 -102 l8 0 l-8 -4 z"/>
    </g>
    <g fill="#fbf5e8"><circle cx="-38" cy="-16" r="2.4"/><circle cx="38" cy="-16" r="2.4"/><circle cx="-14" cy="-112" r="2"/></g>
    <path d="M-64 -146 l14 8 l-14 8 l4 -8 z M64 -78 l-14 -8 l14 -8 l-4 8 z" fill="#d9483f"/>
  `,

  // 15 Impressionism — built from visible dabs, dappled light, flower hat, soft edges
  () => `
    <g fill="none" stroke-linecap="round">
      ${Array.from({ length: 22 }, (_, k) => {
        const a = (k / 22) * Math.PI * 2;
        const cx = -4 + Math.cos(a) * 33;
        const cy = -74 + Math.sin(a) * 32;
        const col = ['#7eaedb', '#f0a25b', '#e88598', '#91b96c', '#8d80b5', '#f4d178'][k % 6];
        return `<path d="M${cx - 6} ${cy + 2} q6 -7 12 -2" stroke="${col}" stroke-width="7" opacity=".9"/>`;
      }).join('')}
      <path d="M-38 -16 a19 19 0 0 1 34 -12 M-26 2 a19 19 0 0 1 16 -28 M36 -32 a19 19 0 0 1 30 12 M44 2 a19 19 0 0 1 -22 -30" stroke="#35506b" stroke-width="5" opacity=".85"/>
      <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" stroke="#6b5a45" stroke-width="4" opacity=".8"/>
      <path d="M8 -102 q-8 -16 4 -24 q8 -20 26 -16 q14 -10 26 2 q14 4 12 18 q-10 8 -22 2 q-14 10 -32 6 z" fill="#f7f0e0" stroke="#c2b28f" stroke-width="2"/>
      <path d="M40 -104 L78 -98 L44 -90 Z" stroke="#e49a4b" stroke-width="6" fill="#f0b463" opacity=".9"/>
      <path d="M26 -110 q14 -8 26 0" stroke="#6d5a44" stroke-width="3.2"/>
      <circle cx="38" cy="-106" r="3.6" fill="#31465a"/>
      <path d="M-38 -58 q22 -16 42 -8 q-12 18 -38 20 q-14 -2 -4 -12 z" stroke="#e6d6b7" stroke-width="8" fill="#f7f0e0"/>
      <path d="M-52 -130 q10 -8 20 0 M-42 -142 q10 -10 22 -2 M-30 -152 q8 -8 16 0" stroke="#91b96c" stroke-width="5"/>
      <path d="M-42 -130 l-4 10 M-22 -140 l-4 8 M-10 -150 l-4 7" stroke="#4e7a4a" stroke-width="3"/>
    </g>
    <g fill="#e88598">
      <circle cx="-18" cy="-128" r="7"/><circle cx="-6" cy="-136" r="6"/><circle cx="-8" cy="-124" r="5"/>
      <circle cx="-20" cy="-138" r="5"/>
    </g>
    <g fill="#f6d776"><circle cx="-14" cy="-132" r="2.6"/></g>
    <g fill="#fff2bd" opacity=".8"><circle cx="-50" cy="-100" r="4"/><circle cx="56" cy="-66" r="3.4"/><circle cx="-46" cy="-46" r="3"/><circle cx="12" cy="-156" r="3.4"/></g>
  `,

  // 16 Pop Art — thick black contours, Ben-Day dots, yellow body, comic burst
  () => `
    <defs>
      <pattern id="mini-pop-dots" width="9" height="9" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.7" fill="#ff2d55"/><circle cx="6.5" cy="6.5" r="1.4" fill="#1e7fd6"/>
      </pattern>
    </defs>
    <rect x="-64" y="-160" width="128" height="160" fill="#fffdf2" stroke="#141414" stroke-width="3.5"/>
    <polygon points="-62,-86 -44,-110 -48,-136 -26,-128 -10,-154 14,-142 38,-154 40,-130 62,-122 54,-98 66,-76 42,-64 30,-42 -2,-36 -30,-44 -52,-62" fill="#ffe600" stroke="#141414" stroke-width="3.5"/>
    <path d="M-64 -6 H64" stroke="#1e7fd6" stroke-width="7"/>
    <circle cx="-38" cy="-16" r="19" fill="#fffdf2" stroke="#141414" stroke-width="6"/>
    <circle cx="38" cy="-16" r="19" fill="#fffdf2" stroke="#141414" stroke-width="6"/>
    <path d="M-38 -16 L-2 -47 L38 -16 M-2 -47 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#141414" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -108 -8 -110 C14 -112 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#ffe600" stroke="#141414" stroke-width="5"/>
    <path d="M-38 -58 C-42 -82 -26 -98 -8 -100 C6 -78 4 -56 -8 -44 C-22 -36 -34 -42 -38 -58 Z" fill="url(#mini-pop-dots)"/>
    <path d="M10 -104 C10 -120 22 -132 38 -130 C50 -128 56 -118 52 -108 L84 -102 L52 -94 C44 -86 32 -86 22 -90 C14 -94 10 -98 10 -104 Z" fill="#ffe600" stroke="#141414" stroke-width="5"/>
    <path d="M52 -108 L84 -102 L52 -94 Z" fill="#ff2d55" stroke="#141414" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="37" cy="-114" r="4.5" fill="#141414"/>
    <path d="M-26 -74 Q-6 -54 20 -72 Q8 -48 -20 -60 Z" fill="#1e7fd6" stroke="#141414" stroke-width="4"/>
    <g fill="#fffdf2" stroke="#141414" stroke-width="2.5">
      <path d="M-54 -142 l7 14 l14 7 l-14 7 l-7 14 l-7 -14 l-14 -7 l14 -7 z"/>
      <path d="M46 -70 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4 z"/>
    </g>
    <text x="0" y="-162" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-style="italic" font-size="13" fill="#ff2d55" stroke="#141414" stroke-width="2.4" paint-order="stroke">POP!</text>
  `,

  // 17 Graffiti — spray-paint outline, fill highlights, drips and a spray can
  () => `
    <path d="M-64 -2 L-52 -28 L-58 -44 L-40 -52" fill="none" stroke="#141414" stroke-width="4"/>
    <circle cx="-38" cy="-16" r="20" fill="#1b1a1e" stroke="#2de2e6" stroke-width="5"/>
    <circle cx="38" cy="-16" r="20" fill="#1b1a1e" stroke="#ff5d8f" stroke-width="5"/>
    <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#ffd23f" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-40 -60 C-48 -88 -30 -110 -8 -112 C14 -114 32 -102 34 -84 C38 -64 28 -44 10 -38 C-10 -30 -36 -36 -40 -60 Z" fill="#ff5d8f" stroke="#141414" stroke-width="5"/>
    <path d="M-34 -66 C-32 -88 -14 -102 6 -102 C-10 -92 -18 -78 -20 -62 Z" fill="#ffe1ec" opacity=".85"/>
    <path d="M10 -106 C10 -124 24 -136 40 -134 C54 -132 60 -120 54 -108 L86 -102 L54 -94 C46 -86 32 -86 22 -90 C14 -94 10 -98 10 -106 Z" fill="#2de2e6" stroke="#141414" stroke-width="5"/>
    <path d="M54 -108 L86 -102 L54 -94 Z" fill="#ffd23f" stroke="#141414" stroke-width="4"/>
    <circle cx="38" cy="-115" r="4.5" fill="#141414"/>
    <path d="M-26 -74 Q-6 -54 20 -72 Q8 -46 -20 -60 Z" fill="#ffd23f" stroke="#141414" stroke-width="4"/>
    <path d="M-30 -38 v22 a4 4 0 0 0 8 0 V-36 M6 -34 v26 a4.5 4.5 0 0 0 9 0 V-40 M26 -38 v16 a3.5 3.5 0 0 0 7 0 V-44" fill="#ff5d8f" stroke="#141414" stroke-width="3"/>
    <path d="M-52 -18 v14 a3 3 0 0 0 6 0 v-10 M54 -18 v12 a3 3 0 0 0 6 0 v-8" fill="#2de2e6" stroke="#141414" stroke-width="2.4"/>
    <g transform="rotate(18 52 -68)">
      <rect x="46" y="-88" width="16" height="30" rx="3" fill="#f4f4f4" stroke="#141414" stroke-width="3"/>
      <rect x="49" y="-96" width="10" height="9" fill="#ffd23f" stroke="#141414" stroke-width="2.4"/>
      <path d="M44 -96 q9 -4 20 0" stroke="#141414" stroke-width="2.4" fill="none"/>
    </g>
    <g fill="#ffd23f"><circle cx="68" cy="-102" r="2.2"/><circle cx="76" cy="-94" r="1.7"/><circle cx="72" cy="-110" r="1.4"/></g>
    <path d="M-54 -128 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4 z" fill="#2de2e6" stroke="#141414" stroke-width="2.4"/>
  `,

  // 18 Pixel Art — chunky 16-bit sprite, square wheels, stepped silhouette, 4-frame colours
  () => `
    <g shape-rendering="crispEdges">
      <rect x="-64" y="-158" width="128" height="158" fill="#17223b" opacity=".92"/>
      <rect x="-60" y="-144" width="34" height="4" fill="#7de3ff"/><rect x="30" y="-150" width="24" height="4" fill="#7de3ff"/>
      <!-- blocky wheels -->
      <g fill="#facc15" stroke="#0e172b" stroke-width="3">
        <rect x="-52" y="-28" width="28" height="28"/><rect x="-48" y="-32" width="20" height="4"/><rect x="-48" y="0" width="20" height="4"/>
        <rect x="24" y="-28" width="28" height="28"/><rect x="28" y="-32" width="20" height="4"/><rect x="28" y="0" width="20" height="4"/>
      </g>
      <rect x="-42" y="-18" width="8" height="8" fill="#0e172b"/><rect x="34" y="-18" width="8" height="8" fill="#0e172b"/>
      <!-- frame -->
      <path d="M-38 -28 L-6 -58 L-6 -28 L-38 -28 M-6 -58 L28 -58 L38 -28 M-6 -58 L26 -58" fill="none" stroke="#e9eef7" stroke-width="5"/>
      <!-- stepped body -->
      <rect x="-34" y="-96" width="58" height="38" fill="#4ade80"/>
      <rect x="-42" y="-104" width="66" height="14" fill="#4ade80"/>
      <rect x="-42" y="-62" width="66" height="10" fill="#22a85a"/>
      <rect x="-30" y="-112" width="38" height="12" fill="#f5f5f5"/>
      <rect x="-20" y="-122" width="34" height="12" fill="#f5f5f5"/>
      <!-- head -->
      <rect x="8" y="-132" width="34" height="30" fill="#f5f5f5"/>
      <rect x="4" y="-126" width="8" height="18" fill="#f5f5f5"/>
      <rect x="30" y="-140" width="10" height="10" fill="#f5f5f5"/>
      <!-- beak -->
      <rect x="42" y="-126" width="24" height="8" fill="#f97316"/>
      <rect x="42" y="-118" width="16" height="8" fill="#fb923c"/>
      <!-- eye -->
      <rect x="26" y="-124" width="7" height="7" fill="#0e172b"/>
      <!-- wing -->
      <rect x="-14" y="-82" width="26" height="8" fill="#22a85a"/>
      <rect x="-22" y="-74" width="18" height="8" fill="#16a34a"/>
      <!-- red scarf -->
      <rect x="4" y="-104" width="12" height="8" fill="#ef4444"/>
      <rect x="-8" y="-98" width="10" height="8" fill="#dc2626"/>
      <!-- HUD hearts -->
      <g fill="#ff6b6b"><rect x="-58" y="-150" width="8" height="10"/><rect x="-48" y="-150" width="8" height="10"/><rect x="-54" y="-142" width="10" height="6"/></g>
    </g>
  `,

  // 19 Cyberpunk — neon outline, glowing visor, holographic panel, rain
  () => `
    <defs>
      <filter id="mini-cyber-glow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <rect x="-64" y="-160" width="128" height="160" rx="4" fill="#0c0a1a" stroke="#2b2455" stroke-width="2"/>
    <g stroke="#22f5ff" stroke-width="1" opacity=".25"><path d="M-64 -130 H64 M-64 -100 H64 M-64 -70 H64 M-64 -40 H64"/></g>
    <g stroke="#b9f8ff" stroke-width="1.4" opacity=".45"><path d="M-48 -158 l-6 22 M-20 -158 l-6 22 M8 -158 l-6 22 M36 -158 l-6 22"/></g>
    <g filter="url(#mini-cyber-glow)" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="-38" cy="-16" r="19" stroke="#22f5ff" stroke-width="4"/>
      <circle cx="38" cy="-16" r="19" stroke="#ff2bd6" stroke-width="4"/>
      <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" stroke="#22f5ff" stroke-width="3.6"/>
      <path d="M-40 -60 C-48 -88 -30 -110 -8 -112 C14 -114 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="#171233" stroke="#ff2bd6" stroke-width="3.6"/>
      <path d="M10 -106 C10 -123 23 -135 39 -133 C52 -131 58 -120 54 -109 L86 -103 L54 -95 C46 -87 32 -87 22 -91 C14 -95 10 -99 10 -106 Z" fill="#171233" stroke="#22f5ff" stroke-width="3.6"/>
      <path d="M54 -109 L86 -103 L54 -95 Z" fill="#241a45" stroke="#ff2bd6" stroke-width="2.6"/>
    </g>
    <rect x="20" y="-118" width="38" height="12" rx="5" fill="#22f5ff" opacity=".85" filter="url(#mini-cyber-glow)"/>
    <path d="M25 -112 H52" stroke="#fff" stroke-width="2.4"/>
    <path d="M-28 -76 Q-6 -54 20 -74 Q8 -48 -20 -60 Z" fill="#1e1840" stroke="#ff2bd6" stroke-width="3"/>
    <rect x="-58" y="-148" width="44" height="18" rx="2" fill="none" stroke="#ff2bd6" stroke-width="1.8"/>
    <text x="-54" y="-135" font-family="Consolas,monospace" font-size="8" fill="#ff2bd6">NEO-22</text>
    <circle cx="50" cy="-46" r="3" fill="#22f5ff" filter="url(#mini-cyber-glow)"/>
    <path d="M54 -54 v10 M-54 -44 v12" stroke="#ff2bd6" stroke-width="2.4" stroke-linecap="round"/>
  `,

  // 20 Vaporwave — marble pelican, wireframe grid, pink sun, palm, window chrome
  () => `
    <defs>
      <linearGradient id="mini-vapor-marble" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff6fb"/><stop offset=".45" stop-color="#ffd1ec"/><stop offset=".75" stop-color="#bff3ff"/><stop offset="1" stop-color="#e7c8ff"/>
      </linearGradient>
      <linearGradient id="mini-vapor-sun" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffe66d"/><stop offset="1" stop-color="#ff71ce"/>
      </linearGradient>
    </defs>
    <rect x="-64" y="-160" width="128" height="160" rx="3" fill="#1a1040" stroke="#ff71ce" stroke-width="2.4"/>
    <g opacity=".85">
      <path d="M-64 -128 H64 M-64 -112 H64 M-64 -96 H64" stroke="#2c1b66" stroke-width="1.2"/>
      <rect x="-64" y="-142" width="128" height="14" fill="#2a1a63"/>
      <circle cx="-56" cy="-135" r="3" fill="#ff71ce"/><circle cx="-46" cy="-135" r="3" fill="#01cdfe"/><circle cx="-36" cy="-135" r="3" fill="#05ffa1"/>
      <text x="-28" y="-132" font-family="Consolas,monospace" font-size="8" fill="#89d7ff">PELICAN.EXE</text>
    </g>
    <circle cx="22" cy="-96" r="34" fill="url(#mini-vapor-sun)" opacity=".9"/>
    <path d="M-10 -86 H54 M-6 -78 H50 M-2 -70 H46 M2 -62 H42" stroke="#1a1040" stroke-width="3"/>
    <g fill="none" stroke="#ff71ce" stroke-width="1.8" opacity=".8">
      <path d="M-64 -44 H64 M-56 -36 H56 M-46 -28 H46 M-34 -20 H34 M-20 -12 H20 M-4 -4 H4"/>
      <path d="M0 -44 L-48 -4 M0 -44 L-22 -4 M0 -44 L0 -4 M0 -44 L22 -4 M0 -44 L48 -4"/>
    </g>
    <path d="M-54 -46 q-4 -34 8 -48 q2 22 -2 46 M-58 -78 q-16 -10 -24 -28 q18 4 26 18 M-48 -96 q-6 -20 4 -34 q10 14 6 32" fill="none" stroke="#05ffa1" stroke-width="4.5" stroke-linecap="round"/>
    <g fill="none" stroke="#ff71ce" stroke-width="3.5">
      <circle cx="-38" cy="-16" r="19" stroke="#01cdfe"/><circle cx="38" cy="-16" r="19" stroke="#ff71ce"/>
      <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" stroke="#fff6fb"/>
    </g>
    <path d="M-40 -60 C-48 -88 -30 -110 -8 -112 C14 -114 30 -102 32 -84 C36 -64 28 -44 10 -38 C-10 -30 -34 -36 -40 -60 Z" fill="url(#mini-vapor-marble)" stroke="#fff" stroke-width="2.4"/>
    <path d="M10 -106 C10 -123 23 -135 39 -133 C52 -131 58 -120 54 -109 L86 -103 L54 -95 C46 -87 32 -87 22 -91 C14 -95 10 -99 10 -106 Z" fill="url(#mini-vapor-marble)" stroke="#fff" stroke-width="2.4"/>
    <path d="M54 -109 L86 -103 L54 -95 Z" fill="#01cdfe" stroke="#fff" stroke-width="2"/>
    <circle cx="38" cy="-114" r="3.6" fill="#5a238a"/>
    <path d="M-28 -76 Q-6 -54 20 -74 Q8 -48 -20 -60 Z" fill="#ffffff" opacity=".55" stroke="#fff" stroke-width="2"/>
    <path d="M-22 -88 q10 -4 18 2 M-6 -56 q12 4 22 -4" stroke="#b48ad8" stroke-width="2" fill="none" opacity=".7"/>
    <text x="0" y="6" text-anchor="middle" font-family="Consolas,monospace" font-size="7.5" fill="#ff9ee0" letter-spacing="1">ＡＥＳＴＨＥＴＩＣ</text>
  `,

  // 21 Glitch Art — RGB-split silhouette, torn horizontal bands, pixel artefacts
  () => `
    <g shape-rendering="crispEdges">
      <rect x="-64" y="-160" width="128" height="160" fill="#0c0b10"/>
      <g opacity=".85">
        <rect x="-64" y="-146" width="128" height="8" fill="#17151e"/><rect x="-64" y="-108" width="128" height="5" fill="#1b1924"/>
        <rect x="-64" y="-60" width="128" height="9" fill="#15131c"/><rect x="-64" y="-22" width="128" height="6" fill="#1b1924"/>
      </g>
      <!-- offset channel copies -->
      <g transform="translate(-7 -2)" opacity=".8">
        <circle cx="-34" cy="-16" r="18" fill="none" stroke="#00f0ff" stroke-width="5"/>
        <circle cx="42" cy="-16" r="18" fill="none" stroke="#00f0ff" stroke-width="5"/>
        <path d="M-38 -60 C-46 -88 -28 -110 -6 -112 C16 -114 32 -102 34 -84 C38 -64 30 -44 12 -38 C-8 -30 -32 -36 -38 -60 Z" fill="#00f0ff"/>
        <path d="M12 -104 C12 -121 25 -133 41 -131 C54 -129 60 -118 56 -107 L88 -101 L56 -93 C48 -85 34 -85 24 -89 C16 -93 12 -97 12 -104 Z" fill="#00f0ff"/>
        <path d="M56 -107 L88 -101 L56 -93 Z" fill="#00f0ff"/>
      </g>
      <g transform="translate(7 3)" opacity=".8">
        <circle cx="-34" cy="-16" r="18" fill="none" stroke="#ff2e63" stroke-width="5"/>
        <circle cx="42" cy="-16" r="18" fill="none" stroke="#ff2e63" stroke-width="5"/>
        <path d="M-38 -60 C-46 -88 -28 -110 -6 -112 C16 -114 32 -102 34 -84 C38 -64 30 -44 12 -38 C-8 -30 -32 -36 -38 -60 Z" fill="#ff2e63"/>
        <path d="M12 -104 C12 -121 25 -133 41 -131 C54 -129 60 -118 56 -107 L88 -101 L56 -93 C48 -85 34 -85 24 -89 C16 -93 12 -97 12 -104 Z" fill="#ff2e63"/>
        <path d="M56 -107 L88 -101 L56 -93 Z" fill="#ff2e63"/>
      </g>
      <!-- main white/black fragmented body -->
      <path d="M-38 -60 C-46 -88 -28 -110 -6 -112 C16 -114 32 -102 34 -84 C38 -64 30 -44 12 -38 C-8 -30 -32 -36 -38 -60 Z" fill="#e8e5f2"/>
      <path d="M12 -104 C12 -121 25 -133 41 -131 C54 -129 60 -118 56 -107 L88 -101 L56 -93 C48 -85 34 -85 24 -89 C16 -93 12 -97 12 -104 Z" fill="#e8e5f2"/>
      <path d="M56 -107 L88 -101 L56 -93 Z" fill="#b9b4c9"/>
      <circle cx="39" cy="-114" r="4.2" fill="#0c0b10"/>
      <path d="M-38 -16 L-2 -48 L38 -16 M-2 -48 L27 -48 M-38 -16 L27 -50" fill="none" stroke="#f1eff7" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="-34" cy="-16" r="18" fill="none" stroke="#f1eff7" stroke-width="4.5"/>
      <circle cx="42" cy="-16" r="18" fill="none" stroke="#f1eff7" stroke-width="4.5"/>
      <!-- torn bands & blocks -->
      <rect x="-64" y="-128" width="128" height="7" fill="#0c0b10"/>
      <rect x="-64" y="-128" width="128" height="7" fill="none" stroke="#00f0ff" stroke-width="1.5" transform="translate(6 0)"/>
      <rect x="-64" y="-82" width="128" height="5" fill="#0c0b10"/>
      <rect x="-64" y="-82" width="128" height="5" fill="none" stroke="#ff2e63" stroke-width="1.5" transform="translate(-5 0)"/>
      <rect x="-64" y="-42" width="128" height="8" fill="#0c0b10"/>
      <rect x="-64" y="-42" width="128" height="8" fill="none" stroke="#00f0ff" stroke-width="1.5" transform="translate(5 0)"/>
      <g fill="#f1eff7"><rect x="-58" y="-152" width="8" height="4"/><rect x="-46" y="-152" width="12" height="4"/><rect x="28" y="-64" width="18" height="4"/><rect x="48" y="-64" width="8" height="4"/><rect x="-42" y="-36" width="22" height="3"/></g>
      <g fill="#ff2e63"><rect x="54" y="-144" width="6" height="6"/><rect x="-58" y="-72" width="10" height="3"/></g>
      <g fill="#00f0ff"><rect x="-52" y="-70" width="6" height="6"/><rect x="36" y="-154" width="16" height="3"/></g>
      <text x="0" y="5" text-anchor="middle" font-family="Consolas,monospace" font-size="7" fill="#ff2e63" letter-spacing="1.5">ERR//22</text>
    </g>
  `,
];

export function miniPelicanMarkup(index) {
  const fn = MINIS[index] || MINIS[0];
  return fn();
}

export const MINI_COUNT = MINIS.length;