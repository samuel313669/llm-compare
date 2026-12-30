(function (global) {
  'use strict';

  const BAR = global.MIDNIGHT_BAR;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Parchment-friendly visible tints so clear spirits and carbonated mixers
  // stay distinguishable inside the vintage ink-and-wash glass illustration.
  const PARCHMENT_TINTS = {
    gin: '#b9dfe6',
    whiteRum: '#e6dfc2',
    bourbon: '#c96f1f',
    tequila: '#e4cf86',
    campari: '#d41f35',
    sweetVermouth: '#7e1e20',
    dryVermouth: '#c8d094',
    cointreau: '#efc484',
    bitters: '#6e1a12',
    limeJuice: '#a6d64e',
    simpleSyrup: '#e3cc7c',
    tonicWater: '#9de0ef',
    sodaWater: '#bdd8f5',
    cola: '#4a2112',
  };

  function getLiquidTint(ing) {
    if (!ing) return '#c8b89a';
    return PARCHMENT_TINTS[ing.id] || ing.color || ing.labelAccent || '#c8b89a';
  }

  function getSwatchBg(ing) {
    if (!ing) return '#999';
    return PARCHMENT_TINTS[ing.id] || ing.labelAccent || ing.color || '#999';
  }

  function getGlassSvgIcon(glassId) {
    if (glassId === 'highball') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
        + '<path d="M7 3h10l-1 18H8L7 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
        + '<path d="M7.6 9h8.8" stroke="currentColor" stroke-width="1.2" opacity="0.6"/>'
        + '<path d="M8 18h8" stroke="currentColor" stroke-width="1.6"/>'
        + '</svg>';
    }
    if (glassId === 'rocks') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
        + '<path d="M5 7h14l-1.2 13H6.2L5 7z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
        + '<path d="M6.4 17h11.2" stroke="currentColor" stroke-width="1.8"/>'
        + '<rect x="9" y="10" width="6" height="5" rx="1" stroke="currentColor" stroke-width="1.1" opacity="0.65"/>'
        + '</svg>';
    }
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
      + '<path d="M4 6h16c-1 5-4 8-8 8S5 11 4 6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
      + '<path d="M12 14v6M8 20h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
      + '</svg>';
  }

  function getIceSvgIcon(iceId) {
    if (iceId === 'largeCube') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
        + '<rect x="5" y="5" width="14" height="14" rx="2.5" stroke="currentColor" stroke-width="1.6"/>'
        + '<path d="M8 9h4M8 12h2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>'
        + '</svg>';
    }
    if (iceId === 'crushed') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
        + '<polygon points="7,6 11,5 12,9 8,10" stroke="currentColor" stroke-width="1.3"/>'
        + '<polygon points="14,7 19,8 17,12 13,11" stroke="currentColor" stroke-width="1.3"/>'
        + '<polygon points="6,13 10,12 11,17 7,18" stroke="currentColor" stroke-width="1.3"/>'
        + '<polygon points="13,14 18,15 16,19 12,18" stroke="currentColor" stroke-width="1.3"/>'
        + '</svg>';
    }
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
      + '<rect x="4" y="6" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.4" transform="rotate(-10 8 10)"/>'
      + '<rect x="11" y="10" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.4" transform="rotate(8 15 14)"/>'
      + '</svg>';
  }

  function getMethodSvgIcon(method) {
    if (method === 'shake') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
        + '<path d="M8.5 7h7l-1.5 13h-4L8.5 7z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
        + '<path d="M9.5 7l1-3h3l1 3" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
        + '<path d="M4.5 9l1.8 1.2M4.2 13l2 .3M19.5 9l-1.8 1.2M19.8 13l-2 .3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'
        + '</svg>';
    }
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">'
      + '<path d="M16 4l-6.5 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
      + '<ellipse cx="8.8" cy="18.6" rx="2.2" ry="1.3" transform="rotate(-22 8.8 18.6)" stroke="currentColor" stroke-width="1.4"/>'
      + '<path d="M12 7.5a5 2.5 0 0 1 5 2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>'
      + '</svg>';
  }

  function getGarnishMiniIcon(garnishId) {
    const g = BAR.GARNISH_TYPES[garnishId];
    if (!g) return '';
    if (garnishId === 'lime') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<path d="M3 13A8 8 0 0 1 17 13Z" fill="#6ec94b" stroke="#2f6620" stroke-width="1.2"/>'
        + '<path d="M5 12.4A6 6 0 0 1 15 12.4Z" fill="#d6f5b0"/>'
        + '<path d="M10 12.4L7.5 8M10 12.4L10 6.8M10 12.4L12.5 8" stroke="#6ec94b" stroke-width="0.9"/>'
        + '</svg>';
    }
    if (garnishId === 'mint') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<path d="M10 17V7" stroke="#1e6e3a" stroke-width="1.4" stroke-linecap="round"/>'
        + '<path d="M10 11C5 11 4 7 7 5.5C9 5 10 7.5 10 11Z" fill="#2fa85b" stroke="#1e6e3a" stroke-width="0.9"/>'
        + '<path d="M10 11C15 11 16 7 13 5.5C11 5 10 7.5 10 11Z" fill="#46bd6e" stroke="#1e6e3a" stroke-width="0.9"/>'
        + '<path d="M10 8C8.5 5 9 2.5 10 2C11 2.5 11.5 5 10 8Z" fill="#7ce09b" stroke="#1e6e3a" stroke-width="0.9"/>'
        + '</svg>';
    }
    if (garnishId === 'orangePeel') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<path d="M4 13c2-6 6-7 8-3s4 2 4-3" fill="none" stroke="#f28b20" stroke-width="3" stroke-linecap="round"/>'
        + '<path d="M4 13c2-6 6-7 8-3s4 2 4-3" fill="none" stroke="#ffd080" stroke-width="1" stroke-linecap="round"/>'
        + '</svg>';
    }
    if (garnishId === 'cherry') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<path d="M11 10C11.5 6 13.5 4 15.5 3.5" fill="none" stroke="#5b3216" stroke-width="1.3" stroke-linecap="round"/>'
        + '<circle cx="9.5" cy="12.5" r="4.8" fill="#b81d38" stroke="#6c0d1f" stroke-width="1"/>'
        + '<circle cx="7.8" cy="10.8" r="1.4" fill="#ff8ea2"/>'
        + '</svg>';
    }
    if (garnishId === 'olive') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<line x1="3" y1="16" x2="17" y2="4" stroke="#99773a" stroke-width="1.3" stroke-linecap="round"/>'
        + '<ellipse cx="10" cy="10" rx="5.2" ry="3.8" transform="rotate(-35 10 10)" fill="#889c3e" stroke="#4d5c1e" stroke-width="1"/>'
        + '<circle cx="11.8" cy="8.6" r="1.3" fill="#d84141"/>'
        + '</svg>';
    }
    if (garnishId === 'saltRim') {
      return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">'
        + '<path d="M3 10h14" stroke="#8a795d" stroke-width="1.5" stroke-linecap="round"/>'
        + '<circle cx="5" cy="8.6" r="1.1" fill="#ffffff" stroke="#a69c8a" stroke-width="0.6"/>'
        + '<circle cx="8" cy="8.1" r="1.2" fill="#f5f3ee" stroke="#a69c8a" stroke-width="0.6"/>'
        + '<circle cx="11.3" cy="8.5" r="1.1" fill="#ffffff" stroke="#a69c8a" stroke-width="0.6"/>'
        + '<circle cx="14.5" cy="8.3" r="1.2" fill="#f5f3ee" stroke="#a69c8a" stroke-width="0.6"/>'
        + '</svg>';
    }
    return '';
  }

  function renderGlassIllustrationSVG(recipe) {
    const glass = BAR.GLASS_TYPES[recipe.glass] || BAR.GLASS_TYPES.highball;
    const safeId = String(recipe.id || 'drink').replace(/[^a-zA-Z0-9_-]/g, '');
    const clipId = `book-clip-${safeId}`;
    const sheenId = `book-sheen-${safeId}`;

    // Cavity bounds and outer glass outline per glass type
    let cavityTop = 30;
    let cavityBottom = 154;
    let rimLeft = 77;
    let rimRight = 143;
    let cavityPath = '';
    let outerPath = '';
    let basePath = '';
    let rimPath = '';
    let tickX = 68;
    let fillFraction = 0.68;

    if (recipe.glass === 'highball') {
      cavityTop = 30;
      cavityBottom = 153;
      rimLeft = 76;
      rimRight = 144;
      cavityPath = 'M80,30 L140,30 L135,153 L85,153 Z';
      outerPath = 'M76,26 L144,26 L138,167 Q110,171 82,167 Z';
      basePath = 'M85,153 L135,153 L137.5,165 Q110,168.5 82.5,165 Z';
      rimPath = 'M76,26 Q110,30 144,26';
      tickX = 71;
      fillFraction = Math.max(0.56, Math.min(0.84, 0.28 + (recipe.totalMl / glass.maxCapacity) * 0.62));
    } else if (recipe.glass === 'rocks') {
      cavityTop = 58;
      cavityBottom = 146;
      rimLeft = 65;
      rimRight = 155;
      cavityPath = 'M70,58 L150,58 L145,146 L75,146 Z';
      outerPath = 'M65,54 L155,54 L148,164 Q110,169 72,164 Z';
      basePath = 'M75,146 L145,146 L147.2,162 Q110,166.5 72.8,162 Z';
      rimPath = 'M65,54 Q110,58 155,54';
      tickX = 60;
      fillFraction = Math.max(0.48, Math.min(0.76, 0.34 + (recipe.totalMl / glass.maxCapacity) * 0.52));
    } else {
      // coupe / margarita
      cavityTop = 54;
      cavityBottom = 110;
      rimLeft = 48;
      rimRight = 172;
      cavityPath = 'M53,54 L167,54 C162,89 141,105 117,110 L103,110 C79,105 58,89 53,54 Z';
      outerPath = 'M48,50 L172,50 C166,91 143,108 116,113 L115,156 L142,163 Q110,168 78,163 L105,156 L104,113 C77,108 54,91 48,50 Z';
      basePath = 'M78,163 Q110,167.5 142,163 L142,166 Q110,170.5 78,166 Z';
      rimPath = 'M48,50 Q110,55 172,50';
      tickX = 42;
      fillFraction = Math.max(0.68, Math.min(0.78, 0.56 + (recipe.totalMl / glass.maxCapacity) * 0.34));
    }

    const cavityHeight = cavityBottom - cavityTop;
    const liquidHeight = cavityHeight * fillFraction;
    const liquidTopY = cavityBottom - liquidHeight;

    // Sort ingredients by density descending so heavier syrups/liqueurs settle at bottom
    const totalAmt = recipe.ingredients.reduce((s, item) => s + item.amount, 0) || recipe.totalMl || 1;
    const ordered = recipe.ingredients
      .map((item, idx) => ({
        item,
        idx,
        ing: BAR.INGREDIENTS[item.id] || null,
      }))
      .sort((a, b) => {
        const da = a.ing ? a.ing.density : 1;
        const db = b.ing ? b.ing.density : 1;
        if (db !== da) return db - da;
        return a.idx - b.idx;
      });

    // Build ratio bands from bottom up inside clipPath
    let cursorY = cavityBottom;
    const bands = [];
    const dividers = [];
    let hasCarbonation = false;

    ordered.forEach((entry, i) => {
      const share = entry.item.amount / totalAmt;
      const bandH = Math.max(5, liquidHeight * share);
      const yTop = i === ordered.length - 1 ? liquidTopY : Math.max(liquidTopY, cursorY - bandH);
      const h = Math.max(0, cursorY - yTop);
      const fill = getLiquidTint(entry.ing);
      if (entry.ing && entry.ing.carbonation > 0) hasCarbonation = true;

      bands.push(
        `<rect x="30" y="${yTop.toFixed(1)}" width="160" height="${(h + 0.6).toFixed(1)}" fill="${esc(fill)}" opacity="0.88"/>`
      );
      if (i > 0) {
        dividers.push(
          `<line x1="40" y1="${cursorY.toFixed(1)}" x2="180" y2="${cursorY.toFixed(1)}" stroke="#5c462e" stroke-width="0.65" stroke-dasharray="3,2.5" opacity="0.45"/>`
        );
      }
      cursorY = yTop;
    });

    // Surface meniscus ellipse
    const surfaceLine = `<ellipse cx="110" cy="${liquidTopY.toFixed(1)}" rx="64" ry="${recipe.glass === 'coupe' ? '3.4' : '2.8'}" fill="#ffffff" opacity="0.35"/>`
      + `<line x1="40" y1="${liquidTopY.toFixed(1)}" x2="180" y2="${liquidTopY.toFixed(1)}" stroke="#5c462e" stroke-width="0.8" opacity="0.42"/>`;

    // Carbonation bubbles
    let bubblesHtml = '';
    if (hasCarbonation) {
      const coords = [
        [92, 0.2], [104, 0.42], [118, 0.16], [126, 0.55], [97, 0.72],
        [111, 0.82], [123, 0.3], [88, 0.52], [107, 0.62], [116, 0.48],
        [100, 0.32], [128, 0.78], [95, 0.88],
      ];
      bubblesHtml = coords
        .map(([bx, frac], idx) => {
          const by = cavityBottom - liquidHeight * frac;
          const r = 1.2 + (idx % 3) * 0.65;
          return `<circle cx="${bx}" cy="${by.toFixed(1)}" r="${r.toFixed(1)}" fill="#ffffff" fill-opacity="0.68" stroke="#6c8fa0" stroke-width="0.45"/>`;
        })
        .join('');
    }

    // Ice inside glass (or frost badge for strained coupe recipes)
    const isStrained = Boolean(recipe.strainOnShake || recipe.strainOnStir);
    let iceInsideHtml = '';
    if (!isStrained) {
      if (recipe.ice === 'largeCube') {
        const cubeY = Math.max(liquidTopY - 8, cavityTop + 14);
        iceInsideHtml = `<g transform="rotate(-4 110 ${(cubeY + 26).toFixed(1)})">`
          + `<rect x="85" y="${cubeY.toFixed(1)}" width="50" height="48" rx="6" fill="#ffffff" fill-opacity="0.34" stroke="#6b563c" stroke-width="1.05" stroke-opacity="0.58"/>`
          + `<path d="M91,${(cubeY + 10).toFixed(1)} L108,${(cubeY + 7).toFixed(1)} L95,${(cubeY + 26).toFixed(1)} Z" fill="#ffffff" fill-opacity="0.48"/>`
          + `<path d="M92,${(cubeY + 39).toFixed(1)} L126,${(cubeY + 39).toFixed(1)}" stroke="#ffffff" stroke-width="1.4" stroke-opacity="0.45" stroke-linecap="round"/>`
          + `</g>`;
      } else if (recipe.ice === 'crushed') {
        const shards = [];
        const rows = 5;
        for (let r = 0; r < rows; r++) {
          const yBase = liquidTopY - 4 + r * ((liquidHeight + 4) / rows);
          for (let c = 0; c < 4; c++) {
            const xBase = 84 + c * 13 + ((r % 2) * 5);
            const sz = 9 + ((r + c) % 3) * 2;
            const rot = ((r * 37 + c * 29) % 50) - 25;
            shards.push(
              `<rect x="${xBase}" y="${yBase.toFixed(1)}" width="${sz}" height="${(sz * 0.78).toFixed(1)}" rx="1.6" `
              + `transform="rotate(${rot} ${xBase + sz / 2} ${(yBase + sz / 2).toFixed(1)})" `
              + `fill="#f4fbff" fill-opacity="0.44" stroke="#5f7682" stroke-width="0.65" stroke-opacity="0.5"/>`
            );
          }
        }
        iceInsideHtml = shards.join('');
      } else if (recipe.ice === 'cube') {
        const y0 = Math.max(liquidTopY - 6, cavityTop + 6);
        const cubes = [
          [88, y0, -14, 21],
          [110, y0 + 2, 12, 22],
          [92, y0 + 24, 9, 20],
          [113, y0 + 27, -11, 20],
        ];
        if (recipe.glass === 'highball') {
          cubes.push([99, y0 + 50, -6, 21]);
        }
        iceInsideHtml = cubes
          .filter(([, cy]) => cy < cavityBottom - 16)
          .map(([cx, cy, rot, s]) => (
            `<g transform="rotate(${rot} ${cx + s / 2} ${cy + s / 2})">`
            + `<rect x="${cx}" y="${cy}" width="${s}" height="${s}" rx="3" fill="#ffffff" fill-opacity="0.34" stroke="#6d5c45" stroke-width="0.9" stroke-opacity="0.55"/>`
            + `<path d="M${cx + 4},${cy + 5} L${cx + s - 6},${cy + 4}" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.62"/>`
            + `</g>`
          ))
          .join('');
      }
    } else {
      // Strained chilled coupe: delicate chill shimmer along bowl
      iceInsideHtml = `<path d="M67,72 Q76,91 96,100" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>`
        + `<path d="M150,70 Q144,85 132,96" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.35"/>`;
    }

    // Small engraved vintage medallion for strained drinks showing ice used in prep
    const strainedBadge = isStrained
      ? `<g transform="translate(22, 114)">`
        + `<circle cx="18" cy="18" r="17" fill="#efe3c4" stroke="#8f6c3d" stroke-width="1" stroke-dasharray="2.5,2"/>`
        + `<rect x="10" y="9" width="9" height="9" rx="1.6" fill="#d9eef5" stroke="#5d7380" stroke-width="0.9" transform="rotate(-12 14.5 13.5)"/>`
        + `<rect x="17" y="13" width="9" height="9" rx="1.6" fill="#e9f6fa" stroke="#5d7380" stroke-width="0.9" transform="rotate(10 21.5 17.5)"/>`
        + `<text x="18" y="31" text-anchor="middle" font-size="6.4" fill="#6b4e2b" font-family="serif">${recipe.strainOnShake ? '摇后滤冰' : '搅后滤冰'}</text>`
        + `</g>`
      : '';

    // Engraved capacity scale marks
    const scaleMarks = [0.25, 0.5, 0.75]
      .map((f) => {
        const y = cavityBottom - cavityHeight * f;
        return `<line x1="${tickX}" y1="${y.toFixed(1)}" x2="${tickX + 5}" y2="${y.toFixed(1)}" stroke="#7a5f3b" stroke-width="0.85" opacity="0.55"/>`;
      })
      .join('');

    // Garnish artwork around the glass rim
    const garnishes = recipe.garnishes || [];
    let garnishHtml = '';
    if (garnishes.includes('saltRim')) {
      const saltDots = [];
      for (let sx = rimLeft + 2; sx <= rimRight - 2; sx += 5.5) {
        const t = (sx - rimLeft) / (rimRight - rimLeft);
        const curveY = 50 + Math.sin(t * Math.PI) * 2.4;
        const r = 1.6 + ((Math.round(sx) % 3) * 0.45);
        saltDots.push(
          `<circle cx="${sx.toFixed(1)}" cy="${(curveY - 1.2).toFixed(1)}" r="${r.toFixed(1)}" fill="#ffffff" stroke="#9e927d" stroke-width="0.55"/>`
        );
      }
      garnishHtml += `<g class="svg-salt-rim">${saltDots.join('')}</g>`;
    }
    if (garnishes.includes('mint')) {
      const mx = recipe.glass === 'highball' ? 98 : 88;
      const my = recipe.glass === 'highball' ? 28 : 54;
      garnishHtml += `<g transform="translate(${mx}, ${my + 4})">`
        + `<path d="M8,16 Q4,2 -1,-9" fill="none" stroke="#1e6b37" stroke-width="1.6" stroke-linecap="round"/>`
        + `<path d="M4,6 C-8,6 -12,-1 -8,-6 C-3,-7 2,-1 4,6 Z" fill="#2fa85b" stroke="#1b5c30" stroke-width="0.9"/>`
        + `<path d="M4,6 C15,4 18,-3 13,-8 C8,-9 4,-2 4,6 Z" fill="#44bd6c" stroke="#1b5c30" stroke-width="0.9"/>`
        + `<path d="M1,-2 C-4,-8 -3,-14 1,-16 C5,-14 6,-8 1,-2 Z" fill="#70d88f" stroke="#1b5c30" stroke-width="0.9"/>`
        + `<path d="M1,-2 L-4,-9 M4,6 L-4,0 M4,6 L12,-1" stroke="#b9f3c7" stroke-width="0.65" opacity="0.75"/>`
        + `</g>`;
    }
    if (garnishes.includes('lime')) {
      const lx = rimRight - 4;
      const ly = recipe.glass === 'highball' ? 26 : 52;
      garnishHtml += `<g transform="translate(${lx}, ${ly}) rotate(18)">`
        + `<path d="M-16,4 A16,16 0 0 1 16,4 Z" fill="#5fb83d" stroke="#2d611b" stroke-width="1.1"/>`
        + `<path d="M-13,2.5 A13,13 0 0 1 13,2.5 Z" fill="#e5f7c6"/>`
        + `<path d="M-11,2 A11,11 0 0 1 11,2 Z" fill="#a2de5d"/>`
        + `<path d="M0,2 L-7,-5 M0,2 L0,-8 M0,2 L7,-5" stroke="#e5f7c6" stroke-width="1.1"/>`
        + `</g>`;
    }
    if (garnishes.includes('orangePeel')) {
      const ox = recipe.glass === 'rocks' ? 132 : 140;
      const oy = recipe.glass === 'rocks' ? 50 : 44;
      garnishHtml += `<g transform="translate(${ox}, ${oy})">`
        + `<path d="M-8,16 C-12,3 2,-4 8,3 C13,8 19,-1 15,-10" fill="none" stroke="#ea7f17" stroke-width="5" stroke-linecap="round"/>`
        + `<path d="M-8,16 C-12,3 2,-4 8,3 C13,8 19,-1 15,-10" fill="none" stroke="#ffd27d" stroke-width="1.4" stroke-linecap="round"/>`
        + `</g>`;
    }
    if (garnishes.includes('olive')) {
      garnishHtml += `<g>`
        + `<line x1="78" y1="32" x2="148" y2="78" stroke="#9b7838" stroke-width="1.6" stroke-linecap="round"/>`
        + `<circle cx="77" cy="31" r="2.8" fill="#c9a14e" stroke="#6c501e" stroke-width="0.8"/>`
        + `<ellipse cx="111" cy="54" rx="10" ry="7.2" transform="rotate(33 111 54)" fill="#889c3e" stroke="#4c591d" stroke-width="1.1"/>`
        + `<circle cx="116" cy="57" r="2.6" fill="#d84141"/>`
        + `<ellipse cx="107" cy="50.5" rx="3" ry="1.4" transform="rotate(33 107 50.5)" fill="#c4d67c" opacity="0.7"/>`
        + `</g>`;
    }
    if (garnishes.includes('cherry')) {
      garnishHtml += `<g transform="translate(122, 46)">`
        + `<path d="M0,4 C4,-6 10,-12 16,-14" fill="none" stroke="#5b3216" stroke-width="1.3" stroke-linecap="round"/>`
        + `<circle cx="0" cy="6" r="6" fill="#b81d38" stroke="#680e1d" stroke-width="1"/>`
        + `<circle cx="-2" cy="4" r="1.8" fill="#ff94a7"/>`
        + `</g>`;
    }

    // Small decorative sparkle stars next to glass for chilled vibe
    const frostMarks = `<g fill="#a68149" opacity="0.55">`
      + `<path d="M40,42 L41.5,46 L45.5,47.5 L41.5,49 L40,53 L38.5,49 L34.5,47.5 L38.5,46 Z"/>`
      + `<path d="M181,92 L182.2,95 L185.2,96.2 L182.2,97.4 L181,100.4 L179.8,97.4 L176.8,96.2 L179.8,95 Z"/>`
      + `</g>`;

    // Ratio band miniature vertical swatch strip on the right margin
    const legendX = recipe.glass === 'coupe' ? 164 : 168;
    const legendStartY = recipe.glass === 'coupe' ? 118 : 58;
    const bandLegend = ordered
      .slice()
      .reverse()
      .map((entry, idx) => {
        const ly = legendStartY + idx * 14;
        const pct = Math.round((entry.item.amount / totalAmt) * 100);
        return `<g transform="translate(${legendX}, ${ly})">`
          + `<circle cx="0" cy="0" r="3.6" fill="${esc(getLiquidTint(entry.ing))}" stroke="#5b4630" stroke-width="0.65"/>`
          + `<text x="7" y="2.8" font-size="7.4" fill="#5e472f" font-family="serif">${pct}%</text>`
          + `</g>`;
      })
      .join('');

    return `
      <svg class="book-glass-svg" viewBox="0 0 220 184" width="220" height="184" role="img" aria-label="${esc(recipe.name)} ${esc(glass.name)} 配比手绘图">
        <defs>
          <clipPath id="${esc(clipId)}">
            <path d="${cavityPath}"/>
          </clipPath>
          <linearGradient id="${esc(sheenId)}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.48"/>
            <stop offset="22%" stop-color="#ffffff" stop-opacity="0.06"/>
            <stop offset="78%" stop-color="#6b4e2b" stop-opacity="0.04"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.28"/>
          </linearGradient>
        </defs>

        <!-- Vintage framed plate backdrop -->
        <rect x="6" y="6" width="208" height="172" rx="8" fill="#f7eed8" stroke="#c9b186" stroke-width="1"/>
        <rect x="10" y="10" width="200" height="164" rx="6" fill="none" stroke="#c9b186" stroke-width="0.6" stroke-dasharray="3,2"/>
        <ellipse cx="110" cy="168" rx="46" ry="5.5" fill="#7a5e39" opacity="0.16"/>

        ${frostMarks}
        ${scaleMarks}
        ${strainedBadge}

        <!-- Glass outer silhouette -->
        <path d="${outerPath}" fill="#fdf9ef" fill-opacity="0.72" stroke="#5b462e" stroke-width="1.5" stroke-linejoin="round"/>

        <!-- Liquid layers, dividers, bubbles, and ice clipped cleanly inside cavity -->
        <g clip-path="url(#${esc(clipId)})">
          ${bands.join('')}
          ${dividers.join('')}
          ${surfaceLine}
          ${bubblesHtml}
          ${iceInsideHtml}
        </g>

        <!-- Heavy glass base & specular glass sheen -->
        <path d="${basePath}" fill="#e6dcc6" fill-opacity="0.62" stroke="#5b462e" stroke-width="1" stroke-linejoin="round"/>
        <path d="${cavityPath}" fill="url(#${esc(sheenId)})"/>
        <path d="${rimPath}" fill="none" stroke="#5b462e" stroke-width="1.5" stroke-linecap="round"/>

        <!-- Garnish artwork -->
        ${garnishHtml}

        <!-- Compact ratio share legend -->
        ${bandLegend}
      </svg>
    `;
  }

  class RecipeBook {
    constructor(overlayEl, options) {
      this.overlayEl = overlayEl;
      const opts = options || {};
      this.onFlip = typeof opts.onFlip === 'function' ? opts.onFlip : null;
      this.onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
      this.onSelectRecipe = typeof opts.onSelectRecipe === 'function' ? opts.onSelectRecipe : null;
      this.recipes = BAR.RECIPES || [];
      this.currentIndex = 0;

      // Cleanly remove any duplicate global listeners bound previously on the same overlay
      if (this.overlayEl && this.overlayEl._recipeBookKeyHandler) {
        global.removeEventListener('keydown', this.overlayEl._recipeBookKeyHandler);
      }
      if (this.overlayEl && this.overlayEl._recipeBookBackdropHandler) {
        this.overlayEl.removeEventListener('click', this.overlayEl._recipeBookBackdropHandler);
      }

      this._onKeyDown = (e) => {
        if (!this.isOpen()) return;
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.key === 'Escape') {
          e.preventDefault();
          this.close();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.prev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.next();
        }
      };

      this._onBackdropClick = (e) => {
        if (!this.isOpen()) return;
        if (!e.target.closest || !e.target.closest('.book-shell')) {
          this.close();
        }
      };

      if (this.overlayEl) {
        this.overlayEl._recipeBookKeyHandler = this._onKeyDown;
        this.overlayEl._recipeBookBackdropHandler = this._onBackdropClick;
        this.overlayEl.addEventListener('click', this._onBackdropClick);
      }
      global.addEventListener('keydown', this._onKeyDown);
    }

    _resolveIndex(recipeIdOrIndex) {
      const len = this.recipes.length;
      if (len === 0) return -1;
      if (typeof recipeIdOrIndex === 'number' && Number.isFinite(recipeIdOrIndex)) {
        const rounded = Math.trunc(recipeIdOrIndex);
        return ((rounded % len) + len) % len;
      }
      if (typeof recipeIdOrIndex === 'string') {
        const found = this.recipes.findIndex((r) => r.id === recipeIdOrIndex);
        return found >= 0 ? found : -1;
      }
      return -1;
    }

    isOpen() {
      return Boolean(this.overlayEl && !this.overlayEl.classList.contains('hidden'));
    }

    open(recipeId) {
      if (!this.overlayEl) return;
      if (recipeId !== undefined && recipeId !== null) {
        const idx = this._resolveIndex(recipeId);
        if (idx >= 0) this.currentIndex = idx;
      }
      this.overlayEl.classList.remove('hidden');
      this.render();
    }

    close() {
      if (!this.overlayEl) return;
      const wasOpen = this.isOpen();
      this.overlayEl.classList.add('hidden');
      if (wasOpen && this.onClose) {
        this.onClose();
      }
    }

    goTo(recipeIdOrIndex) {
      const idx = this._resolveIndex(recipeIdOrIndex);
      if (idx < 0) return;
      this.currentIndex = idx;
      this.render();
      if (this.onFlip) {
        this.onFlip(this.recipes[this.currentIndex], this.currentIndex);
      }
    }

    next() {
      if (this.recipes.length === 0) return;
      this.goTo((this.currentIndex + 1) % this.recipes.length);
    }

    prev() {
      if (this.recipes.length === 0) return;
      this.goTo((this.currentIndex - 1 + this.recipes.length) % this.recipes.length);
    }

    render() {
      if (!this.overlayEl || this.recipes.length === 0) return;

      const recipe = this.recipes[this.currentIndex];
      const glass = BAR.GLASS_TYPES[recipe.glass] || BAR.GLASS_TYPES.highball;
      const ice = BAR.ICE_TYPES[recipe.ice] || BAR.ICE_TYPES.none;
      const shortClass = (recipe.classification || '').split('（')[0] || '经典酒款';
      const totalLiquid = recipe.ingredients.reduce((sum, item) => sum + item.amount, 0) || recipe.totalMl || 1;
      const methodLabel = recipe.method === 'shake' ? '摇匀 Shake' : '搅拌 Stir';
      const iceNote = recipe.strainOnShake
        ? `${ice.name}（摇后滤冰）`
        : recipe.strainOnStir
          ? `${ice.name}（搅后滤冰）`
          : ice.name;

      // Top/side bookmark tabs
      const tabsHtml = this.recipes
        .map((r, i) => {
          const isActive = i === this.currentIndex;
          return `<button type="button" class="book-tab ${isActive ? 'active' : ''}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" data-recipe-id="${esc(r.id)}">${esc(r.name)}</button>`;
        })
        .join('');

      // Difficulty star dots (out of 3)
      const diffDotsHtml = [1, 2, 3]
        .map((n) => `<span class="book-diff-dot ${n <= recipe.difficulty ? 'is-filled' : ''}" aria-hidden="true">${n <= recipe.difficulty ? '●' : '○'}</span>`)
        .join('');

      // Flavor profile pills
      const flavorPillsHtml = String(recipe.flavorProfile || '')
        .split('/')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((tag) => `<span class="book-flavor-pill">${esc(tag)}</span>`)
        .join('');

      // Ordered ingredient rows with contrasting badges for tonicWater vs sodaWater
      const ingRowsHtml = recipe.ingredients
        .map((item) => {
          const ing = BAR.INGREDIENTS[item.id] || {
            id: item.id,
            name: item.id,
            enName: '',
            color: '#999',
            labelAccent: '#999',
          };
          const pct = Math.max(4, Math.min(100, Math.round((item.amount / totalLiquid) * 100)));
          const swatchColor = getSwatchBg(ing);
          const barColor = ing.labelAccent || swatchColor;

          let contrastBadge = '';
          if (item.id === 'tonicWater') {
            contrastBadge = '<span class="book-ing-badge is-tonic">奎宁微苦 · 非苏打水</span>';
          } else if (item.id === 'sodaWater') {
            contrastBadge = '<span class="book-ing-badge is-soda">纯净气泡 · 莫吉托</span>';
          }

          const amountSub = item.id === 'bitters'
            ? '<span class="book-ing-note">约 2–3 滴</span>'
            : `<span class="book-ing-note">${pct}%</span>`;

          return `
            <div class="book-ing-row" data-ing-id="${esc(item.id)}">
              <div class="book-ing-main">
                <span class="book-ing-droplet" aria-hidden="true">
                  <svg viewBox="0 0 16 18" width="13" height="15">
                    <path d="M8 1.5C8 1.5 2.5 8 2.5 11.7A5.5 5.5 0 0 0 13.5 11.7C13.5 8 8 1.5 8 1.5Z" fill="${esc(swatchColor)}" stroke="#4e3b26" stroke-width="1.1"/>
                    <circle cx="6.1" cy="11.2" r="1.2" fill="#ffffff" opacity="0.65"/>
                  </svg>
                </span>
                <div class="book-ing-names">
                  <div class="book-ing-cn">
                    <span>${esc(ing.name)}</span>
                    ${contrastBadge}
                  </div>
                  <div class="book-ing-en">${esc(ing.enName)}</div>
                </div>
                <div class="book-ing-amount">
                  <strong>${esc(item.amount)} ml</strong>
                  ${amountSub}
                </div>
              </div>
              <div class="book-ratio-bar" aria-label="占比 ${pct}%">
                <div class="book-ratio-fill" style="width:${pct}%;background:${esc(barColor)}"></div>
              </div>
            </div>
          `;
        })
        .join('');

      // Garnish & Rim row
      const reqGarnishes = (recipe.garnishes || []).map((gid) => {
        const g = BAR.GARNISH_TYPES[gid];
        if (!g) return '';
        return `<span class="book-garnish-chip is-required">${getGarnishMiniIcon(gid)}<span>${esc(g.name)}</span></span>`;
      }).filter(Boolean);

      const optGarnishes = (recipe.optionalGarnishes || []).map((gid) => {
        const g = BAR.GARNISH_TYPES[gid];
        if (!g) return '';
        return `<span class="book-garnish-chip is-optional">${getGarnishMiniIcon(gid)}<span>可选 ${esc(g.name)}</span></span>`;
      }).filter(Boolean);

      const garnishChipsHtml = (reqGarnishes.length > 0 || optGarnishes.length > 0)
        ? reqGarnishes.concat(optGarnishes).join('')
        : '<span class="book-garnish-empty">无需装饰</span>';

      const warningHtml = recipe.warningBanner
        ? `
          <div class="book-warning" role="note">
            <span class="book-warning-icon" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
                <path d="M10 2.5L18.2 16.8H1.8L10 2.5Z" fill="#f9d8c4" stroke="#a63616" stroke-width="1.5" stroke-linejoin="round"/>
                <path d="M10 7.6V11.8" stroke="#8e280c" stroke-width="1.7" stroke-linecap="round"/>
                <circle cx="10" cy="14.3" r="1" fill="#8e280c"/>
              </svg>
            </span>
            <span>${esc(recipe.warningBanner)}</span>
          </div>
        `
        : '';

      this.overlayEl.innerHTML = `
        <div class="book-shell" role="dialog" aria-modal="true" aria-label="复古皮革鸡尾酒配方手册">
          <div class="book-top-bar">
            <div class="book-tabs" role="tablist" aria-label="经典配方书签">
              ${tabsHtml}
            </div>
            <button type="button" class="book-close" aria-label="合上配方手册">× 合上手册</button>
          </div>

          <div class="book-cover">
            <div class="book-spread">
              <section class="book-page book-page-left" aria-label="酒款介绍与手绘图">
                <div class="book-class-row">
                  <span class="book-class-badge">${esc(shortClass)}</span>
                  <span class="book-difficulty" title="难度 ${recipe.difficulty} / 3" aria-label="难度 ${recipe.difficulty} 级，共 3 级">
                    <span class="book-diff-label">难度</span>${diffDotsHtml}
                  </span>
                </div>

                <header class="book-title-block">
                  <h2 class="book-title-cn">${esc(recipe.name)}</h2>
                  <div class="book-title-en">${esc(recipe.enName)}</div>
                </header>

                <div class="book-illustration">
                  ${renderGlassIllustrationSVG(recipe)}
                </div>

                <div class="book-flavor-row">
                  ${flavorPillsHtml}
                </div>
                <div class="book-ratio-caption">${esc(recipe.ratioText)}</div>

                <p class="book-story">${esc(recipe.story)}</p>

                ${warningHtml}
              </section>

              <div class="book-spine" aria-hidden="true"></div>

              <section class="book-page book-page-right" aria-label="标准配方与调制技法">
                <div class="book-spec-header">
                  <span class="book-spec-title">标准配方 · SPEC</span>
                  <span class="book-spec-total">标准液量 ${esc(totalLiquid)} ml</span>
                </div>

                <div class="book-meta-grid">
                  <div class="book-meta-cell">
                    <span class="book-meta-label">${getGlassSvgIcon(recipe.glass)}杯型</span>
                    <strong class="book-meta-val">${esc(glass.name)}</strong>
                    <span class="book-meta-sub">上限 ${esc(glass.maxCapacity)} ml</span>
                  </div>
                  <div class="book-meta-cell">
                    <span class="book-meta-label">${getIceSvgIcon(recipe.ice)}冰型</span>
                    <strong class="book-meta-val">${esc(iceNote)}</strong>
                    <span class="book-meta-sub">${esc(ice.enName)}</span>
                  </div>
                  <div class="book-meta-cell">
                    <span class="book-meta-label">${getMethodSvgIcon(recipe.method)}技法</span>
                    <strong class="book-meta-val">${esc(methodLabel)}</strong>
                    <span class="book-meta-sub">${recipe.method === 'shake' ? '摇壶充分冰镇' : '冰镇匀融搅拌'}</span>
                  </div>
                </div>

                <div class="book-ingredients">
                  ${ingRowsHtml}
                </div>

                <div class="book-garnish-row">
                  <span class="book-garnish-label">装饰 / 杯口</span>
                  <div class="book-garnish-list">${garnishChipsHtml}</div>
                </div>

                <div class="book-method-hint">
                  <span class="book-method-dot" aria-hidden="true">✦</span>
                  <span>${esc(recipe.methodHint)}</span>
                </div>

                <footer class="book-nav-footer">
                  <button type="button" class="book-nav-btn book-prev" aria-label="上一款配方">← 上一页</button>
                  <span class="book-page-indicator">${this.currentIndex + 1} / ${this.recipes.length}</span>
                  <button type="button" class="book-nav-btn book-next" aria-label="下一款配方">下一页 →</button>
                </footer>
              </section>
            </div>
          </div>
        </div>
      `;

      // Bind DOM interactions for the freshly rendered spread
      this.overlayEl.querySelectorAll('.book-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rid = btn.getAttribute('data-recipe-id');
          if (rid) this.goTo(rid);
        });
      });

      const prevBtn = this.overlayEl.querySelector('.book-prev');
      const nextBtn = this.overlayEl.querySelector('.book-next');
      const closeBtn = this.overlayEl.querySelector('.book-close');

      if (prevBtn) prevBtn.addEventListener('click', () => this.prev());
      if (nextBtn) nextBtn.addEventListener('click', () => this.next());
      if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    }
  }

  BAR.RecipeBook = RecipeBook;
})(typeof window !== 'undefined' ? window : globalThis);
