(function(MB) {
  'use strict';

  var _uidCounter = 0;
  function uid(prefix) {
    _uidCounter += 1;
    return 'mb-' + prefix + '-' + _uidCounter;
  }

  function svgWrap(viewBox, cls, label, body) {
    return (
      '<svg viewBox="' + viewBox + '" ' +
      'class="' + cls + '" role="img" aria-label="' + label + '">' +
      body +
      '</svg>'
    );
  }

  // =========================================================================
  // 1. BOTTLE SVGs (13 Distinct Hand-Crafted Art Deco Bar Bottles)
  //    viewBox="0 0 64 132", resting cleanly on baseline y=128
  // =========================================================================

  function bottleGin() {
    var gGlass = uid('gin-g');
    var gLiq = uid('gin-l');
    var gCap = uid('gin-c');
    var cBody = uid('gin-clip');
    // Tall slender cylindrical botanical gin bottle
    var bodyPath =
      'M26,24 L38,24 L38,39 C38,44 48,47 48,56 L48,123 C48,126 45,128 42,128 ' +
      'L22,128 C19,128 16,126 16,123 L16,56 C16,47 26,44 26,39 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#8be0ee" stop-opacity="0.58"/>' +
          '<stop offset="30%" stop-color="#dff8fc" stop-opacity="0.28"/>' +
          '<stop offset="72%" stop-color="#62c4d6" stop-opacity="0.34"/>' +
          '<stop offset="100%" stop-color="#2e7f93" stop-opacity="0.62"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#d4f6fb" stop-opacity="0.72"/>' +
          '<stop offset="55%" stop-color="#8fdbe8" stop-opacity="0.58"/>' +
          '<stop offset="100%" stop-color="#4ba6b9" stop-opacity="0.76"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gCap + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#1c616d"/>' +
          '<stop offset="45%" stop-color="#5cc5d4"/>' +
          '<stop offset="100%" stop-color="#14444e"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="17" ry="2.4" fill="#000" opacity="0.45"/>' +
      // Bottle silhouette glass base
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#a9edf7" stroke-opacity="0.55" stroke-width="1"/>' +
      // Liquid inside
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="54" width="36" height="75" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="54" rx="16" ry="2.4" fill="#ecfdff" fill-opacity="0.72"/>' +
        // Thick crystal glass punt
        '<path d="M16,120 Q32,124 48,120 L48,128 L16,128 Z" fill="#baf2fa" fill-opacity="0.42"/>' +
        '<path d="M22,126 Q32,122 42,126" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1"/>' +
      '</g>' +
      // Neck foil & silver-teal ribbed cap
      '<rect x="25.5" y="21" width="13" height="12" rx="1.5" fill="url(#' + gCap + ')"/>' +
      '<rect x="25.5" y="13" width="13" height="8" rx="2" fill="#d9c087" stroke="#8a6c31" stroke-width="0.6"/>' +
      '<line x1="25.5" y1="24" x2="38.5" y2="24" stroke="#f2d68a" stroke-width="1.2"/>' +
      '<rect x="24.5" y="11" width="15" height="3.2" rx="1.2" fill="#e8d39a"/>' +
      // Specular glass highlights
      '<path d="M20,57 L20,118" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.52"/>' +
      '<path d="M27.8,37 C27.5,43 21.5,46 20.4,53" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>' +
      '<path d="M45,58 L45,116" stroke="#c8f7ff" stroke-width="1" stroke-linecap="round" opacity="0.4"/>' +
      // Art Deco Botanical Label
      '<polygon points="20,66 44,66 46,69 46,105 44,108 20,108 18,105 18,69" fill="#f7f1e1" stroke="#c9a24b" stroke-width="1.1"/>' +
      '<polygon points="21.5,68.5 42.5,68.5 44,70.5 44,103.5 42.5,105.5 21.5,105.5 20,103.5 20,70.5" fill="none" stroke="#1f6d7a" stroke-width="0.8"/>' +
      // Juniper botanical star emblem
      '<path d="M32,71 L33.2,74.2 L36.5,75 L33.2,75.8 L32,79 L30.8,75.8 L27.5,75 L30.8,74.2 Z" fill="#1e6c79"/>' +
      '<circle cx="26.5" cy="76.5" r="1.1" fill="#c9a24b"/>' +
      '<circle cx="37.5" cy="76.5" r="1.1" fill="#c9a24b"/>' +
      '<text x="32" y="90.5" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="9.5" letter-spacing="1" fill="#133d47">GIN</text>' +
      '<line x1="23" y1="94" x2="41" y2="94" stroke="#c9a24b" stroke-width="0.7"/>' +
      '<text x="32" y="100.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-size="3.8" textLength="21" lengthAdjust="spacingAndGlyphs" fill="#2c6f7c">LONDON DRY</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-gin', 'London Dry Gin', inner);
  }

  function bottleWhiteRum() {
    var gGlass = uid('rum-g');
    var gLiq = uid('rum-l');
    var cBody = uid('rum-clip');
    // Classic Cuban rum bottle with gently rounded shoulders & slight waist taper
    var bodyPath =
      'M26.5,24 L37.5,24 L38,40 C38.5,46 49,49 49,59 L47.5,122 C47.5,126 44.5,128 41,128 ' +
      'L23,128 C19.5,128 16.5,126 16.5,122 L15,59 C15,49 25.5,46 26,40 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#f5ecd8" stop-opacity="0.52"/>' +
          '<stop offset="35%" stop-color="#fffdf5" stop-opacity="0.22"/>' +
          '<stop offset="78%" stop-color="#dcd0b5" stop-opacity="0.32"/>' +
          '<stop offset="100%" stop-color="#9e8e6e" stop-opacity="0.55"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#faf6eb" stop-opacity="0.62"/>' +
          '<stop offset="65%" stop-color="#ebe1c8" stop-opacity="0.56"/>' +
          '<stop offset="100%" stop-color="#cbb994" stop-opacity="0.72"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.45"/>' +
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#f6edd9" stroke-opacity="0.5" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="13" y="55" width="38" height="74" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="55" rx="16.5" ry="2.3" fill="#fffdf7" fill-opacity="0.78"/>' +
        '<path d="M16,121 Q32,124.5 48,121 L48,128 L16,128 Z" fill="#fff6e0" fill-opacity="0.42"/>' +
      '</g>' +
      // Natural cork + crimson-gold Cuban neck seal
      '<rect x="27" y="13" width="10" height="11" rx="1.5" fill="#c9955d" stroke="#85582a" stroke-width="0.6"/>' +
      '<rect x="25.5" y="11" width="13" height="4" rx="1.4" fill="#b3242b"/>' +
      '<rect x="26" y="21" width="12" height="12" fill="#a81f27"/>' +
      '<rect x="26" y="24" width="12" height="2" fill="#e6c164"/>' +
      '<rect x="26" y="30" width="12" height="1.5" fill="#e6c164"/>' +
      // Highlights
      '<path d="M19.2,61 L20.2,118" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.58"/>' +
      '<path d="M27,42 C25,47 20,50 19.2,57" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>' +
      '<path d="M44.5,62 L43.8,116" stroke="#ffefd1" stroke-width="1" stroke-linecap="round" opacity="0.38"/>' +
      // Sunlit Vintage Cuban Art Deco Label
      '<rect x="18" y="66" width="28" height="42" rx="2.5" fill="#fbf3df" stroke="#c89a3d" stroke-width="1.2"/>' +
      '<rect x="20" y="68" width="24" height="38" rx="1.5" fill="none" stroke="#b3242b" stroke-width="0.8"/>' +
      // Golden Cuban Sunburst crest
      '<path d="M25,77 A7,7 0 0,1 39,77 Z" fill="#d9a53c"/>' +
      '<line x1="32" y1="69.5" x2="32" y2="71.5" stroke="#b3242b" stroke-width="0.9"/>' +
      '<line x1="27" y1="71" x2="28.3" y2="72.4" stroke="#b3242b" stroke-width="0.8"/>' +
      '<line x1="37" y1="71" x2="35.7" y2="72.4" stroke="#b3242b" stroke-width="0.8"/>' +
      '<text x="32" y="90" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="9.2" letter-spacing="0.8" fill="#2b1911">RUM</text>' +
      '<rect x="22" y="94" width="20" height="7.5" rx="1.2" fill="#b3242b"/>' +
      '<text x="32" y="99.3" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="4.1" textLength="17" lengthAdjust="spacingAndGlyphs" fill="#fbf3df">BLANCO</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-rum', 'White Rum', inner);
  }

  function bottleBourbon() {
    var gLiq = uid('brb-l');
    var gWood = uid('brb-w');
    var cBody = uid('brb-clip');
    // Broad square-shouldered amber Bourbon decanter with wood stopper
    var bodyPath =
      'M25,30 L39,30 L39,43 C44,44 52,46 52,53 L52,122 C52,126 49,128 45,128 ' +
      'L19,128 C15,128 12,126 12,122 L12,53 C12,46 20,44 25,43 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.4">' +
          '<stop offset="0%" stop-color="#8a3808"/>' +
          '<stop offset="28%" stop-color="#db7e1e"/>' +
          '<stop offset="56%" stop-color="#f2a43b"/>' +
          '<stop offset="85%" stop-color="#b5510c"/>' +
          '<stop offset="100%" stop-color="#612204"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gWood + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#3c2010"/>' +
          '<stop offset="45%" stop-color="#7d4a26"/>' +
          '<stop offset="100%" stop-color="#2c150a"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="20.5" ry="2.6" fill="#000" opacity="0.5"/>' +
      // Clear decanter glass silhouette
      '<path d="' + bodyPath + '" fill="#f5c98a" fill-opacity="0.16" stroke="#f0b76e" stroke-opacity="0.52" stroke-width="1.1"/>' +
      // Rich glowing amber bourbon liquid
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="10" y="55" width="44" height="65" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="55" rx="20" ry="2.6" fill="#ffd27d" fill-opacity="0.65"/>' +
        // Heavy thick glass slab base with warm amber refraction
        '<rect x="10" y="118" width="44" height="11" fill="#e89a3c" fill-opacity="0.42"/>' +
        '<line x1="13" y1="118.5" x2="51" y2="118.5" stroke="#ffdf9e" stroke-opacity="0.68" stroke-width="1.3"/>' +
        '<path d="M16,125 L48,125" stroke="#fff0c9" stroke-opacity="0.45" stroke-width="1.2"/>' +
      '</g>' +
      // Cork inside neck + hand-turned walnut wood stopper
      '<rect x="26.5" y="29" width="11" height="9" rx="1" fill="#b8844c" opacity="0.88"/>' +
      '<rect x="23" y="18" width="18" height="10" rx="2.5" fill="url(#' + gWood + ')" stroke="#a36c3e" stroke-width="0.6"/>' +
      '<rect x="25" y="27.5" width="14" height="3" rx="0.8" fill="#d9a841"/>' +
      // Decanter shoulder bevel & specular highlight
      '<path d="M16,54 L16,115" stroke="#fff4d6" stroke-width="3" stroke-linecap="round" opacity="0.55"/>' +
      '<path d="M16.5,51 L24.5,46" stroke="#fff4d6" stroke-width="2" stroke-linecap="round" opacity="0.55"/>' +
      '<path d="M48.5,55 L48.5,115" stroke="#ffba5c" stroke-width="1.3" stroke-linecap="round" opacity="0.5"/>' +
      // Arched Art Deco Bourbon Label
      '<path d="M16,71 Q32,63 48,71 L48,108 L16,108 Z" fill="#f5ead2" stroke="#c89336" stroke-width="1.2"/>' +
      '<path d="M18,73 Q32,66.5 46,73 L46,106 L18,106 Z" fill="none" stroke="#301e12" stroke-width="0.9"/>' +
      '<text x="32" y="76.5" text-anchor="middle" font-family="Georgia,serif" font-size="4" textLength="21" lengthAdjust="spacingAndGlyphs" fill="#8c5416">KENTUCKY</text>' +
      '<line x1="21" y1="79.5" x2="43" y2="79.5" stroke="#c89336" stroke-width="0.7"/>' +
      '<text x="32" y="90.2" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="5.4" textLength="24" lengthAdjust="spacingAndGlyphs" fill="#231208">BOURBON</text>' +
      '<line x1="21" y1="94" x2="43" y2="94" stroke="#c89336" stroke-width="0.7"/>' +
      '<text x="32" y="101.2" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="4" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#703b10">AGED · 45%</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-bourbon', 'Bourbon Whiskey', inner);
  }

  function bottleTequila() {
    var gGlass = uid('teq-g');
    var gLiq = uid('teq-l');
    var cBody = uid('teq-clip');
    // Rounded-shoulder Mexican artisan silver Tequila bottle
    var bodyPath =
      'M26,28 L38,28 L38,39 C46,43 51,52 50,65 L47,122 C47,126 44,128 40,128 ' +
      'L24,128 C20,128 17,126 17,122 L14,65 C13,52 18,43 26,39 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#d7ebd8" stop-opacity="0.52"/>' +
          '<stop offset="32%" stop-color="#f7fff6" stop-opacity="0.22"/>' +
          '<stop offset="76%" stop-color="#b9d6c2" stop-opacity="0.34"/>' +
          '<stop offset="100%" stop-color="#6b9384" stop-opacity="0.56"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#f3f5df" stop-opacity="0.65"/>' +
          '<stop offset="65%" stop-color="#dde4c4" stop-opacity="0.58"/>' +
          '<stop offset="100%" stop-color="#b4c29a" stop-opacity="0.74"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.45"/>' +
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#e2f0dd" stroke-opacity="0.55" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="12" y="54" width="40" height="75" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="54" rx="18" ry="2.4" fill="#ffffff" fill-opacity="0.72"/>' +
        '<path d="M16,120 Q32,124 48,120 L48,128 L16,128 Z" fill="#e6f5ea" fill-opacity="0.42"/>' +
      '</g>' +
      // Rustic cork & cobalt-blue ribbon collar
      '<rect x="26.5" y="16" width="11" height="12" rx="2" fill="#cfa068" stroke="#855a2c" stroke-width="0.6"/>' +
      '<rect x="25" y="26" width="14" height="10" rx="1.2" fill="#1e4b8f"/>' +
      '<line x1="25" y1="29" x2="39" y2="29" stroke="#e2c275" stroke-width="1"/>' +
      '<line x1="25" y1="33" x2="39" y2="33" stroke="#e2c275" stroke-width="0.8"/>' +
      // Curved rounded shoulder highlight
      '<path d="M24,43 C19,48 17.5,56 18.2,66 L20,117" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.56"/>' +
      '<path d="M46.5,64 L44.5,115" stroke="#d8f0e4" stroke-width="1" stroke-linecap="round" opacity="0.4"/>' +
      // Cobalt-and-Ivory Mexican Agave Art Deco Label
      '<polygon points="20,66 44,66 46,70 45,105 43,108 21,108 19,105 18,70" fill="#fbfaf2" stroke="#1e4b8f" stroke-width="1.3"/>' +
      '<rect x="20.5" y="68.5" width="23" height="37" fill="none" stroke="#c89e48" stroke-width="0.7"/>' +
      // Stylized Blue Agave Emblem
      '<path d="M32,71 L33.4,80 L30.6,80 Z" fill="#1e5c8f"/>' +
      '<path d="M26.5,73 L31.2,80 L29,80.6 Z" fill="#2c7ab3"/>' +
      '<path d="M37.5,73 L35,80.6 L32.8,80 Z" fill="#2c7ab3"/>' +
      '<path d="M24,77.5 L30,80.5 L28.2,81.4 Z" fill="#1e4b8f"/>' +
      '<path d="M40,77.5 L35.8,81.4 L34,80.5 Z" fill="#1e4b8f"/>' +
      '<text x="32" y="92" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="5.3" textLength="20" lengthAdjust="spacingAndGlyphs" fill="#153566">TEQUILA</text>' +
      '<line x1="22.5" y1="95.5" x2="41.5" y2="95.5" stroke="#c89e48" stroke-width="0.7"/>' +
      '<text x="32" y="101.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.9" textLength="17" lengthAdjust="spacingAndGlyphs" fill="#2b6b8a">BLANCO</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-tequila', 'Blanco Tequila', inner);
  }

  function bottleCampari() {
    var gLiq = uid('cmp-l');
    var cBody = uid('cmp-clip');
    // Tall iconic Italian crimson Campari bottle with crisp high shoulders
    var bodyPath =
      'M27,20 L37,20 L37,40 C37,44 48,46 48,53 L48,124 C48,126.5 45.5,128 43,128 ' +
      'L21,128 C18.5,128 16,126.5 16,124 L16,53 C16,46 27,44 27,40 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.2">' +
          '<stop offset="0%" stop-color="#7d0919"/>' +
          '<stop offset="28%" stop-color="#e31c37"/>' +
          '<stop offset="58%" stop-color="#ff3850"/>' +
          '<stop offset="85%" stop-color="#b50f26"/>' +
          '<stop offset="100%" stop-color="#610512"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="17" ry="2.4" fill="#000" opacity="0.48"/>' +
      '<path d="' + bodyPath + '" fill="#ff7d8e" fill-opacity="0.16" stroke="#ff8596" stroke-opacity="0.48" stroke-width="1"/>' +
      // Luminous ruby-crimson aperitif
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="48" width="36" height="81" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="48" rx="16" ry="2.2" fill="#ff7b8d" fill-opacity="0.65"/>' +
        '<path d="M16,121 L48,121 L48,128 L16,128 Z" fill="#ff4d64" fill-opacity="0.28"/>' +
      '</g>' +
      // Tall sleek crimson Italian cap with gold band
      '<rect x="26.2" y="10" width="11.6" height="16" rx="1.6" fill="#9c0d20" stroke="#e03248" stroke-width="0.5"/>' +
      '<rect x="26.2" y="20" width="11.6" height="2.4" fill="#e5be63"/>' +
      '<line x1="28.5" y1="11.5" x2="28.5" y2="24" stroke="#ff7385" stroke-width="1" opacity="0.45"/>' +
      // Crisp vertical specular reflection
      '<path d="M19.8,54 L19.8,120" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.52"/>' +
      '<path d="M45,55 L45,119" stroke="#ff8fa0" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>' +
      // Iconic Milano Art Deco Rectangular Label
      '<rect x="18" y="64" width="28" height="44" rx="1.5" fill="#faf6ec" stroke="#c9a047" stroke-width="1.1"/>' +
      '<rect x="19.8" y="66" width="24.4" height="40" fill="none" stroke="#182238" stroke-width="0.9"/>' +
      '<rect x="19.8" y="66" width="24.4" height="7" fill="#c9182e"/>' +
      '<text x="32" y="71.1" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.8" textLength="17" lengthAdjust="spacingAndGlyphs" fill="#faf6ec">MILANO</text>' +
      '<text x="32" y="88" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="5.2" textLength="21" lengthAdjust="spacingAndGlyphs" fill="#182238">CAMPARI</text>' +
      '<line x1="22.5" y1="92.5" x2="41.5" y2="92.5" stroke="#c9182e" stroke-width="0.9"/>' +
      '<text x="32" y="100" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="4.1" textLength="17" lengthAdjust="spacingAndGlyphs" fill="#8f1122">BITTER</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-campari', 'Campari', inner);
  }

  function bottleSweetVermouth() {
    var gLiq = uid('vrm-l');
    var cBody = uid('vrm-clip');
    // Tall dark burgundy Piedmontese wine/vermouth bottle
    var bodyPath =
      'M27,20 L37,20 L37,39 C37.5,46 47.5,51 47.5,62 L47.5,123 C47.5,126 45,128 42,128 ' +
      'L22,128 C19,128 16.5,126 16.5,123 L16.5,62 C16.5,51 26.5,46 27,39 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.2">' +
          '<stop offset="0%" stop-color="#29040b"/>' +
          '<stop offset="30%" stop-color="#781327"/>' +
          '<stop offset="56%" stop-color="#9e1e36"/>' +
          '<stop offset="86%" stop-color="#4d0917"/>' +
          '<stop offset="100%" stop-color="#210208"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.5"/>' +
      // Deep antique garnet bottle glass
      '<path d="' + bodyPath + '" fill="#360912" fill-opacity="0.82" stroke="#a64458" stroke-opacity="0.45" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="49" width="36" height="80" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="49" rx="15" ry="2.2" fill="#bd3c54" fill-opacity="0.55"/>' +
        '<path d="M16.5,122 Q32,125 47.5,122 L47.5,128 L16.5,128 Z" fill="#82182d" fill-opacity="0.4"/>' +
      '</g>' +
      // Deep burgundy wine foil capsule & gold crest band
      '<rect x="26.2" y="10" width="11.6" height="19" rx="1.5" fill="#6b0d20" stroke="#b33952" stroke-width="0.5"/>' +
      '<rect x="26.2" y="23" width="11.6" height="3" fill="#d9ad4c"/>' +
      '<circle cx="32" cy="24.5" r="1.4" fill="#6b0d20"/>' +
      // Soft amber-white highlights
      '<path d="M20.2,63 L20.2,119" stroke="#ffe5d9" stroke-width="2.2" stroke-linecap="round" opacity="0.46"/>' +
      '<path d="M27,42 C24.5,48 20.5,52 20.2,59" fill="none" stroke="#ffe5d9" stroke-width="1.6" stroke-linecap="round" opacity="0.46"/>' +
      '<path d="M44.5,64 L44.5,118" stroke="#c94b64" stroke-width="1.1" stroke-linecap="round" opacity="0.42"/>' +
      // Ornate Italian Heritage Shield Label
      '<path d="M18.5,67 L45.5,67 L45.5,101 Q32,111 18.5,101 Z" fill="#f5e9ce" stroke="#cfa144" stroke-width="1.2"/>' +
      '<path d="M20.5,69 L43.5,69 L43.5,99.5 Q32,108 20.5,99.5 Z" fill="none" stroke="#6e1022" stroke-width="0.8"/>' +
      '<text x="32" y="76" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="4.6" fill="#7a1426">Torino</text>' +
      '<rect x="19.5" y="79" width="25" height="11" fill="#6e1022"/>' +
      '<text x="32" y="86.2" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="4.6" textLength="21.5" lengthAdjust="spacingAndGlyphs" fill="#f7e7c0">VERMOUTH</text>' +
      '<text x="32" y="98.2" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="4.2" textLength="16" lengthAdjust="spacingAndGlyphs" fill="#6e1022">ROSSO</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-vermouth', 'Sweet Vermouth', inner);
  }

  function bottleCointreau() {
    var gGlass = uid('cnt-g');
    var cBody = uid('cnt-clip');
    // Iconic square-bodied chestnut-amber Cointreau bottle
    var bodyPath =
      'M26,28 L38,28 L38,40 L49,47 C51,48.5 52,50.5 52,53 L52,123 C52,126 49.5,128 46.5,128 ' +
      'L17.5,128 C14.5,128 12,126 12,123 L12,53 C12,50.5 13,48.5 15,47 L26,40 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0.15">' +
          '<stop offset="0%" stop-color="#4d1d06"/>' +
          '<stop offset="22%" stop-color="#a84c12"/>' +
          '<stop offset="48%" stop-color="#d47222"/>' +
          '<stop offset="76%" stop-color="#87350a"/>' +
          '<stop offset="100%" stop-color="#3d1403"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="20.5" ry="2.5" fill="#000" opacity="0.5"/>' +
      // Faceted square amber glass
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#e08f43" stroke-opacity="0.52" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        // Glowing golden-orange inner liquid sheen
        '<rect x="14" y="55" width="36" height="64" fill="#f5a238" fill-opacity="0.22"/>' +
        '<ellipse cx="32" cy="55" rx="19" ry="2.4" fill="#ffd180" fill-opacity="0.45"/>' +
        // Vertical facet lines of square bottle
        '<line x1="17.5" y1="49" x2="17.5" y2="126" stroke="#ffce8a" stroke-opacity="0.32" stroke-width="1.2"/>' +
        '<line x1="46.5" y1="49" x2="46.5" y2="126" stroke="#290b02" stroke-opacity="0.42" stroke-width="1.2"/>' +
        '<rect x="12" y="120" width="40" height="8" fill="#5e2408" fill-opacity="0.5"/>' +
      '</g>' +
      // Copper-terracotta foil cap + iconic crimson ribbon medallion at neck
      '<rect x="25.5" y="16" width="13" height="15" rx="1.6" fill="#9c4218" stroke="#d97b3e" stroke-width="0.6"/>' +
      '<rect x="25.5" y="29" width="13" height="2.4" fill="#c91d2b"/>' +
      '<circle cx="32" cy="34" r="3" fill="#c91d2b" stroke="#e8c068" stroke-width="0.8"/>' +
      // Bevel glass specular highlights
      '<path d="M15.2,52 L15.2,119" stroke="#ffe5bd" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>' +
      '<path d="M16,49 L25,42" stroke="#ffe5bd" stroke-width="1.6" stroke-linecap="round" opacity="0.48"/>' +
      // Classic Square Beveled Cointreau Label
      '<rect x="15.5" y="65" width="33" height="43" rx="1.5" fill="#fbf3e1" stroke="#cf6e23" stroke-width="1.2"/>' +
      '<rect x="17.5" y="67" width="29" height="39" fill="none" stroke="#2c1910" stroke-width="0.8"/>' +
      // Orange blossom diamond emblem
      '<polygon points="32,70 35.5,73.5 32,77 28.5,73.5" fill="#e06d1b"/>' +
      '<circle cx="32" cy="73.5" r="1.3" fill="#fbf3e1"/>' +
      '<text x="32" y="88" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="4.8" textLength="25.5" lengthAdjust="spacingAndGlyphs" fill="#21120a">COINTREAU</text>' +
      '<line x1="20" y1="92" x2="44" y2="92" stroke="#cf6e23" stroke-width="0.8"/>' +
      '<text x="32" y="99.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.9" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#b34912">TRIPLE SEC</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-cointreau', 'Cointreau', inner);
  }

  function bottleBitters() {
    var gGlass = uid('bit-g');
    // Compact petite Angostura Bitters dasher bottle with iconic oversized cream paper label & yellow cap!
    var bodyPath =
      'M28,44 L36,44 L36,56 C36,61 45,63 45,70 L45,123 C45,126 42.5,128 39.5,128 ' +
      'L24.5,128 C21.5,128 19,126 19,123 L19,70 C19,63 28,61 28,56 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#240905"/>' +
          '<stop offset="35%" stop-color="#5e1b0f"/>' +
          '<stop offset="72%" stop-color="#3c0f08"/>' +
          '<stop offset="100%" stop-color="#1a0502"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="14.5" ry="2.2" fill="#000" opacity="0.48"/>' +
      // Dark brown bitters bottle
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#8c3926" stroke-opacity="0.5" stroke-width="1"/>' +
      // Signature bright golden-yellow ribbed dasher cap!
      '<rect x="27" y="31" width="10" height="14" rx="2" fill="#f5c92a" stroke="#b3880c" stroke-width="0.7"/>' +
      '<line x1="29.5" y1="32.5" x2="29.5" y2="43.5" stroke="#ffe77d" stroke-width="1.2" opacity="0.8"/>' +
      '<line x1="32" y1="32.5" x2="32" y2="43.5" stroke="#c99a12" stroke-width="0.8"/>' +
      '<line x1="34.5" y1="32.5" x2="34.5" y2="43.5" stroke="#c99a12" stroke-width="0.8"/>' +
      // White dasher neck collar
      '<rect x="27.5" y="45" width="9" height="4" fill="#f7f2e4"/>' +
      // Neck glass glint
      '<path d="M29.8,50 L29.8,58" stroke="#e8a68e" stroke-width="1.3" stroke-linecap="round" opacity="0.55"/>' +
      // ICONIC OVERSIZED CREAM PAPER LABEL flaring above the bottle shoulders!
      '<path d="M17.5,58 L46.5,58 L45.5,121 L18.5,121 Z" fill="#f6eed9" stroke="#cfc09c" stroke-width="0.9"/>' +
      // Subtle paper fold crease near flared upper corners
      '<path d="M17.5,58 L20,66 M46.5,58 L44,66" stroke="#d4c39e" stroke-width="0.7"/>' +
      // Vintage decorative red & charcoal typography bands
      '<rect x="19.5" y="61" width="25" height="57" fill="none" stroke="#9e1e1e" stroke-width="0.8"/>' +
      '<circle cx="32" cy="70" r="4.5" fill="none" stroke="#c29534" stroke-width="1"/>' +
      '<circle cx="32" cy="70" r="2.2" fill="#9e1e1e"/>' +
      '<text x="32" y="82.2" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.7" textLength="21.5" lengthAdjust="spacingAndGlyphs" fill="#9e1e1e">ANGOSTURA</text>' +
      '<line x1="21.5" y1="85.5" x2="42.5" y2="85.5" stroke="#24130d" stroke-width="0.8"/>' +
      '<text x="32" y="94.8" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="5.4" textLength="21.5" lengthAdjust="spacingAndGlyphs" fill="#1e100a">BITTERS</text>' +
      '<line x1="21.5" y1="98.5" x2="42.5" y2="98.5" stroke="#24130d" stroke-width="0.7"/>' +
      '<text x="32" y="105.8" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="4.2" fill="#5c2818">Aromatic</text>' +
      '<text x="32" y="112.8" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.6" textLength="19" lengthAdjust="spacingAndGlyphs" fill="#9e1e1e">DASH · 44%</text>' +
      // Dark glass bottom rim glint
      '<path d="M21,124.5 Q32,126.5 43,124.5" fill="none" stroke="#a6523c" stroke-opacity="0.55" stroke-width="1"/>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-bitters', 'Angostura Bitters', inner);
  }

  function bottleTonicWater() {
    var gGlass = uid('ton-g');
    var gLiq = uid('ton-l');
    var cBody = uid('ton-clip');
    // VINTAGE EMERALD-GREEN RIBBED TONIC BOTTLE — unmistakably distinct from Soda!
    var bodyPath =
      'M27,26 L37,26 L38,41 C39,47 48,51 48,62 C48,70 46,74 46,84 C46,95 49,103 49,122 ' +
      'C49,126 46,128 42,128 L22,128 C18,128 15,126 15,122 C15,103 18,95 18,84 ' +
      'C18,74 16,70 16,62 C16,51 25,47 26,41 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#0b3b29"/>' +
          '<stop offset="28%" stop-color="#1e8a62"/>' +
          '<stop offset="56%" stop-color="#2eb582"/>' +
          '<stop offset="86%" stop-color="#135c40"/>' +
          '<stop offset="100%" stop-color="#082b1e"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#8bf5ce" stop-opacity="0.52"/>' +
          '<stop offset="100%" stop-color="#1c7a56" stop-opacity="0.58"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="17.5" ry="2.4" fill="#000" opacity="0.48"/>' +
      // Emerald green ribbed glass silhouette
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#62dca9" stroke-opacity="0.58" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="48" width="36" height="81" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="48" rx="14" ry="2.2" fill="#c7ffea" fill-opacity="0.65"/>' +
        // Embossed vintage glass ribbing lines (upper shoulder & lower skirt)
        '<path d="M22,52 L22,68 M27,50 L27,68 M37,50 L37,68 M42,52 L42,68" stroke="#a6ffd9" stroke-opacity="0.28" stroke-width="1.2"/>' +
        '<path d="M20,104 L20,124 M26,104 L26,124 M32,104 L32,124 M38,104 L38,124 M44,104 L44,124" stroke="#a6ffd9" stroke-opacity="0.25" stroke-width="1.2"/>' +
        // Sparkling quinine fizz bubbles
        '<circle cx="24" cy="59" r="1.2" fill="#e6fff6" opacity="0.78"/>' +
        '<circle cx="38" cy="56" r="1" fill="#e6fff6" opacity="0.72"/>' +
        '<circle cx="31" cy="63" r="1.4" fill="#e6fff6" opacity="0.65"/>' +
        '<circle cx="40" cy="112" r="1.2" fill="#e6fff6" opacity="0.7"/>' +
        '<circle cx="25" cy="116" r="1" fill="#e6fff6" opacity="0.6"/>' +
      '</g>' +
      // Antique GOLD crown cap (distinct from Soda's silver cap!)
      '<path d="M25.5,24 L27,18.5 L37,18.5 L38.5,24 Z" fill="#e0b248" stroke="#8f6818" stroke-width="0.7"/>' +
      '<rect x="25.5" y="23.5" width="13" height="2.4" rx="0.8" fill="#f5d376"/>' +
      '<rect x="26.5" y="27" width="11" height="6" fill="#0d4a34"/>' +
      '<line x1="26.5" y1="30" x2="37.5" y2="30" stroke="#e5bd5a" stroke-width="1.1"/>' +
      // Specular glass highlight
      '<path d="M19.8,58 C18.5,67 20.5,78 20.5,88 C20.5,98 18.8,108 18.8,120" fill="none" stroke="#d9fff0" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>' +
      // Bold Emerald & Gold Art Deco TONIC Badge with Quinine Star
      '<polygon points="18,68 46,68 48,72 48,101 46,105 18,105 16,101 16,72" fill="#f9f2d8" stroke="#d9a841" stroke-width="1.4"/>' +
      '<rect x="18.2" y="70.2" width="27.6" height="32.6" rx="1.2" fill="#0e4d36" stroke="#d9a841" stroke-width="0.8"/>' +
      // 8-point Quinine Star emblem
      '<path d="M32,72 L33.1,75.4 L36.5,76.5 L33.1,77.6 L32,81 L30.9,77.6 L27.5,76.5 L30.9,75.4 Z" fill="#f4cf6b"/>' +
      '<text x="32" y="91.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="7.2" textLength="23" lengthAdjust="spacingAndGlyphs" fill="#fff6d6">TONIC</text>' +
      '<line x1="21" y1="94.8" x2="43" y2="94.8" stroke="#d9a841" stroke-width="0.7"/>' +
      '<text x="32" y="100.3" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.9" textLength="21" lengthAdjust="spacingAndGlyphs" fill="#98f0c8">QUININE</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-tonic', 'Tonic Water', inner);
  }

  function bottleSodaWater() {
    var gGlass = uid('sod-g');
    var gLiq = uid('sod-l');
    var cBody = uid('sod-clip');
    // TALL SLEEK CRYSTAL-BLUE SPARKLING SODA BOTTLE — unmistakable contrast vs Emerald Tonic!
    var bodyPath =
      'M27,20 L37,20 L37,37 C37,43 46.5,47 46.5,56 L46.5,123 C46.5,126 44,128 41,128 ' +
      'L23,128 C20,128 17.5,126 17.5,123 L17.5,56 C17.5,47 27,43 27,37 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gGlass + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#2c84bd"/>' +
          '<stop offset="30%" stop-color="#8edbff"/>' +
          '<stop offset="60%" stop-color="#d4f3ff"/>' +
          '<stop offset="86%" stop-color="#4da8de"/>' +
          '<stop offset="100%" stop-color="#1d6596"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#dff7ff" stop-opacity="0.72"/>' +
          '<stop offset="60%" stop-color="#8fd9fc" stop-opacity="0.58"/>' +
          '<stop offset="100%" stop-color="#419ed4" stop-opacity="0.76"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16" ry="2.4" fill="#000" opacity="0.44"/>' +
      '<path d="' + bodyPath + '" fill="url(#' + gGlass + ')" stroke="#c7f0ff" stroke-opacity="0.72" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="16" y="47" width="32" height="82" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="47" rx="14.5" ry="2.2" fill="#ffffff" fill-opacity="0.88"/>' +
        // Dense sparkling soda bubbles rising inside
        '<circle cx="24" cy="56" r="1.5" fill="#ffffff" opacity="0.88"/>' +
        '<circle cx="36" cy="53" r="1.2" fill="#ffffff" opacity="0.85"/>' +
        '<circle cx="30" cy="61" r="1.8" fill="#ffffff" opacity="0.75"/>' +
        '<circle cx="41" cy="60" r="1.1" fill="#ffffff" opacity="0.82"/>' +
        '<circle cx="26" cy="112" r="1.6" fill="#ffffff" opacity="0.8"/>' +
        '<circle cx="35" cy="118" r="1.3" fill="#ffffff" opacity="0.78"/>' +
        '<circle cx="41" cy="110" r="1.1" fill="#ffffff" opacity="0.72"/>' +
        '<circle cx="29" cy="121" r="1.0" fill="#ffffff" opacity="0.75"/>' +
        '<path d="M17.5,121 Q32,124.5 46.5,121 L46.5,128 L17.5,128 Z" fill="#e0f7ff" fill-opacity="0.5"/>' +
      '</g>' +
      // Crisp SILVER/CHROME crown cap
      '<path d="M25.5,19 L27,13.5 L37,13.5 L38.5,19 Z" fill="#d7ebf7" stroke="#5b8db3" stroke-width="0.7"/>' +
      '<rect x="25.5" y="18.5" width="13" height="2.4" rx="0.8" fill="#ffffff"/>' +
      '<rect x="27" y="23" width="10" height="5" fill="#1e72b0"/>' +
      // Bright icy crystal highlight
      '<path d="M21,55 L21,120" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.72"/>' +
      '<path d="M28,39 C26,45 21.8,48 21,54" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.68"/>' +
      // Crisp Polar-White & Royal-Azure Art Deco SODA Badge
      '<rect x="16.5" y="67" width="31" height="37" rx="3" fill="#ffffff" stroke="#16609c" stroke-width="1.4"/>' +
      '<rect x="18.5" y="69" width="27" height="33" rx="2" fill="none" stroke="#5ec2f2" stroke-width="0.9"/>' +
      // Sparkling trio of bubbles emblem
      '<circle cx="29" cy="75.5" r="2.1" fill="#46b2eb"/>' +
      '<circle cx="34.5" cy="74" r="1.5" fill="#1a6fb0"/>' +
      '<circle cx="32.5" cy="78" r="1.1" fill="#8ad8ff"/>' +
      '<rect x="18.5" y="81.5" width="27" height="12" fill="#16609c"/>' +
      '<text x="32" y="90" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="7.8" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#ffffff">SODA</text>' +
      '<text x="32" y="99" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.6" textLength="22.5" lengthAdjust="spacingAndGlyphs" fill="#16609c">SPARKLING</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-soda', 'Soda Water', inner);
  }

  function bottleCola() {
    var gLiq = uid('col-l');
    var cBody = uid('col-clip');
    // Classic contoured vintage hobble-skirt glass cola bottle
    var bodyPath =
      'M27,22 L37,22 L38,38 C39,46 47,53 47,64 C47,73 43,78 43,86 C43,95 48,103 48,118 ' +
      'C48,124 45.5,128 42,128 L22,128 C18.5,128 16,124 16,118 C16,103 21,95 21,86 ' +
      'C21,78 17,73 17,64 C17,53 25,46 26,38 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.15">' +
          '<stop offset="0%" stop-color="#120401"/>' +
          '<stop offset="28%" stop-color="#4d1e0a"/>' +
          '<stop offset="52%" stop-color="#6e2b0d"/>' +
          '<stop offset="82%" stop-color="#290d03"/>' +
          '<stop offset="100%" stop-color="#0d0300"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.5"/>' +
      // Faint green-tint vintage glass outline around dark cola
      '<path d="' + bodyPath + '" fill="#b5d6c5" fill-opacity="0.16" stroke="#c8e3d6" stroke-opacity="0.46" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="45" width="36" height="84" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="45" rx="13" ry="2" fill="#b35c2b" fill-opacity="0.6"/>' +
        // Vertical hobble-skirt flutes
        '<path d="M21,100 L19.5,123 M26,100 L25.5,123 M32,100 L32,123 M38,100 L38.5,123 M43,100 L44.5,123" stroke="#9e532a" stroke-opacity="0.28" stroke-width="1.2"/>' +
        // Tiny golden-amber fizzy bubbles
        '<circle cx="26" cy="55" r="1.1" fill="#f5b878" opacity="0.72"/>' +
        '<circle cx="37" cy="52" r="1" fill="#f5b878" opacity="0.68"/>' +
        '<circle cx="31" cy="61" r="1.3" fill="#f5b878" opacity="0.55"/>' +
      '</g>' +
      // Classic ruby-red crown cap
      '<path d="M25.5,21 L27,15.5 L37,15.5 L38.5,21 Z" fill="#d11926" stroke="#7d0b13" stroke-width="0.7"/>' +
      '<rect x="25.5" y="20.5" width="13" height="2.2" rx="0.7" fill="#f5424e"/>' +
      // S-curve contoured glass highlight
      '<path d="M26,44 C21,52 20,61 21,69 C22,76 24,80 24,87 C24,94 20,104 20,118" fill="none" stroke="#ffe5cc" stroke-width="2.1" stroke-linecap="round" opacity="0.48"/>' +
      // Signature Crimson Waist Band with crisp white COLA lettering
      '<path d="M18.5,73 Q32,75 45.5,73 L44.5,95 Q32,97 19.5,95 Z" fill="#cc1624" stroke="#f7e3c6" stroke-width="0.8"/>' +
      '<path d="M19.2,76.5 Q32,78 44.8,76.5" fill="none" stroke="#ffffff" stroke-width="0.9" opacity="0.8"/>' +
      '<path d="M19.8,92 Q32,93.5 44.2,92" fill="none" stroke="#ffffff" stroke-width="0.9" opacity="0.8"/>' +
      '<text x="32" y="87.6" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-weight="bold" font-size="8" textLength="20" lengthAdjust="spacingAndGlyphs" fill="#ffffff">COLA</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-cola', 'Cola', inner);
  }

  function bottleLimeJuice() {
    var gLiq = uid('lim-l');
    var cBody = uid('lim-clip');
    // Frosted bar-rail juice bottle with chrome speed-pourer spout!
    var bodyPath =
      'M26,34 L38,34 L39,45 C40,50 48,54 48,64 L48,122 C48,126 45,128 41.5,128 ' +
      'L22.5,128 C19,128 16,126 16,122 L16,64 C16,54 24,50 25,45 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.2">' +
          '<stop offset="0%" stop-color="#5a8f1b"/>' +
          '<stop offset="30%" stop-color="#a8db46"/>' +
          '<stop offset="62%" stop-color="#c3eb67"/>' +
          '<stop offset="90%" stop-color="#76b028"/>' +
          '<stop offset="100%" stop-color="#477312"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.45"/>' +
      // Chrome speed-pourer nozzle at top!
      '<path d="M30.5,24 L31.2,11 L35.5,7.5 L36.8,9.2 L33.6,13 L33.5,24 Z" fill="#dce7ed" stroke="#6c828f" stroke-width="0.6"/>' +
      // Fresh green silicone speed-pour collar
      '<rect x="25.5" y="23" width="13" height="12" rx="2" fill="#2e7d32" stroke="#68ba49" stroke-width="0.6"/>' +
      '<line x1="25.5" y1="27" x2="38.5" y2="27" stroke="#9ee060" stroke-width="1"/>' +
      '<line x1="25.5" y1="31" x2="38.5" y2="31" stroke="#1b541f" stroke-width="0.9"/>' +
      // Frosted translucent bottle body
      '<path d="' + bodyPath + '" fill="#eefad2" fill-opacity="0.28" stroke="#d5f09e" stroke-opacity="0.6" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="14" y="54" width="36" height="75" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="54" rx="15" ry="2.6" fill="#e6f7b0" fill-opacity="0.88"/>' +
        // Delicate fresh citrus pulp flecks
        '<circle cx="24" cy="64" r="1" fill="#ebffbd" opacity="0.65"/>' +
        '<circle cx="40" cy="62" r="0.9" fill="#ebffbd" opacity="0.6"/>' +
        '<circle cx="26" cy="116" r="1.2" fill="#466e14" opacity="0.45"/>' +
        '<circle cx="38" cy="119" r="1" fill="#466e14" opacity="0.4"/>' +
        '<path d="M16,121 Q32,124 48,121 L48,128 L16,128 Z" fill="#e4f5b8" fill-opacity="0.35"/>' +
      '</g>' +
      // Soft frosted diffused glass sheen
      '<path d="M19.8,63 L19.8,118" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.42"/>' +
      // Fresh Citrus Art Deco Label
      '<rect x="17.5" y="68" width="29" height="40" rx="2.5" fill="#fbfcf2" stroke="#428226" stroke-width="1.2"/>' +
      '<rect x="19.5" y="70" width="25" height="36" rx="1.5" fill="none" stroke="#9ed446" stroke-width="0.8"/>' +
      // Cute half-lime slice emblem
      '<path d="M25,79 A7,7 0 0,1 39,79 Z" fill="#2e7d2c"/>' +
      '<path d="M26.5,78.5 A5.5,5.5 0 0,1 37.5,78.5 Z" fill="#b9e84d"/>' +
      '<line x1="32" y1="78.5" x2="32" y2="73.5" stroke="#fbfcf2" stroke-width="0.7"/>' +
      '<line x1="32" y1="78.5" x2="28" y2="75" stroke="#fbfcf2" stroke-width="0.7"/>' +
      '<line x1="32" y1="78.5" x2="36" y2="75" stroke="#fbfcf2" stroke-width="0.7"/>' +
      '<text x="32" y="91.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="8.2" textLength="20" lengthAdjust="spacingAndGlyphs" fill="#255918">LIME</text>' +
      '<text x="32" y="100.2" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.6" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#5b9627">FRESH JUICE</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-lime', 'Fresh Lime Juice', inner);
  }

  function bottleSimpleSyrup() {
    var gLiq = uid('syr-l');
    var cBody = uid('syr-clip');
    // Charming apothecary swing-top (wire-bail) golden simple syrup bottle
    var bodyPath =
      'M26.5,32 L37.5,32 L38,44 C45,49 50,58 50,70 L48.5,121 C48.5,125.5 45.5,128 41.5,128 ' +
      'L22.5,128 C18.5,128 15.5,125.5 15.5,121 L14,70 C14,58 19,49 26,44 Z';
    var inner =
      '<defs>' +
        '<linearGradient id="' + gLiq + '" x1="0" y1="0" x2="1" y2="0.25">' +
          '<stop offset="0%" stop-color="#a87a20"/>' +
          '<stop offset="30%" stop-color="#f2d57c"/>' +
          '<stop offset="56%" stop-color="#fff0b3"/>' +
          '<stop offset="86%" stop-color="#c99934"/>' +
          '<stop offset="100%" stop-color="#875d12"/>' +
        '</linearGradient>' +
        '<clipPath id="' + cBody + '"><path d="' + bodyPath + '"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="32" cy="128.8" rx="17" ry="2.4" fill="#000" opacity="0.46"/>' +
      // Clear apothecary teardrop glass
      '<path d="' + bodyPath + '" fill="#fff4d1" fill-opacity="0.2" stroke="#f5dfa0" stroke-opacity="0.58" stroke-width="1"/>' +
      '<g clip-path="url(#' + cBody + ')">' +
        '<rect x="12" y="57" width="40" height="72" fill="url(#' + gLiq + ')"/>' +
        '<ellipse cx="32" cy="57" rx="17.5" ry="2.6" fill="#fffbe6" fill-opacity="0.82"/>' +
        '<path d="M16,120 Q32,124.5 48,120 L48,128 L16,128 Z" fill="#ffe799" fill-opacity="0.52"/>' +
      '</g>' +
      // Iconic ceramic swing-top stopper + red gasket + silver bail wire!
      '<rect x="26.5" y="21" width="11" height="8" rx="3" fill="#f7f2e4" stroke="#b8a88a" stroke-width="0.7"/>' +
      '<rect x="26" y="28.5" width="12" height="3.2" rx="1" fill="#c7432a"/>' +
      // Silver wire bail clasp curving down sides of neck
      '<path d="M26.5,25 L22.5,33 L26,38.5 L38,38.5 L41.5,33 L37.5,25" fill="none" stroke="#d5dfe6" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<circle cx="26" cy="38.5" r="1.2" fill="#e8f0f5"/>' +
      '<circle cx="38" cy="38.5" r="1.2" fill="#e8f0f5"/>' +
      // Glossy specular glass arc
      '<path d="M24,49 C19,55 17.5,63 18,72 L19.5,118" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.62"/>' +
      '<path d="M46,72 L45,116" stroke="#ffefc2" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>' +
      // Vintage Apothecary Kraft-Ivory Label
      '<rect x="17" y="69" width="30" height="39" rx="3" fill="#f7ebd0" stroke="#a67521" stroke-width="1.2"/>' +
      '<rect x="19" y="71" width="26" height="35" rx="2" fill="none" stroke="#c99636" stroke-width="0.8" stroke-dasharray="2,1"/>' +
      // Golden cane/honey drop ornament
      '<path d="M32,73.5 C34.5,76.8 34.8,79.5 32,80.5 C29.2,79.5 29.5,76.8 32,73.5 Z" fill="#c98e20"/>' +
      '<text x="32" y="91.5" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="6.4" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#4a2c0a">SYRUP</text>' +
      '<line x1="21.5" y1="95" x2="42.5" y2="95" stroke="#b88428" stroke-width="0.7"/>' +
      '<text x="32" y="101.2" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="3.7" textLength="22" lengthAdjust="spacingAndGlyphs" fill="#7d4f12">1:1 SIMPLE</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-syrup', 'Simple Syrup', inner);
  }

  function bottleFallback(ingredientId) {
    var safeName = String(ingredientId || 'SPIRIT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7) || 'SPIRIT';
    var inner =
      '<ellipse cx="32" cy="128.8" rx="16.5" ry="2.4" fill="#000" opacity="0.45"/>' +
      '<path d="M27,24 L37,24 L37,40 C37,46 47,49 47,58 L47,123 C47,126 44.5,128 41.5,128 L22.5,128 C19.5,128 17,126 17,123 L17,58 C17,49 27,46 27,40 Z" fill="#5e3a24" stroke="#cfa15b" stroke-width="1"/>' +
      '<rect x="26" y="14" width="12" height="11" rx="2" fill="#cfa15b"/>' +
      '<path d="M20.5,59 L20.5,118" stroke="#fff3db" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>' +
      '<rect x="19" y="68" width="26" height="36" rx="2" fill="#f5ead2" stroke="#b8883b" stroke-width="1"/>' +
      '<text x="32" y="89" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="6.4" fill="#2b170b">' + safeName + '</text>';
    return svgWrap('0 0 64 132', 'mb-svg-bottle mb-bottle-generic', safeName, inner);
  }

  var BOTTLE_RENDERERS = {
    gin: bottleGin,
    white_rum: bottleWhiteRum,
    bourbon: bottleBourbon,
    tequila: bottleTequila,
    campari: bottleCampari,
    sweet_vermouth: bottleSweetVermouth,
    cointreau: bottleCointreau,
    angostura_bitters: bottleBitters,
    tonic_water: bottleTonicWater,
    soda_water: bottleSodaWater,
    cola: bottleCola,
    lime_juice: bottleLimeJuice,
    simple_syrup: bottleSimpleSyrup
  };

  // =========================================================================
  // 2. PATRON AVATAR SVGs (8 Atmospheric Noir/Jazz Stylized Portraits)
  //    viewBox="0 0 96 96"
  // =========================================================================

  function avatarFrame(label, haloInner, haloMid, bgOuter, portraitInner) {
    var gHalo = uid('av-h');
    var cCirc = uid('av-c');
    var inner =
      '<defs>' +
        '<radialGradient id="' + gHalo + '" cx="50%" cy="42%" r="54%">' +
          '<stop offset="0%" stop-color="' + haloInner + '" stop-opacity="0.95"/>' +
          '<stop offset="48%" stop-color="' + haloMid + '" stop-opacity="0.52"/>' +
          '<stop offset="100%" stop-color="' + bgOuter + '" stop-opacity="1"/>' +
        '</radialGradient>' +
        '<clipPath id="' + cCirc + '"><circle cx="48" cy="48" r="43.5"/></clipPath>' +
      '</defs>' +
      // Circular midnight jazz medallion background & amber spotlight
      '<circle cx="48" cy="48" r="45.5" fill="#120d16"/>' +
      '<g clip-path="url(#' + cCirc + ')">' +
        '<rect x="0" y="0" width="96" height="96" fill="url(#' + gHalo + ')"/>' +
        // Subtle warm jazz bokeh motes
        '<circle cx="18" cy="24" r="2.2" fill="#ffe1a6" opacity="0.22"/>' +
        '<circle cx="78" cy="20" r="1.7" fill="#ffd282" opacity="0.25"/>' +
        '<circle cx="80" cy="42" r="2.6" fill="#ffbe6b" opacity="0.14"/>' +
        portraitInner +
      '</g>' +
      // Art Deco double brass frame ring
      '<circle cx="48" cy="48" r="44.2" fill="none" stroke="#d4a652" stroke-width="1.8"/>' +
      '<circle cx="48" cy="48" r="41.4" fill="none" stroke="#f7d894" stroke-opacity="0.32" stroke-width="0.7"/>';
    return svgWrap('0 0 96 96', 'mb-svg-avatar', label, inner);
  }

  function avatarLinSax() {
    var gBrass = uid('sax-b');
    var p =
      '<defs>' +
        '<linearGradient id="' + gBrass + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#fff0a6"/>' +
          '<stop offset="45%" stop-color="#e3aa36"/>' +
          '<stop offset="100%" stop-color="#8c5a0d"/>' +
        '</linearGradient>' +
      '</defs>' +
      // Charcoal jazz jacket & crisp open white collar
      '<path d="M12,96 C15,74 28,67 46,67 C64,67 78,74 82,96 Z" fill="#1d1b26"/>' +
      '<path d="M35,68 L46,84 L57,68 L52,66 L46,74 L40,66 Z" fill="#f5efe2"/>' +
      '<path d="M31,69 L44,88 L37,96 L24,96 Z" fill="#292636"/>' +
      // Neck & warm shaded face
      '<rect x="40.5" y="55" width="11" height="15" rx="4" fill="#d9a177"/>' +
      '<ellipse cx="46" cy="43" rx="14.5" ry="17.5" fill="#e5b088"/>' +
      '<path d="M31.5,43 C31.5,53 38,60 46,60 C41,58 36,52 36,43 Z" fill="#c78b62" opacity="0.45"/>' +
      // Slick midnight-jazz side-swept pompadour hair
      '<path d="M31,41 C29,27 38,18 50,19 C61,20 64,29 61,40 C58,31 53,27 45,27 C37,27 33,33 31,41 Z" fill="#1a141c"/>' +
      '<path d="M38,24 Q48,20 57,26" fill="none" stroke="#5c4b61" stroke-width="1.4" opacity="0.55"/>' +
      // Cool brows, eyes, relaxed jazz smile, soul patch
      '<path d="M37,38 Q40.5,36.5 43.5,38" fill="none" stroke="#241818" stroke-width="1.4" stroke-linecap="round"/>' +
      '<path d="M49,38 Q52,36.5 55.5,38" fill="none" stroke="#241818" stroke-width="1.4" stroke-linecap="round"/>' +
      '<circle cx="40.5" cy="41.5" r="1.6" fill="#1f1515"/>' +
      '<circle cx="52" cy="41.5" r="1.6" fill="#1f1515"/>' +
      '<circle cx="41" cy="41" r="0.5" fill="#fff"/>' +
      '<circle cx="52.5" cy="41" r="0.5" fill="#fff"/>' +
      '<path d="M46,42 L45,47.5 L47.5,48" fill="none" stroke="#b57a55" stroke-width="1.1" stroke-linecap="round"/>' +
      '<path d="M41.5,52 Q46.5,55 51.5,51.8" fill="none" stroke="#6b3426" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M44.5,56 L47.5,56 L46,58.5 Z" fill="#1f161b"/>' +
      // Gleaming Brass Saxophone Bell & Curve on right!
      '<path d="M64,96 C64,84 68,78 73,74 L78,56 L87,60 L79,82 C76,89 72,93 69,96 Z" fill="url(#' + gBrass + ')" stroke="#6e4408" stroke-width="0.9"/>' +
      '<ellipse cx="82.5" cy="58" rx="6.2" ry="3.2" transform="rotate(22 82.5 58)" fill="#5c3605" stroke="#ffe285" stroke-width="1.2"/>' +
      '<circle cx="71.5" cy="80" r="1.4" fill="#fff4bd"/>' +
      '<circle cx="69.5" cy="85" r="1.3" fill="#fff4bd"/>' +
      '<path d="M77,63 L73,74" stroke="#fff7cc" stroke-width="1.3" stroke-linecap="round" opacity="0.72"/>';
    return avatarFrame('Lin Ke - Saxophonist', '#f5b84c', '#7a441a', '#160f1c', p);
  }

  function avatarDetectiveChen() {
    var p =
      // Subtle diagonal rain streaks in lamp halo
      '<g stroke="#c7d8e8" stroke-opacity="0.22" stroke-width="0.8">' +
        '<line x1="16" y1="14" x2="10" y2="30"/><line x1="26" y1="10" x2="21" y2="24"/>' +
        '<line x1="74" y1="12" x2="68" y2="28"/><line x1="84" y1="24" x2="78" y2="40"/>' +
      '</g>' +
      // Khaki trench coat shoulders & upturned noir collar + dark tie
      '<path d="M10,96 C14,72 28,66 48,66 C68,66 82,72 86,96 Z" fill="#8f7856"/>' +
      '<path d="M40,68 L48,88 L56,68 Z" fill="#e6decb"/>' +
      '<polygon points="46,72 50,72 51,92 48,96 45,92" fill="#2c1f24"/>' +
      // Upturned trench collar lapels
      '<path d="M27,67 L37,59 L45,86 L34,84 Z" fill="#a88f68" stroke="#5e4b32" stroke-width="0.9"/>' +
      '<path d="M69,67 L59,59 L51,86 L62,84 Z" fill="#a88f68" stroke="#5e4b32" stroke-width="0.9"/>' +
      // Neck & sharp noir jawline
      '<rect x="42" y="56" width="12" height="13" rx="3" fill="#cfa07c"/>' +
      '<path d="M34,38 L62,38 L61,51 C60,57 54,61 48,61 C42,61 36,57 35,51 Z" fill="#dca984"/>' +
      // Cool hat-brim shadow across upper eyes
      '<path d="M34,36 L62,36 L62,43 Q48,40 34,43 Z" fill="#22171d" opacity="0.45"/>' +
      // Sharp focused detective eyes & stoic mouth
      '<line x1="37" y1="41.5" x2="44" y2="42.2" stroke="#1e1518" stroke-width="1.6" stroke-linecap="round"/>' +
      '<line x1="59" y1="41.5" x2="52" y2="42.2" stroke="#1e1518" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="41" cy="44.2" r="1.5" fill="#171014"/>' +
      '<circle cx="55" cy="44.2" r="1.5" fill="#171014"/>' +
      '<path d="M48,44 L47.2,50 L49.5,50.5" fill="none" stroke="#9e6d4d" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M43.5,54.8 L52.5,54.2" stroke="#5e3226" stroke-width="1.5" stroke-linecap="round"/>' +
      // Classic Tilted Noir Fedora Hat with ribbon band
      '<path d="M28,35 L33,19 C38,16 58,16 63,19 L68,35 Z" fill="#36323d" stroke="#1b1821" stroke-width="0.9"/>' +
      '<path d="M30,30 L66,30 L67,34.5 L29,34.5 Z" fill="#17131a"/>' +
      '<path d="M30,32.5 L66,32.5" stroke="#c99c4d" stroke-width="0.8" opacity="0.65"/>' +
      '<path d="M18,36 Q48,29 78,36 Q48,41 18,36 Z" fill="#46414f" stroke="#1c1922" stroke-width="1"/>';
    return avatarFrame('Detective Chen', '#d9a452', '#524034', '#11111a', p);
  }

  function avatarWriterSu() {
    var p =
      // Dark sweater shoulders & cozy ochre-cream knit scarf
      '<path d="M14,96 C18,74 30,68 48,68 C66,68 78,74 82,96 Z" fill="#231c29"/>' +
      // Back wavy dark shoulder-length bob hair
      '<path d="M27,42 C24,56 26,69 32,73 L64,73 C70,69 72,56 69,42 Z" fill="#1e1520"/>' +
      // Warm knit cream-and-ochre scarf draped softly
      '<path d="M29,67 Q48,77 67,67 C70,74 67,82 59,84 L37,84 C29,82 26,74 29,67 Z" fill="#d9a86c" stroke="#996832" stroke-width="0.9"/>' +
      '<path d="M51,77 L61,77 L58,96 L47,96 Z" fill="#e6be85" stroke="#996832" stroke-width="0.8"/>' +
      '<line x1="33" y1="74" x2="62" y2="74" stroke="#f5deb3" stroke-width="1.2" opacity="0.65"/>' +
      // Neck & delicate face
      '<rect x="43" y="55" width="10" height="14" rx="4" fill="#e8be9e"/>' +
      '<ellipse cx="48" cy="44" rx="13.5" ry="16" fill="#f3cbb0"/>' +
      // Soft side-swept bangs
      '<path d="M33,40 C35,28 45,25 56,28 C62,30 64,37 62,43 C58,34 46,32 33,40 Z" fill="#1e1520"/>' +
      // Delicate round vintage gold glasses
      '<circle cx="42" cy="44.5" r="5" fill="#fff7e6" fill-opacity="0.14" stroke="#cfa14c" stroke-width="1.2"/>' +
      '<circle cx="54" cy="44.5" r="5" fill="#fff7e6" fill-opacity="0.14" stroke="#cfa14c" stroke-width="1.2"/>' +
      '<line x1="47" y1="44.5" x2="49" y2="44.5" stroke="#cfa14c" stroke-width="1.2"/>' +
      // Thoughtful eyes & serene smile
      '<circle cx="42" cy="44.5" r="1.4" fill="#21161a"/>' +
      '<circle cx="54" cy="44.5" r="1.4" fill="#21161a"/>' +
      '<circle cx="42.5" cy="44" r="0.45" fill="#fff"/>' +
      '<circle cx="54.5" cy="44" r="0.45" fill="#fff"/>' +
      '<path d="M44.5,53 Q48,55.5 51.5,53" fill="none" stroke="#a64b4b" stroke-width="1.3" stroke-linecap="round"/>' +
      // Artistic tilted deep burgundy velvet beret!
      '<path d="M26,33 C25,18 46,12 65,20 C73,23 72,33 63,34 C50,29 36,30 26,33 Z" fill="#7d1c30" stroke="#470b18" stroke-width="0.9"/>' +
      '<path d="M48,15 L50,11" stroke="#591020" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M34,24 Q48,18 62,23" fill="none" stroke="#b53a53" stroke-width="1.5" opacity="0.55"/>' +
      // Tiny golden fountain pen nib gleaming near collar
      '<polygon points="31,85 34,90 31,94 28,90" fill="#e8bf60" stroke="#855c14" stroke-width="0.6"/>';
    return avatarFrame('Su Wan - Novelist', '#f2b866', '#7d3b2b', '#17101f', p);
  }

  function avatarSingerVivian() {
    var p =
      // Sculpted glamorous 1940s auburn-dark finger-wave hair backdrop
      '<path d="M27,36 C21,46 21,62 28,72 C34,76 62,76 68,72 C75,62 74,46 69,36 C65,20 33,20 27,36 Z" fill="#3b1518"/>' +
      // Velvet crimson evening gown neckline & graceful shoulders
      '<path d="M14,96 C19,75 30,70 48,70 C66,70 77,75 82,96 Z" fill="#f3cbb0"/>' +
      '<path d="M14,96 C18,80 28,76 34,76 Q48,88 62,76 C68,76 78,80 82,96 Z" fill="#a8132b" stroke="#610817" stroke-width="0.9"/>' +
      // Shimmering pearl necklace
      '<path d="M36,74 Q48,82 60,74" fill="none" stroke="#fff7e8" stroke-width="2.4" stroke-dasharray="1,3.2" stroke-linecap="round"/>' +
      // Slender neck & luminous face
      '<rect x="43" y="55" width="10" height="16" rx="4" fill="#e8ba9a"/>' +
      '<ellipse cx="48" cy="43" rx="13.5" ry="16" fill="#f6d2b8"/>' +
      // Glamorous swept finger-wave bangs & golden Deco hairpin!
      '<path d="M33,40 C34,25 48,21 61,27 C64,31 64,38 62,43 C58,34 50,31 43,34 C38,36 36,39 33,40 Z" fill="#4f1c20"/>' +
      '<path d="M35,34 Q46,27 59,31" fill="none" stroke="#8c3638" stroke-width="1.8" opacity="0.55"/>' +
      '<polygon points="57,28 62,25.5 63.5,28.5 58.5,31" fill="#f7d574" stroke="#9e721a" stroke-width="0.6"/>' +
      '<circle cx="60.5" cy="28.2" r="1" fill="#ffffff"/>' +
      // Pearl drop earrings
      '<circle cx="34" cy="51" r="2.2" fill="#fff7e8" stroke="#d4b483" stroke-width="0.6"/>' +
      '<circle cx="62" cy="51" r="2.2" fill="#fff7e8" stroke="#d4b483" stroke-width="0.6"/>' +
      // Winged eyeliner, arched brows, & bold crimson lipstick smile
      '<path d="M37.5,38.5 Q41,36.2 44.5,38.2" fill="none" stroke="#2e1316" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M51.5,38.2 Q55,36.2 58.5,38.5" fill="none" stroke="#2e1316" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M37.5,42 Q41.5,40.5 44.5,42.5" fill="none" stroke="#1f0e12" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M58.5,42 Q54.5,40.5 51.5,42.5" fill="none" stroke="#1f0e12" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="41.5" cy="43" r="1.4" fill="#1f0e12"/>' +
      '<circle cx="54.5" cy="43" r="1.4" fill="#1f0e12"/>' +
      '<circle cx="42" cy="42.5" r="0.45" fill="#fff"/>' +
      '<circle cx="55" cy="42.5" r="0.45" fill="#fff"/>' +
      // Classic crimson ruby lips
      '<path d="M43,52.2 Q46,50.4 48,51.6 Q50,50.4 53,52.2 Q48,56.2 43,52.2 Z" fill="#c71832"/>';
    return avatarFrame('Vivian - Jazz Singer', '#ff946e', '#8c2238', '#1a0b17', p);
  }

  function avatarArchitectZhou() {
    var p =
      // Tailored charcoal tweed blazer & crisp white dress shirt
      '<path d="M12,96 C16,74 29,67 48,67 C67,67 80,74 84,96 Z" fill="#2c303b"/>' +
      '<polygon points="37,68 48,88 59,68" fill="#f7f4ec"/>' +
      '<path d="M33,68 L45,92 L38,96 L24,96 Z" fill="#3a404f"/>' +
      '<path d="M63,68 L51,92 L58,96 L72,96 Z" fill="#3a404f"/>' +
      // Dapper burgundy-and-gold silk bow tie!
      '<polygon points="48,73 41,69.5 41,76.5" fill="#9c2234" stroke="#590f1b" stroke-width="0.6"/>' +
      '<polygon points="48,73 55,69.5 55,76.5" fill="#9c2234" stroke="#590f1b" stroke-width="0.6"/>' +
      '<rect x="46.2" y="71.2" width="3.6" height="3.6" rx="0.8" fill="#c9364a"/>' +
      // Neck & clean geometric jawline
      '<rect x="42.5" y="56" width="11" height="13" rx="3" fill="#dbb08c"/>' +
      '<path d="M34.5,39 C34.5,27 61.5,27 61.5,39 L60.5,51 C60,57 54.5,60.5 48,60.5 C41.5,60.5 36,57 35.5,51 Z" fill="#e8be9c"/>' +
      // Neat intellectual swept hair with distinguished silver temple streak
      '<path d="M33.5,41 C32,26 40,19 50,20 C60,21 64,28 62.5,41 C60,31 54,28 46,28 C38,28 35,33 33.5,41 Z" fill="#22232b"/>' +
      '<path d="M34.5,35 C36,30 39,28 43,27.5" fill="none" stroke="#c8ced9" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>' +
      // Signature geometric round tortoise/gold architect eyeglasses!
      '<circle cx="41.5" cy="43.5" r="5.4" fill="#fff9eb" fill-opacity="0.16" stroke="#c9933e" stroke-width="1.6"/>' +
      '<circle cx="54.5" cy="43.5" r="5.4" fill="#fff9eb" fill-opacity="0.16" stroke="#c9933e" stroke-width="1.6"/>' +
      '<line x1="46.9" y1="43.5" x2="49.1" y2="43.5" stroke="#c9933e" stroke-width="1.5"/>' +
      '<line x1="34.5" y1="42.8" x2="36.2" y2="43.2" stroke="#c9933e" stroke-width="1.2"/>' +
      '<line x1="61.5" y1="42.8" x2="59.8" y2="43.2" stroke="#c9933e" stroke-width="1.2"/>' +
      // Observant eyes & refined composed expression
      '<circle cx="41.5" cy="43.5" r="1.4" fill="#1c191f"/>' +
      '<circle cx="54.5" cy="43.5" r="1.4" fill="#1c191f"/>' +
      '<path d="M48,43.5 L47.5,49 L49.5,49.5" fill="none" stroke="#b58562" stroke-width="1.1" stroke-linecap="round"/>' +
      '<path d="M43.5,54 Q48,55.5 52.5,53.8" fill="none" stroke="#754132" stroke-width="1.3" stroke-linecap="round"/>';
    return avatarFrame('Zhou Yu - Architect', '#f0c478', '#5e4b3c', '#12141f', p);
  }

  function avatarSailorAlang() {
    var p =
      // Heavy upturned navy wool pea-coat collar & classic Breton striped undershirt!
      '<path d="M10,96 C14,72 28,66 48,66 C68,66 82,72 86,96 Z" fill="#172842"/>' +
      // Breton white-and-navy striped shirt center
      '<path d="M35,68 L48,92 L61,68 Z" fill="#f5f3ed"/>' +
      '<line x1="37" y1="73" x2="59" y2="73" stroke="#1d3b66" stroke-width="2.2"/>' +
      '<line x1="40" y1="79" x2="56" y2="79" stroke="#1d3b66" stroke-width="2.2"/>' +
      '<line x1="43" y1="85" x2="53" y2="85" stroke="#1d3b66" stroke-width="2.2"/>' +
      // Upturned heavy navy pea-coat collars + brass buttons
      '<path d="M24,68 L35,60 L44,88 L30,86 Z" fill="#21385c" stroke="#0f1d33" stroke-width="0.9"/>' +
      '<path d="M72,68 L61,60 L52,88 L66,86 Z" fill="#21385c" stroke="#0f1d33" stroke-width="0.9"/>' +
      '<circle cx="34" cy="90" r="2.2" fill="#e5b84c" stroke="#855e14" stroke-width="0.6"/>' +
      '<circle cx="62" cy="90" r="2.2" fill="#e5b84c" stroke="#855e14" stroke-width="0.6"/>' +
      // Strong neck & sun-tanned friendly face
      '<rect x="41.5" y="55" width="13" height="14" rx="4" fill="#c9885b"/>' +
      '<ellipse cx="48" cy="43" rx="14.5" ry="16.5" fill="#d99a6c"/>' +
      // Subtle rugged sea-air jaw stubble
      '<path d="M34.5,47 C35,56 41,60 48,60 C55,60 61,56 61.5,47 C58,53 53,55.5 48,55.5 C43,55.5 38,53 34.5,47 Z" fill="#5e3924" opacity="0.24"/>' +
      // Wind-tousled hair peeking under sailor watch cap
      '<path d="M32,37 C34,30 62,30 64,37 C59,33 53,34 48,32 C42,34 36,33 32,37 Z" fill="#241914"/>' +
      // Knitted navy sailor watch cap!
      '<path d="M31,34 C31,20 40,16 48,16 C56,16 65,20 65,34 Z" fill="#1c3254" stroke="#0e1b30" stroke-width="0.9"/>' +
      '<rect x="29.5" y="29" width="37" height="6.5" rx="3" fill="#274470" stroke="#0e1b30" stroke-width="0.8"/>' +
      '<line x1="36" y1="29.5" x2="36" y2="35" stroke="#152845" stroke-width="1"/>' +
      '<line x1="42" y1="29.5" x2="42" y2="35" stroke="#152845" stroke-width="1"/>' +
      '<line x1="48" y1="29.5" x2="48" y2="35" stroke="#152845" stroke-width="1"/>' +
      '<line x1="54" y1="29.5" x2="54" y2="35" stroke="#152845" stroke-width="1"/>' +
      '<line x1="60" y1="29.5" x2="60" y2="35" stroke="#152845" stroke-width="1"/>' +
      // Warm cheerful eyes & hearty grin
      '<path d="M37,39 Q41,37 44.5,39" fill="none" stroke="#241610" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M51.5,39 Q55,37 59,39" fill="none" stroke="#241610" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="41" cy="42.5" r="1.6" fill="#1c120e"/>' +
      '<circle cx="55" cy="42.5" r="1.6" fill="#1c120e"/>' +
      '<circle cx="41.6" cy="41.9" r="0.5" fill="#fff"/>' +
      '<circle cx="55.6" cy="41.9" r="0.5" fill="#fff"/>' +
      '<path d="M41.5,51 Q48,56.5 54.5,51 Z" fill="#fff9f0" stroke="#6b3222" stroke-width="1"/>';
    return avatarFrame('Alang - Ocean Sailor', '#f0b65b', '#3a556e', '#0d1524', p);
  }

  function avatarWatchmakerGu() {
    var p =
      // White dress shirt & vintage brown tweed waistcoat/vest with collar & gold pocket-watch chain!
      '<path d="M12,96 C16,74 29,67 48,67 C67,67 80,74 84,96 Z" fill="#ede4d3"/>' +
      '<path d="M20,71 L38,67 L48,83 L58,67 L76,71 L83,96 L13,96 Z" fill="#594331" stroke="#36261a" stroke-width="0.9"/>' +
      '<polygon points="46,72 50,72 50.5,82 48,85 45.5,82" fill="#7d2c24"/>' +
      '<line x1="48" y1="83" x2="48" y2="96" stroke="#2e1f14" stroke-width="1.1"/>' +
      '<circle cx="48" cy="87.5" r="1.4" fill="#c9a052"/>' +
      '<circle cx="48" cy="93" r="1.4" fill="#c9a052"/>' +
      // Gleaming gold pocket-watch chain curving across vest!
      '<path d="M28,88 Q38,95 48,88 Q58,95 68,88" fill="none" stroke="#f0c456" stroke-width="1.5" stroke-dasharray="2.2,1.2"/>' +
      // Neck & wise elder craftsman face
      '<rect x="42.5" y="56" width="11" height="13" rx="3" fill="#d9ad8c"/>' +
      '<ellipse cx="48" cy="43" rx="14" ry="16.5" fill="#e5ba9a"/>' +
      // Distinguished silver-gray hair
      '<path d="M33,42 C32,26 40,19 48,19 C56,19 64,26 63,42 C60,31 55,27 48,27 C41,27 36,31 33,42 Z" fill="#b8bcc4"/>' +
      '<path d="M36,25 Q48,20 60,25" fill="none" stroke="#e4e7ed" stroke-width="1.5" opacity="0.7"/>' +
      // Silver eyebrows & neat scholarly mustache
      '<path d="M37,38.5 Q41,37 44.5,38.5" fill="none" stroke="#9ea4b0" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M51.5,38.5 Q55,37 59,38.5" fill="none" stroke="#9ea4b0" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="41.5" cy="43" r="1.5" fill="#211c1c"/>' +
      '<path d="M40.5,51.5 Q44.5,48.5 48,51 Q51.5,48.5 55.5,51.5 Q51.5,53.5 48,52.2 Q44.5,53.5 40.5,51.5 Z" fill="#bfc4cc" stroke="#8a909c" stroke-width="0.5"/>' +
      // Iconic Brass Watchmaker's Loupe / Monocle over right eye with lens glint!
      '<circle cx="54.5" cy="43" r="6.2" fill="#9cd9f0" fill-opacity="0.34" stroke="#d9a53c" stroke-width="2.2"/>' +
      '<circle cx="54.5" cy="43" r="3.8" fill="none" stroke="#8f6314" stroke-width="0.9"/>' +
      '<circle cx="54.5" cy="43" r="1.7" fill="#1c191c"/>' +
      '<path d="M51.5,40.2 L54,38.5" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.82"/>' +
      '<path d="M60.5,43 L64,45" stroke="#d9a53c" stroke-width="1.4" stroke-linecap="round"/>';
    return avatarFrame('Master Gu - Watchmaker', '#f5c769', '#6e4e2a', '#161117', p);
  }

  function avatarMissLin() {
    var p =
      // Long silky midnight-dark hair backdrop
      '<path d="M27,36 C23,48 23,66 29,78 L67,78 C73,66 73,48 69,36 C65,20 31,20 27,36 Z" fill="#1e1726"/>' +
      // Chic midnight-velvet blouse & golden vintage star brooch
      '<path d="M14,96 C18,75 30,69 48,69 C66,69 78,75 82,96 Z" fill="#2b2140"/>' +
      '<path d="M36,70 Q48,82 60,70 L57,69 Q48,76 39,69 Z" fill="#f3d2bd"/>' +
      '<path d="M48,80 L49.4,83.4 L53,84.2 L49.4,85 L48,88.4 L46.6,85 L43,84.2 L46.6,83.4 Z" fill="#f2ca68"/>' +
      // Neck & warm gentle face
      '<rect x="43" y="55" width="10" height="15" rx="4" fill="#e8be9e"/>' +
      '<ellipse cx="48" cy="44" rx="13.2" ry="15.5" fill="#f5d1b8"/>' +
      // Soft curved bangs
      '<path d="M34,41 C35,28 45,24 55,27 C61,29 63,35 62,42 C58,34 51,32 45,33 C40,34 37,37 34,41 Z" fill="#1e1726"/>' +
      // Celebration Vintage Crimson-and-Gold Hair Ribbon at crown!
      '<path d="M48,22 C41,15 33,18 35,24 C37,27 43,25 48,23 Z" fill="#c92843" stroke="#751123" stroke-width="0.8"/>' +
      '<path d="M48,22 C55,15 63,18 61,24 C59,27 53,25 48,23 Z" fill="#c92843" stroke="#751123" stroke-width="0.8"/>' +
      '<circle cx="48" cy="22.8" r="2.6" fill="#f2c45e" stroke="#8c5f14" stroke-width="0.7"/>' +
      // Delicate gleaming gold teardrop earrings!
      '<path d="M34,50 C32.3,53 32.5,55.5 34,56.2 C35.5,55.5 35.7,53 34,50 Z" fill="#f7d26f" stroke="#9c7019" stroke-width="0.6"/>' +
      '<path d="M62,50 C60.3,53 60.5,55.5 62,56.2 C63.5,55.5 63.7,53 62,50 Z" fill="#f7d26f" stroke="#9c7019" stroke-width="0.6"/>' +
      // Warm smiling eyes, rosy cheeks, comforting smile
      '<circle cx="42" cy="43.5" r="1.5" fill="#1f1521"/>' +
      '<circle cx="54" cy="43.5" r="1.5" fill="#1f1521"/>' +
      '<circle cx="42.5" cy="43" r="0.5" fill="#fff"/>' +
      '<circle cx="54.5" cy="43" r="0.5" fill="#fff"/>' +
      '<ellipse cx="39" cy="48" rx="2.6" ry="1.4" fill="#e67e8c" opacity="0.35"/>' +
      '<ellipse cx="57" cy="48" rx="2.6" ry="1.4" fill="#e67e8c" opacity="0.35"/>' +
      '<path d="M43.5,52.2 Q48,55.8 52.5,52.2" fill="none" stroke="#b54354" stroke-width="1.5" stroke-linecap="round"/>';
    return avatarFrame('Miss Lin - Radio Host', '#f7b283', '#7d395c', '#160e1f', p);
  }

  function avatarFallback() {
    var p =
      '<path d="M16,96 C20,74 32,68 48,68 C64,68 76,74 80,96 Z" fill="#231f2e"/>' +
      '<circle cx="48" cy="44" r="15" fill="#322a40"/>' +
      '<path d="M26,34 Q48,28 70,34 Q48,38 26,34 Z" fill="#191421"/>' +
      '<path d="M34,33 L38,20 Q48,17 58,20 L62,33 Z" fill="#191421"/>';
    return avatarFrame('Midnight Patron', '#e8b058', '#5e3c24', '#130e1a', p);
  }

  var AVATAR_RENDERERS = {
    lin_sax: avatarLinSax,
    detective_chen: avatarDetectiveChen,
    writer_su: avatarWriterSu,
    singer_vivian: avatarSingerVivian,
    architect_zhou: avatarArchitectZhou,
    sailor_alang: avatarSailorAlang,
    watchmaker_gu: avatarWatchmakerGu,
    miss_lin: avatarMissLin
  };

  // =========================================================================
  // 3. GARNISH ICONS (viewBox="0 0 36 36")
  // =========================================================================

  var GARNISH_RENDERERS = {
    lime: function() {
      var body =
        '<path d="M4.5,24.5 A14,14 0 0,1 31.5,24.5 Z" fill="#2b7a2a" stroke="#184d18" stroke-width="1"/>' +
        '<path d="M7.2,23.5 A11.3,11.3 0 0,1 28.8,23.5 Z" fill="#effad4"/>' +
        '<path d="M9,22.8 A9.5,9.5 0 0,1 27,22.8 Z" fill="#9cd93b"/>' +
        '<line x1="18" y1="22.8" x2="18" y2="13.2" stroke="#effad4" stroke-width="1.2"/>' +
        '<line x1="18" y1="22.8" x2="11" y2="16.2" stroke="#effad4" stroke-width="1.2"/>' +
        '<line x1="18" y1="22.8" x2="25" y2="16.2" stroke="#effad4" stroke-width="1.2"/>' +
        '<path d="M10.2,17.2 A9,9 0 0,1 17,13.8" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-garnish', 'Lime Wedge', body);
    },
    mint: function() {
      var body =
        '<path d="M18,30 L18,18" stroke="#1e6b3a" stroke-width="1.6" stroke-linecap="round"/>' +
        // Left leaf
        '<path d="M18,22 C10,23 5,17 8,11 C13,11 18,15 18,22 Z" fill="#2ba359" stroke="#175930" stroke-width="0.9"/>' +
        '<path d="M16.5,20.5 L10,14" stroke="#85e6a4" stroke-width="0.8" stroke-linecap="round"/>' +
        // Right leaf
        '<path d="M18,22 C26,23 31,17 28,11 C23,11 18,15 18,22 Z" fill="#238c4b" stroke="#175930" stroke-width="0.9"/>' +
        '<path d="M19.5,20.5 L26,14" stroke="#78db98" stroke-width="0.8" stroke-linecap="round"/>' +
        // Center top crown leaf
        '<path d="M18,20 C12,15 13,7 18,5 C23,7 24,15 18,20 Z" fill="#3cc26e" stroke="#196637" stroke-width="0.9"/>' +
        '<path d="M18,18.5 L18,8" stroke="#aaf5c2" stroke-width="0.9" stroke-linecap="round"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-garnish', 'Fresh Mint', body);
    },
    orange_peel: function() {
      var body =
        // Spiraled tangerine orange twist with inner pith highlight & oil spritz
        '<path d="M8,26 C8,18 17,18 17,12 C17,7 24,6 27,10 C30,14 23,19 20,23 C17,27 21,30 27,28" ' +
        'fill="none" stroke="#eb7515" stroke-width="4.6" stroke-linecap="round"/>' +
        '<path d="M8,26 C8,18 17,18 17,12 C17,7 24,6 27,10 C30,14 23,19 20,23 C17,27 21,30 27,28" ' +
        'fill="none" stroke="#ffbe5c" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="6,3"/>' +
        '<circle cx="11" cy="11" r="1.2" fill="#ffd97d"/>' +
        '<circle cx="29" cy="19" r="1" fill="#ffd97d"/>' +
        '<circle cx="13" cy="8" r="0.8" fill="#ffe9ad"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-garnish', 'Orange Peel Twist', body);
    },
    cherry: function() {
      var body =
        // Elegant brass cocktail pick / stem
        '<path d="M19,16 C20,10 24,7 28,6" fill="none" stroke="#854524" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="28.5" cy="5.8" r="1.6" fill="#d9a643"/>' +
        // Glossy deep ruby Maraschino cherry
        '<circle cx="17" cy="22.5" r="8.2" fill="#9c0f26" stroke="#590613" stroke-width="1"/>' +
        '<circle cx="16.2" cy="21.5" r="6.4" fill="#c71835" opacity="0.65"/>' +
        '<path d="M12.5,19.5 A5,5 0 0,1 16.5,16.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.82"/>' +
        '<circle cx="12.2" cy="22" r="0.9" fill="#ffffff" opacity="0.7"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-garnish', 'Maraschino Cherry', body);
    },
    salt_rim: function() {
      var body =
        // Stylized coupe glass rim crusted with sparkling sea-salt crystals
        '<path d="M6,14 C7,23 13,26 18,26 C23,26 29,23 30,14" fill="none" stroke="#c7dce8" stroke-opacity="0.7" stroke-width="1.4"/>' +
        '<line x1="18" y1="26" x2="18" y2="32" stroke="#c7dce8" stroke-opacity="0.7" stroke-width="1.4"/>' +
        '<line x1="12" y1="32" x2="24" y2="32" stroke="#c7dce8" stroke-opacity="0.7" stroke-width="1.4" stroke-linecap="round"/>' +
        '<ellipse cx="18" cy="14" rx="12" ry="3.2" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-dasharray="1.8,1.8"/>' +
        '<ellipse cx="18" cy="14" rx="12" ry="3.2" fill="none" stroke="#d9f0ff" stroke-width="1"/>' +
        // Sparkling salt crystal glints
        '<path d="M10,8 L10.7,9.8 L12.5,10.5 L10.7,11.2 L10,13 L9.3,11.2 L7.5,10.5 L9.3,9.8 Z" fill="#ffffff"/>' +
        '<path d="M26,7 L26.6,8.5 L28,9 L26.6,9.5 L26,11 L25.4,9.5 L24,9 L25.4,8.5 Z" fill="#ffe7a8"/>' +
        '<circle cx="18" cy="9.5" r="1" fill="#ffffff"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-garnish', 'Salt Rim', body);
    }
  };

  // =========================================================================
  // 4. ICE TYPE ICONS (viewBox="0 0 36 36")
  // =========================================================================

  var ICE_RENDERERS = {
    cube: function() {
      var body =
        // Upper-right cube
        '<polygon points="22,6 30,10 22,14 14,10" fill="#e6faff" stroke="#7bc8e6" stroke-width="0.9"/>' +
        '<polygon points="14,10 22,14 22,22 14,18" fill="#a8e0f5" stroke="#62b2d4" stroke-width="0.9"/>' +
        '<polygon points="22,14 30,10 30,18 22,22" fill="#77c4e3" stroke="#4f9ebf" stroke-width="0.9"/>' +
        // Lower-left cube
        '<polygon points="14,15 22,19 14,23 6,19" fill="#eefcff" stroke="#7bc8e6" stroke-width="0.9"/>' +
        '<polygon points="6,19 14,23 14,31 6,27" fill="#b4e7fa" stroke="#62b2d4" stroke-width="0.9"/>' +
        '<polygon points="14,23 22,19 22,27 14,31" fill="#7ec9e8" stroke="#4f9ebf" stroke-width="0.9"/>' +
        '<line x1="9" y1="22" x2="12" y2="23.5" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-ice', 'Ice Cubes', body);
    },
    large_cube: function() {
      var body =
        // King-size crystal old-fashioned hand-carved ice block
        '<polygon points="18,5 30,11 18,17 6,11" fill="#ecfbff" stroke="#7ecbe8" stroke-width="1.1"/>' +
        '<polygon points="6,11 18,17 18,31 6,25" fill="#afe4f7" stroke="#5eb0d4" stroke-width="1.1"/>' +
        '<polygon points="18,17 30,11 30,25 18,31" fill="#75c2e3" stroke="#4a98ba" stroke-width="1.1"/>' +
        // Internal clear-ice refraction lines
        '<path d="M10,16 L15,19 L15,26" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>' +
        '<line x1="21" y1="20" x2="27" y2="17" stroke="#dff8ff" stroke-width="1.1" stroke-linecap="round" opacity="0.65"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-ice', 'Large Ice Cube', body);
    },
    crushed: function() {
      var body =
        // Sparkling mound of jagged crushed ice shards
        '<polygon points="6,27 12,18 19,27" fill="#9bd9f2" stroke="#5da8c9" stroke-width="0.8"/>' +
        '<polygon points="15,27 22,16 30,27" fill="#7ec6e6" stroke="#4d95b8" stroke-width="0.8"/>' +
        '<polygon points="11,24 18,11 25,24" fill="#d9f7ff" stroke="#76c4e3" stroke-width="0.8"/>' +
        '<polygon points="9,18 14,12 17,19" fill="#ffffff" fill-opacity="0.85" stroke="#8ad3ed" stroke-width="0.7"/>' +
        '<polygon points="20,16 26,11 28,20" fill="#c2f0ff" stroke="#6db9d9" stroke-width="0.7"/>' +
        '<polygon points="15,10 19,6 22,12" fill="#f0fcff" stroke="#85cfe8" stroke-width="0.7"/>' +
        '<circle cx="13" cy="9" r="1" fill="#ffffff"/>' +
        '<circle cx="27" cy="10" r="0.9" fill="#ffffff"/>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-ice', 'Crushed Ice', body);
    },
    none: function() {
      var body =
        '<circle cx="18" cy="18" r="11.5" fill="none" stroke="#c8b08a" stroke-opacity="0.68" stroke-width="1.6" stroke-dasharray="3,2"/>' +
        '<line x1="10.5" y1="25.5" x2="25.5" y2="10.5" stroke="#d99b52" stroke-width="1.8" stroke-linecap="round"/>' +
        '<text x="18" y="20.5" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-weight="bold" font-size="6.8" fill="#ebd6b0" opacity="0.88">UP</text>';
      return svgWrap('0 0 36 36', 'mb-svg-icon mb-icon-ice', 'No Ice (Straight Up)', body);
    }
  };

  // =========================================================================
  // 5. GLASSWARE ICONS (viewBox="0 0 32 36")
  // =========================================================================

  var GLASS_RENDERERS = {
    highball: function() {
      var body =
        '<path d="M9.5,4 L22.5,4 L21.5,31 C21.5,32.5 20,33.5 18.5,33.5 L13.5,33.5 C12,33.5 10.5,32.5 10.5,31 Z" ' +
        'fill="#a3d5ed" fill-opacity="0.16" stroke="#e6d7bd" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M10.5,28 L21.5,28 L21.3,31 C21.3,32.2 20,33 18.5,33 L13.5,33 C12,33 10.7,32.2 10.7,31 Z" fill="#f5e6cc" fill-opacity="0.35"/>' +
        '<line x1="12.5" y1="7" x2="13" y2="25" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>';
      return svgWrap('0 0 32 36', 'mb-svg-icon mb-icon-glass', 'Highball Glass', body);
    },
    rocks: function() {
      var body =
        '<path d="M6.5,11 L25.5,11 L24,31 C23.8,32.5 22.5,33.5 21,33.5 L11,33.5 C9.5,33.5 8.2,32.5 8,31 Z" ' +
        'fill="#e8be7d" fill-opacity="0.16" stroke="#e6d7bd" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<path d="M8.4,27 L23.6,27 L23.2,31 C23,32.2 22,33 20.8,33 L11.2,33 C10,33 9,32.2 8.8,31 Z" fill="#f5e6cc" fill-opacity="0.42"/>' +
        '<line x1="10" y1="14" x2="10.8" y2="24" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>';
      return svgWrap('0 0 32 36', 'mb-svg-icon mb-icon-glass', 'Rocks Glass', body);
    },
    coupe: function() {
      var body =
        '<path d="M5,7 L27,7 C27,15.5 22,20.5 16,20.5 C10,20.5 5,15.5 5,7 Z" ' +
        'fill="#f2c48d" fill-opacity="0.16" stroke="#e6d7bd" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<line x1="16" y1="20.5" x2="16" y2="32.5" stroke="#e6d7bd" stroke-width="1.6"/>' +
        '<ellipse cx="16" cy="33" rx="6.5" ry="1.6" fill="#e6d7bd" fill-opacity="0.35" stroke="#e6d7bd" stroke-width="1.2"/>' +
        '<path d="M8.5,10 C9.5,14 11.5,16.5 14,17.5" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.62"/>';
      return svgWrap('0 0 32 36', 'mb-svg-icon mb-icon-glass', 'Coupe Glass', body);
    }
  };

  // =========================================================================
  // 6. TOOL & UI ICONS (viewBox="0 0 32 32")
  // =========================================================================

  var TOOL_RENDERERS = {
    stir: function() {
      // Barspoon angled diagonally with graceful swirl arcs
      var body =
        '<path d="M23.5,5.5 L12.5,21.5" stroke="#e5c173" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M21,9 L22.5,10.5 M18.5,12.5 L20,14 M16,16 L17.5,17.5" stroke="#fff0c4" stroke-width="0.9" stroke-linecap="round"/>' +
        '<ellipse cx="10.2" cy="24.2" rx="3.4" ry="2.2" transform="rotate(-48 10.2 24.2)" fill="#e5c173" stroke="#9e7428" stroke-width="0.8"/>' +
        '<circle cx="24.2" cy="4.6" r="1.5" fill="#f7dca1"/>' +
        '<path d="M6,15 C6,10 11,7 16,8" fill="none" stroke="#9cd6eb" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2.5,2"/>' +
        '<path d="M26,17 C26,22 21,26 16,25.5" fill="none" stroke="#9cd6eb" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2.5,2"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Stir with Barspoon', body);
    },
    shake: function() {
      // Gleaming Art Deco cobbler cocktail shaker tilted with energetic motion lines
      var body =
        '<g transform="rotate(-22 16 16)">' +
          '<rect x="13" y="4.5" width="6" height="3.2" rx="1" fill="#f0d99e" stroke="#8c6c2d" stroke-width="0.8"/>' +
          '<path d="M11.5,8 L20.5,8 L22,12.5 L10,12.5 Z" fill="#d9e4eb" stroke="#6f8391" stroke-width="0.9"/>' +
          '<path d="M10,12.5 L22,12.5 L20.5,27 C20.4,28 19.5,28.5 18.5,28.5 L13.5,28.5 C12.5,28.5 11.6,28 11.5,27 Z" fill="#c7d6e0" stroke="#5e7280" stroke-width="1"/>' +
          '<line x1="13" y1="14.5" x2="13.8" y2="26" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.78"/>' +
        '</g>' +
        '<path d="M4.5,11 C3.5,14 3.5,17 5,20" fill="none" stroke="#f0c873" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path d="M26.5,10 C28,13 28.2,16.5 26.8,19.5" fill="none" stroke="#f0c873" stroke-width="1.4" stroke-linecap="round"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Shake Cocktail', body);
    },
    book: function() {
      // Vintage leather-bound Recipe Book with gold Art Deco corners & emblem
      var body =
        '<rect x="6" y="4.5" width="20" height="23" rx="2.2" fill="#6b281c" stroke="#d9aa52" stroke-width="1.3"/>' +
        '<rect x="6" y="4.5" width="4.2" height="23" rx="1.2" fill="#4a1911"/>' +
        '<line x1="10.5" y1="5" x2="10.5" y2="27" stroke="#d9aa52" stroke-width="0.9"/>' +
        // Cream page edges peeking on right
        '<line x1="25.2" y1="7" x2="25.2" y2="25" stroke="#f5ead0" stroke-width="1.4"/>' +
        // Gold Art Deco border & star emblem on cover
        '<rect x="12.5" y="7.5" width="10.5" height="17" rx="1" fill="none" stroke="#d9aa52" stroke-width="0.8"/>' +
        '<path d="M17.8,12 L18.7,14.8 L21.5,15.6 L18.7,16.4 L17.8,19.2 L16.9,16.4 L14.1,15.6 L16.9,14.8 Z" fill="#f2cf79"/>' +
        '<line x1="14.5" y1="21.5" x2="21" y2="21.5" stroke="#e0b860" stroke-width="0.9"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Recipe Book', body);
    },
    dump: function() {
      // Tilted glass emptying droplets cleanly into bar sink drain
      var body =
        '<g transform="rotate(-118 14 13)">' +
          '<path d="M10,7 L18,7 L17.2,18.5 L10.8,18.5 Z" fill="#c7dce8" fill-opacity="0.22" stroke="#e6d3b3" stroke-width="1.3" stroke-linejoin="round"/>' +
        '</g>' +
        // Pouring liquid droplets falling into drain
        '<path d="M19,17 C20.5,19.5 20.5,21.5 19,22.2 C17.5,21.5 17.5,19.5 19,17 Z" fill="#e08d4f"/>' +
        '<circle cx="22.5" cy="21" r="1.3" fill="#e08d4f" opacity="0.8"/>' +
        // Bar sink basin rim
        '<ellipse cx="18" cy="26.5" rx="9.5" ry="2.6" fill="none" stroke="#c9b493" stroke-width="1.3"/>' +
        '<ellipse cx="18" cy="26.5" rx="3.5" ry="1" fill="#8f785a"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Empty Glass', body);
    },
    sound_on: function() {
      var body =
        '<polygon points="6,12.5 11.5,12.5 17.5,7.5 17.5,24.5 11.5,19.5 6,19.5" fill="#e5be6c" stroke="#8c6723" stroke-width="0.9" stroke-linejoin="round"/>' +
        '<path d="M20.5,12 C22.8,14 22.8,18 20.5,20" fill="none" stroke="#f5d996" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M23.5,9 C27.2,12.8 27.2,19.2 23.5,23" fill="none" stroke="#e5be6c" stroke-width="1.7" stroke-linecap="round"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Sound On', body);
    },
    sound_off: function() {
      var body =
        '<polygon points="6,12.5 11.5,12.5 17.5,7.5 17.5,24.5 11.5,19.5 6,19.5" fill="#9c8a72" stroke="#594c3c" stroke-width="0.9" stroke-linejoin="round"/>' +
        '<line x1="21" y1="12.5" x2="27" y2="19.5" stroke="#e05c5c" stroke-width="2" stroke-linecap="round"/>' +
        '<line x1="27" y1="12.5" x2="21" y2="19.5" stroke="#e05c5c" stroke-width="2" stroke-linecap="round"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Sound Off', body);
    },
    music: function() {
      var body =
        '<path d="M12.5,22.5 L12.5,9 L24.5,6.5 L24.5,19.5" fill="none" stroke="#f0c975" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<line x1="12.5" y1="13" x2="24.5" y2="10.5" stroke="#f0c975" stroke-width="1.8"/>' +
        '<ellipse cx="9.8" cy="22.8" rx="3.3" ry="2.4" transform="rotate(-18 9.8 22.8)" fill="#f0c975"/>' +
        '<ellipse cx="21.8" cy="19.8" rx="3.3" ry="2.4" transform="rotate(-18 21.8 19.8)" fill="#f0c975"/>';
      return svgWrap('0 0 32 32', 'mb-svg-icon mb-icon-tool', 'Jazz Music', body);
    }
  };

  function iconFallback(viewBox, label) {
    return svgWrap(
      viewBox,
      'mb-svg-icon',
      label,
      '<circle cx="16" cy="16" r="10" fill="none" stroke="#d9ae5b" stroke-width="1.5"/>' +
      '<circle cx="16" cy="16" r="3" fill="#d9ae5b"/>'
    );
  }

  // =========================================================================
  // PUBLIC API (MB.SVG)
  // =========================================================================
  MB.SVG = {
    bottle: function(ingredientId) {
      var fn = BOTTLE_RENDERERS[ingredientId];
      return fn ? fn() : bottleFallback(ingredientId);
    },

    patronAvatar: function(avatarKey) {
      var fn = AVATAR_RENDERERS[avatarKey];
      return fn ? fn() : avatarFallback();
    },

    garnishIcon: function(garnishId) {
      var fn = GARNISH_RENDERERS[garnishId];
      return fn ? fn() : iconFallback('0 0 36 36', String(garnishId || 'Garnish'));
    },

    iceIcon: function(iceType) {
      var fn = ICE_RENDERERS[iceType];
      return fn ? fn() : iconFallback('0 0 36 36', String(iceType || 'Ice'));
    },

    glassIcon: function(glassId) {
      var fn = GLASS_RENDERERS[glassId];
      return fn ? fn() : iconFallback('0 0 32 36', String(glassId || 'Glass'));
    },

    toolIcon: function(toolName) {
      var fn = TOOL_RENDERERS[toolName];
      return fn ? fn() : iconFallback('0 0 32 32', String(toolName || 'Tool'));
    }
  };
})(window.MB = window.MB || {});
