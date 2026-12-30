(function () {
  'use strict';

  window.ChessApp = window.ChessApp || {};

  var PIECE_CODES = [
    'wp', 'wn', 'wb', 'wr', 'wq', 'wk',
    'bp', 'bn', 'bb', 'br', 'bq', 'bk'
  ];

  var LABELS = {
    wp: '白兵',
    wn: '白马',
    wb: '白象',
    wr: '白车',
    wq: '白后',
    wk: '白王',
    bp: '黑兵',
    bn: '黑马',
    bb: '黑象',
    br: '黑车',
    bq: '黑后',
    bk: '黑王'
  };

  var PALETTES = {
    w: {
      isWhite: true,
      fill: '#fbf7ee',
      shade: '#e2d7c2',
      shadeDeep: '#d6c8ad',
      glint: '#fffdf8',
      stroke: '#26201a',
      line: '#26201a',
      lineSoft: '#5a4e40',
      eyeFill: '#26201a',
      eyeGlint: '#fbf7ee',
      sw: '1.5'
    },
    b: {
      isWhite: false,
      fill: '#2a2521',
      shade: '#453d36',
      shadeDeep: '#1d1916',
      glint: '#5c5249',
      stroke: '#15120f',
      line: '#e5ddd0',
      lineSoft: '#cfc6b6',
      eyeFill: '#e5ddd0',
      eyeGlint: '#2a2521',
      sw: '1.5'
    }
  };

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function escapeAttr(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normalizeSize(size) {
    if (typeof size === 'number' && isFinite(size) && size > 0) {
      return String(size);
    }
    if (typeof size === 'string') {
      var trimmed = size.trim();
      if (trimmed) {
        return trimmed;
      }
    }
    return '';
  }

  function pStroke(p, extra) {
    return 'stroke="' + p.stroke + '" stroke-width="' + (extra || p.sw) + '" stroke-linecap="round" stroke-linejoin="round"';
  }

  function dStroke(color, width) {
    return 'fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round"';
  }

  function buildPawn(p) {
    var basePath =
      'M14.6 34.5 C13.3 34.9 13.0 35.9 13.6 36.8 L12.8 38.0 C12.5 38.8 13.0 39.5 14.0 39.5 ' +
      'L31.0 39.5 C32.0 39.5 32.5 38.8 32.2 38.0 L31.4 36.8 C32.0 35.9 31.7 34.9 30.4 34.5 Z';
    var bodyPath =
      'M19.3 25.9 C19.0 29.0 16.5 31.7 14.6 34.5 L30.4 34.5 C28.5 31.7 26.0 29.0 25.7 25.9 Z';
    var collarPath =
      'M17.3 23.8 C16.0 24.1 16.0 25.5 17.5 26.0 Q22.5 26.9 27.5 26.0 ' +
      'C29.0 25.5 29.0 24.1 27.7 23.8 Q22.5 24.6 17.3 23.8 Z';

    var bodyShade = p.isWhite
      ? '<path d="M23.5 26.2 C23.6 29.2 25.0 32.0 26.8 34.5 L30.4 34.5 C28.5 31.7 26.0 29.0 25.7 25.9 Z" fill="' + p.shade + '"/>' +
        '<path d="M18.9 26.3 Q22.5 27.4 26.1 26.3 L25.8 27.6 Q22.5 28.6 19.2 27.6 Z" fill="' + p.shadeDeep + '"/>'
      : '<path d="M19.3 25.9 C19.0 29.0 16.5 31.7 14.6 34.5 L18.5 34.5 C20.1 31.8 21.3 29.0 21.4 26.2 Z" fill="' + p.shade + '"/>' +
        '<path d="M24.2 26.1 C24.6 29.1 26.4 31.9 28.2 34.5 L30.4 34.5 C28.5 31.7 26.0 29.0 25.7 25.9 Z" fill="' + p.shadeDeep + '"/>';

    var baseShade = p.isWhite
      ? '<path d="M25.0 34.8 L30.4 34.5 C31.7 34.9 32.0 35.9 31.4 36.8 L32.2 38.0 C32.5 38.8 32.0 39.5 31.0 39.5 L25.8 39.5 C26.6 38.4 26.4 36.2 25.0 34.8 Z" fill="' + p.shade + '"/>'
      : '<path d="M14.6 34.5 C13.3 34.9 13.0 35.9 13.6 36.8 L12.8 38.0 C12.5 38.8 13.0 39.5 14.0 39.5 L19.4 39.5 C18.5 38.4 18.6 36.2 19.6 34.7 Z" fill="' + p.shade + '"/>';

    var headDecor = p.isWhite
      ? '<path d="M24.7 16.7 A4.1 4.1 0 0 1 19.6 23.2 A4.2 4.2 0 0 0 24.7 16.7 Z" fill="' + p.shade + '"/>' +
        '<path d="M20.2 18.2 A2.8 2.8 0 0 1 22.0 17.1" ' + dStroke(p.glint, '1.1') + '/>'
      : '<ellipse cx="21.1" cy="18.9" rx="1.65" ry="1.95" transform="rotate(-24 21.1 18.9)" fill="' + p.shade + '"/>' +
        '<path d="M19.8 21.0 A3.1 3.1 0 0 1 21.9 17.2" ' + dStroke(p.line, '1.0') + '/>';

    var detailLines = p.isWhite
      ? '<path d="M13.6 36.8 Q22.5 37.6 31.4 36.8" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M14.6 34.5 Q22.5 35.3 30.4 34.5" ' + dStroke(p.line, '1.15') + '/>'
      : '<path d="M17.8 24.9 Q22.5 25.8 27.2 24.9" ' + dStroke(p.line, '1.1') + '/>' +
        '<path d="M15.4 34.6 Q22.5 35.4 29.6 34.6" ' + dStroke(p.line, '1.05') + '/>' +
        '<path d="M14.0 37.0 Q22.5 37.8 31.0 37.0" ' + dStroke(p.lineSoft, '1.05') + '/>';

    return (
      '<path d="' + bodyPath + '" fill="' + p.fill + '"/>' +
      bodyShade +
      '<path d="' + bodyPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + basePath + '" fill="' + p.fill + '"/>' +
      baseShade +
      '<path d="' + basePath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + collarPath + '" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M24.2 24.3 L27.7 23.8 C29.0 24.1 29.0 25.5 27.5 26.0 Q25.8 26.3 24.0 26.4 Z" fill="' + p.shade + '"/>'
        : '<path d="M17.3 23.8 C16.0 24.1 16.0 25.5 17.5 26.0 L21.0 26.4 L21.0 24.3 Z" fill="' + p.shade + '"/>') +
      '<path d="' + collarPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<circle cx="22.5" cy="20.1" r="4.1" fill="' + p.fill + '"/>' +
      headDecor +
      '<circle cx="22.5" cy="20.1" r="4.1" fill="none" ' + pStroke(p) + '/>' +
      detailLines
    );
  }

  function buildRook(p) {
    var silhouette =
      'M12.9 12.2 L16.8 12.2 L16.8 15.6 L20.2 15.6 L20.2 12.2 L24.8 12.2 L24.8 15.6 ' +
      'L28.2 15.6 L28.2 12.2 L32.1 12.2 L32.1 19.2 L29.4 21.8 L30.6 32.8 L33.0 35.1 ' +
      'L33.0 36.8 L33.8 37.5 L33.8 39.5 L11.2 39.5 L11.2 37.5 L12.0 36.8 L12.0 35.1 ' +
      'L14.4 32.8 L15.6 21.8 L12.9 19.2 Z';

    var shading = p.isWhite
      ? '<path d="M24.8 12.2 L24.8 15.6 L28.2 15.6 L28.2 12.2 L32.1 12.2 L32.1 19.2 L29.4 21.8 L30.6 32.8 L33.0 35.1 L33.0 36.8 L33.8 37.5 L33.8 39.5 L26.6 39.5 L26.4 37.2 L25.6 35.0 L24.9 32.8 L24.8 21.8 L25.8 19.2 Z" fill="' + p.shade + '"/>' +
        '<path d="M15.6 21.8 L29.4 21.8 L29.6 23.4 L15.4 23.4 Z" fill="' + p.shadeDeep + '"/>' +
        '<path d="M12.9 19.2 L32.1 19.2 L29.4 21.8 L15.6 21.8 Z" fill="' + p.shade + '"/>' +
        '<path d="M14.3 13.4 L14.3 17.8" ' + dStroke(p.glint, '1.15') + '/>'
      : '<path d="M12.9 12.2 L16.8 12.2 L16.8 15.6 L19.4 15.6 L19.6 32.8 L18.2 35.1 L17.4 37.3 L17.0 39.5 L11.2 39.5 L11.2 37.5 L12.0 36.8 L12.0 35.1 L14.4 32.8 L15.6 21.8 L12.9 19.2 Z" fill="' + p.shade + '"/>' +
        '<path d="M28.2 12.2 L32.1 12.2 L32.1 19.2 L29.4 21.8 L30.6 32.8 L33.0 35.1 L33.0 36.8 L33.8 37.5 L33.8 39.5 L28.4 39.5 L28.2 37.0 L26.9 32.8 L26.4 21.8 L28.2 19.2 Z" fill="' + p.shadeDeep + '"/>';

    var detailLines = p.isWhite
      ? '<path d="M12.9 19.2 L32.1 19.2" ' + dStroke(p.line, '1.3') + '/>' +
        '<path d="M15.6 21.8 L29.4 21.8" ' + dStroke(p.line, '1.25') + '/>' +
        '<path d="M14.4 32.8 L30.6 32.8" ' + dStroke(p.line, '1.25') + '/>' +
        '<path d="M12.0 35.1 L33.0 35.1" ' + dStroke(p.line, '1.2') + '/>' +
        '<path d="M11.6 37.3 L33.4 37.3" ' + dStroke(p.line, '1.15') + '/>'
      : '<path d="M14.2 19.1 L30.8 19.1" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M14.3 13.7 L14.3 17.4" ' + dStroke(p.lineSoft, '0.9') + ' opacity="0.45"/>' +
        '<path d="M16.2 21.8 L28.8 21.8" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M15.1 32.7 L29.9 32.7" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M12.9 35.1 L32.1 35.1" ' + dStroke(p.lineSoft, '1.05') + '/>' +
        '<path d="M12.5 37.3 L32.5 37.3" ' + dStroke(p.lineSoft, '1.05') + '/>';

    return (
      '<path d="' + silhouette + '" fill="' + p.fill + '"/>' +
      shading +
      detailLines +
      '<path d="' + silhouette + '" fill="none" ' + pStroke(p) + '/>'
    );
  }

  function buildKnight(p) {
    var farEar =
      'M22.8 12.1 C23.2 10.6 23.8 9.8 24.4 9.7 C24.8 10.6 24.9 11.6 24.7 12.4 Z';
    var headPath =
      'M14.6 34.6 ' +
      'C14.8 31.0 17.6 26.8 21.6 23.0 ' +
      'C19.8 24.4 17.8 25.2 15.8 25.4 ' +
      'C14.0 25.6 13.0 26.6 11.4 26.2 ' +
      'C10.0 25.8 9.6 24.4 10.6 23.0 ' +
      'C12.4 20.6 14.8 17.2 17.2 14.8 ' +
      'C18.1 13.9 19.0 13.2 20.0 12.6 ' +
      'C20.4 11.2 21.1 9.8 22.0 9.4 ' +
      'C22.5 10.2 22.6 11.2 22.5 12.2 ' +
      'C23.8 11.8 25.4 12.0 26.8 12.8 ' +
      'C31.6 15.6 34.2 21.2 34.2 28.0 ' +
      'C34.2 30.6 33.2 32.8 31.6 34.6 Z';
    var maneBand =
      'M23.5 12.0 C24.8 11.9 25.8 12.2 26.8 12.8 C31.6 15.6 34.2 21.2 34.2 28.0 ' +
      'C34.2 30.6 33.2 32.8 31.6 34.6 L28.0 34.6 ' +
      'C29.4 31.8 30.1 28.2 29.7 24.0 C29.3 19.4 27.1 15.2 23.5 12.0 Z';
    var basePath =
      'M13.6 34.6 C12.2 34.9 11.9 35.9 12.5 36.8 L11.7 38.0 C11.4 38.8 11.9 39.5 12.9 39.5 ' +
      'L32.1 39.5 C33.1 39.5 33.6 38.8 33.3 38.0 L32.5 36.8 C33.1 35.9 32.8 34.9 31.4 34.6 Z';

    var neckShade = p.isWhite
      ? '<path d="' + maneBand + '" fill="' + p.shade + '"/>' +
        '<path d="M27.8 13.5 C31.8 16.5 34.0 21.6 34.0 28.0 C34.0 30.6 33.0 32.8 31.6 34.6 L29.8 34.6 C31.3 31.6 31.9 27.6 31.3 23.2 C30.8 19.2 29.5 16.0 27.8 13.5 Z" fill="' + p.shadeDeep + '"/>' +
        '<path d="M21.6 23.0 C22.4 24.2 21.6 26.6 19.4 29.4 C17.9 31.3 17.0 32.9 16.6 34.6 L14.6 34.6 C14.8 31.0 17.6 26.8 21.6 23.0 Z" fill="' + p.shadeDeep + '" opacity="0.28"/>' +
        '<path d="M17.2 16.0 C15.2 18.0 13.4 20.6 12.0 22.6" ' + dStroke(p.glint, '1.0') + '/>'
      : '<path d="' + maneBand + '" fill="' + p.shade + '"/>' +
        '<path d="M21.6 23.0 C22.5 24.4 21.6 27.0 19.2 30.0 C17.7 31.9 16.9 33.3 16.5 34.6 L14.6 34.6 C14.8 31.0 17.6 26.8 21.6 23.0 Z" fill="' + p.shade + '" opacity="0.32"/>' +
        '<path d="M28.6 14.2 C32.0 17.2 34.0 22.2 34.0 28.0 C34.0 30.6 33.0 32.8 31.6 34.6 L30.2 34.6 C31.6 31.6 32.2 27.4 31.5 22.8 C31.0 19.2 29.8 16.4 28.6 14.2 Z" fill="' + p.shadeDeep + '"/>' +
        '<path d="M18.6 14.9 C16.0 17.2 13.6 20.3 11.9 22.8" ' + dStroke(p.lineSoft, '0.9') + ' opacity="0.65"/>';

    var baseShade = p.isWhite
      ? '<path d="M25.6 34.8 L31.4 34.6 C32.8 34.9 33.1 35.9 32.5 36.8 L33.3 38.0 C33.6 38.8 33.1 39.5 32.1 39.5 L26.2 39.5 C27.2 38.2 27.0 36.1 25.6 34.8 Z" fill="' + p.shade + '"/>'
      : '<path d="M13.6 34.6 C12.2 34.9 11.9 35.9 12.5 36.8 L11.7 38.0 C11.4 38.8 11.9 39.5 12.9 39.5 L19.2 39.5 C18.2 38.2 18.4 36.1 19.8 34.8 Z" fill="' + p.shade + '"/>';

    var features =
      '<path d="M23.5 12.4 C27.2 15.6 29.4 19.6 29.7 24.0 C30.1 28.0 29.5 31.5 28.2 34.2" ' + dStroke(p.isWhite ? p.line : p.lineSoft, '1.1') + '/>' +
      '<path d="M26.8 16.4 C28.8 17.5 30.6 19.0 31.9 20.6" ' + dStroke(p.line, '1.0') + '/>' +
      '<path d="M28.8 20.9 C30.7 22.0 32.2 23.6 33.1 25.3" ' + dStroke(p.line, '1.0') + '/>' +
      '<path d="M29.6 25.8 C31.4 27.0 32.5 28.5 33.1 30.1" ' + dStroke(p.line, '1.0') + '/>' +
      '<path d="M29.2 30.6 C30.6 31.5 31.5 32.5 32.0 33.5" ' + dStroke(p.isWhite ? p.line : p.lineSoft, '0.95') + '/>' +
      '<path d="M21.6 10.6 L21.7 12.8" ' + dStroke(p.line, '1.0') + '/>' +
      '<path d="M21.6 23.0 C22.5 21.8 22.4 20.0 21.2 18.9" ' + dStroke(p.isWhite ? p.line : p.lineSoft, '1.05') + '/>' +
      '<path d="M10.5 24.7 Q12.1 24.9 13.6 24.1" ' + dStroke(p.line, '1.05') + '/>' +
      '<ellipse cx="12.2" cy="23.0" rx="0.95" ry="0.55" transform="rotate(-32 12.2 23.0)" fill="' + p.eyeFill + '"/>' +
      '<ellipse cx="17.5" cy="17.2" rx="1.25" ry="0.72" transform="rotate(-24 17.5 17.2)" fill="' + p.eyeFill + '"/>' +
      '<circle cx="17.1" cy="17.0" r="0.32" fill="' + p.eyeGlint + '"/>';

    var baseLines = p.isWhite
      ? '<path d="M13.6 34.6 Q22.5 35.4 31.4 34.6" ' + dStroke(p.line, '1.2') + '/>' +
        '<path d="M12.5 36.8 Q22.5 37.6 32.5 36.8" ' + dStroke(p.line, '1.2') + '/>'
      : '<path d="M14.4 34.6 Q22.5 35.4 30.6 34.6" ' + dStroke(p.line, '1.1') + '/>' +
        '<path d="M13.1 37.0 Q22.5 37.8 31.9 37.0" ' + dStroke(p.lineSoft, '1.05') + '/>';

    return (
      '<path d="' + farEar + '" fill="' + (p.isWhite ? p.shade : p.shadeDeep) + '" ' + pStroke(p, '1.4') + '/>' +
      '<path d="' + headPath + '" fill="' + p.fill + '"/>' +
      neckShade +
      features +
      '<path d="' + headPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + basePath + '" fill="' + p.fill + '"/>' +
      baseShade +
      '<path d="' + basePath + '" fill="none" ' + pStroke(p) + '/>' +
      baseLines
    );
  }

  function buildBishop(p) {
    var basePath =
      'M13.8 35.0 C12.4 35.3 12.0 36.2 12.6 37.0 L11.7 38.0 C11.4 38.8 11.9 39.5 12.9 39.5 ' +
      'L32.1 39.5 C33.1 39.5 33.6 38.8 33.3 38.0 L32.4 37.0 C33.0 36.2 32.6 35.3 31.2 35.0 Z';
    var stemPath =
      'M18.6 29.4 C18.4 31.6 16.4 33.6 13.8 35.0 L31.2 35.0 C28.6 33.6 26.6 31.6 26.4 29.4 Z';
    var collarPath =
      'M17.2 27.1 C15.8 27.5 15.8 28.9 17.4 29.5 Q22.5 30.5 27.6 29.5 ' +
      'C29.2 28.9 29.2 27.5 27.8 27.1 Q22.5 28.0 17.2 27.1 Z';
    var miterPath =
      'M22.5 12.9 C23.9 13.6 25.2 14.5 26.2 15.5 ' +
      'L23.2 19.1 Q22.8 19.7 23.3 20.2 Q23.8 20.5 24.4 20.2 ' +
      'L29.1 18.5 C29.9 20.3 30.1 22.4 29.5 24.1 C28.9 25.7 27.9 26.7 26.8 27.3 ' +
      'Q22.5 28.1 18.2 27.3 C17.1 26.7 16.1 25.7 15.5 24.1 ' +
      'C14.7 21.8 15.2 19.1 16.8 16.9 C18.3 14.8 20.4 13.7 22.5 12.9 Z';

    var miterShade = p.isWhite
      ? '<path d="M26.2 19.5 L29.1 18.5 C29.9 20.3 30.1 22.4 29.5 24.1 C28.9 25.7 27.9 26.7 26.8 27.3 Q25.4 27.6 24.0 27.7 C25.8 26.1 26.8 22.8 26.2 19.5 Z" fill="' + p.shade + '"/>' +
        '<path d="M22.5 12.9 C23.9 13.6 25.2 14.5 26.2 15.5 L24.2 17.9 C24.1 15.9 23.4 14.2 22.5 12.9 Z" fill="' + p.shade + '"/>' +
        '<path d="M19.8 15.4 C17.6 17.5 16.4 20.4 16.7 23.2" ' + dStroke(p.glint, '1.1') + '/>'
      : '<path d="M22.5 12.9 C20.4 13.7 18.3 14.8 16.8 16.9 C15.2 19.1 14.7 21.8 15.5 24.1 C16.1 25.7 17.1 26.7 18.2 27.3 L20.6 27.6 C18.8 25.5 18.4 21.4 20.1 17.4 C20.8 15.6 21.6 14.1 22.5 12.9 Z" fill="' + p.shade + '"/>' +
        '<path d="M29.1 18.5 C29.9 20.3 30.1 22.4 29.5 24.1 C28.9 25.7 27.9 26.7 26.8 27.3 L25.0 27.5 C26.6 25.6 27.3 22.4 26.8 19.3 Z" fill="' + p.shadeDeep + '"/>' +
        '<path d="M19.6 16.2 C17.7 18.0 16.7 20.5 16.8 22.9" ' + dStroke(p.lineSoft, '0.9') + ' opacity="0.65"/>';

    var stemShade = p.isWhite
      ? '<path d="M23.8 29.6 C24.2 31.8 25.8 33.8 27.6 35.0 L31.2 35.0 C28.6 33.6 26.6 31.6 26.4 29.4 Z" fill="' + p.shade + '"/>' +
        '<path d="M18.6 29.4 Q22.5 30.8 26.4 29.4 L26.5 30.8 Q22.5 32.0 18.5 30.8 Z" fill="' + p.shadeDeep + '"/>'
      : '<path d="M18.6 29.4 C18.4 31.6 16.4 33.6 13.8 35.0 L17.6 35.0 C19.5 33.6 20.8 31.6 21.0 29.6 Z" fill="' + p.shade + '"/>';

    var baseShade = p.isWhite
      ? '<path d="M25.4 35.1 L31.2 35.0 C32.6 35.3 33.0 36.2 32.4 37.0 L33.3 38.0 C33.6 38.8 33.1 39.5 32.1 39.5 L26.2 39.5 C27.2 38.3 27.0 36.4 25.4 35.1 Z" fill="' + p.shade + '"/>'
      : '<path d="M13.8 35.0 C12.4 35.3 12.0 36.2 12.6 37.0 L11.7 38.0 C11.4 38.8 11.9 39.5 12.9 39.5 L19.2 39.5 C18.2 38.3 18.4 36.4 19.6 35.1 Z" fill="' + p.shade + '"/>';

    var crossAndLines =
      '<path d="M22.5 22.0 L22.5 25.6 M20.7 23.8 L24.3 23.8" ' + dStroke(p.line, '1.25') + '/>' +
      (p.isWhite
        ? '<path d="M17.4 28.4 Q22.5 29.3 27.6 28.4" ' + dStroke(p.lineSoft, '0.9') + ' opacity="0.5"/>' +
          '<path d="M13.8 35.0 Q22.5 35.8 31.2 35.0" ' + dStroke(p.line, '1.15') + '/>' +
          '<path d="M12.6 37.0 Q22.5 37.8 32.4 37.0" ' + dStroke(p.line, '1.15') + '/>'
        : '<path d="M17.6 28.4 Q22.5 29.3 27.4 28.4" ' + dStroke(p.line, '1.1') + '/>' +
          '<path d="M14.8 35.1 Q22.5 35.9 30.2 35.1" ' + dStroke(p.line, '1.05') + '/>' +
          '<path d="M13.2 37.1 Q22.5 37.9 31.8 37.1" ' + dStroke(p.lineSoft, '1.05') + '/>');

    return (
      '<path d="' + stemPath + '" fill="' + p.fill + '"/>' +
      stemShade +
      '<path d="' + stemPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + basePath + '" fill="' + p.fill + '"/>' +
      baseShade +
      '<path d="' + basePath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + miterPath + '" fill="' + p.fill + '"/>' +
      miterShade +
      '<path d="' + miterPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<circle cx="22.5" cy="10.9" r="2.1" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M23.5 9.1 A2.1 2.1 0 0 1 21.0 12.4 A2.2 2.2 0 0 0 23.5 9.1 Z" fill="' + p.shade + '"/>'
        : '<circle cx="21.8" cy="10.3" r="0.85" fill="' + p.shade + '"/>' +
          '<circle cx="21.75" cy="10.15" r="0.38" fill="' + p.line + '" opacity="0.85"/>') +
      '<circle cx="22.5" cy="10.9" r="2.1" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + collarPath + '" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M24.2 27.6 L27.8 27.1 C29.2 27.5 29.2 28.9 27.6 29.5 Q25.8 29.9 24.0 30.0 Z" fill="' + p.shade + '"/>'
        : '<path d="M17.2 27.1 C15.8 27.5 15.8 28.9 17.4 29.5 L21.0 30.0 L21.0 27.6 Z" fill="' + p.shade + '"/>') +
      '<path d="' + collarPath + '" fill="none" ' + pStroke(p) + '/>' +
      crossAndLines
    );
  }

  function buildQueen(p) {
    var coronetPath =
      'M13.8 27.0 L9.9 15.2 Q12.1 18.8 14.0 21.4 L15.6 12.0 ' +
      'Q17.7 16.6 19.3 20.2 L22.5 10.4 L25.7 20.2 ' +
      'Q27.3 16.6 29.4 12.0 L31.0 21.4 Q32.9 18.8 35.1 15.2 ' +
      'L31.2 27.0 Q22.5 29.0 13.8 27.0 Z';
    var bandPath =
      'M13.4 26.8 Q22.5 28.9 31.6 26.8 L30.8 29.6 Q22.5 31.7 14.2 29.6 Z';
    var stemPath =
      'M14.4 29.6 C14.6 31.8 14.0 33.4 13.2 34.8 L31.8 34.8 C31.0 33.4 30.4 31.8 30.6 29.6 Z';
    var basePath =
      'M13.2 34.8 C11.7 35.1 11.3 36.1 11.9 37.0 L10.9 38.0 C10.6 38.8 11.1 39.5 12.1 39.5 ' +
      'L32.9 39.5 C33.9 39.5 34.4 38.8 34.1 38.0 L33.1 37.0 C33.7 36.1 33.3 35.1 31.8 34.8 Z';

    var pearls = [
      { cx: 9.8, cy: 13.8, r: 1.9 },
      { cx: 15.6, cy: 10.4, r: 1.9 },
      { cx: 22.5, cy: 8.8, r: 2.0 },
      { cx: 29.4, cy: 10.4, r: 1.9 },
      { cx: 35.2, cy: 13.8, r: 1.9 }
    ];

    var pearlMarkup = '';
    for (var i = 0; i < pearls.length; i++) {
      var b = pearls[i];
      pearlMarkup +=
        '<circle cx="' + b.cx + '" cy="' + b.cy + '" r="' + b.r + '" fill="' + p.fill + '"/>' +
        (p.isWhite
          ? '<circle cx="' + (b.cx + 0.5) + '" cy="' + (b.cy + 0.5) + '" r="' + (b.r * 0.52).toFixed(2) + '" fill="' + p.shade + '"/>'
          : '<circle cx="' + (b.cx - 0.55) + '" cy="' + (b.cy - 0.55) + '" r="' + (b.r * 0.48).toFixed(2) + '" fill="' + p.shade + '"/>' +
            '<circle cx="' + (b.cx - 0.62) + '" cy="' + (b.cy - 0.62) + '" r="0.36" fill="' + p.line + '" opacity="0.8"/>') +
        '<circle cx="' + b.cx + '" cy="' + b.cy + '" r="' + b.r + '" fill="none" ' + pStroke(p, '1.45') + '/>';
    }

    var coronetShade = p.isWhite
      ? '<path d="M22.5 10.4 L25.7 20.2 Q27.3 16.6 29.4 12.0 L31.0 21.4 Q32.9 18.8 35.1 15.2 L31.2 27.0 Q27.0 27.9 22.5 28.0 Z" fill="' + p.shade + '"/>' +
        '<path d="M25.7 20.2 L29.4 12.0 L28.2 27.3 L24.6 27.8 Z" fill="' + p.shadeDeep + '" opacity="0.55"/>'
      : '<path d="M13.8 27.0 L9.9 15.2 Q12.1 18.8 14.0 21.4 L15.6 12.0 Q17.7 16.6 19.3 20.2 L22.5 10.4 L21.0 28.0 Q17.2 27.8 13.8 27.0 Z" fill="' + p.shade + '"/>' +
        '<path d="M29.4 12.0 L31.0 21.4 L35.1 15.2 L31.2 27.0 L27.6 27.5 Z" fill="' + p.shadeDeep + '"/>';

    var stemShade = p.isWhite
      ? '<path d="M24.2 30.2 L30.6 29.6 C30.4 31.8 31.0 33.4 31.8 34.8 L26.2 34.8 C25.6 33.4 25.0 31.8 24.2 30.2 Z" fill="' + p.shade + '"/>' +
        '<path d="M14.4 29.6 Q22.5 31.7 30.6 29.6 L30.6 31.1 Q22.5 33.1 14.4 31.1 Z" fill="' + p.shadeDeep + '"/>'
      : '<path d="M14.4 29.6 L20.4 30.2 C19.8 31.8 19.4 33.4 18.8 34.8 L13.2 34.8 C14.0 33.4 14.6 31.8 14.4 29.6 Z" fill="' + p.shade + '"/>';

    var baseShade = p.isWhite
      ? '<path d="M25.8 34.9 L31.8 34.8 C33.3 35.1 33.7 36.1 33.1 37.0 L34.1 38.0 C34.4 38.8 33.9 39.5 32.9 39.5 L26.8 39.5 C27.8 38.2 27.4 36.2 25.8 34.9 Z" fill="' + p.shade + '"/>'
      : '<path d="M13.2 34.8 C11.7 35.1 11.3 36.1 11.9 37.0 L10.9 38.0 C10.6 38.8 11.1 39.5 12.1 39.5 L18.4 39.5 C17.4 38.2 17.6 36.2 19.2 34.9 Z" fill="' + p.shade + '"/>';

    var crownRibs = p.isWhite
      ? '<path d="M14.0 21.4 L15.4 27.0" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.65"/>' +
        '<path d="M19.3 20.2 L19.8 27.7" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.65"/>' +
        '<path d="M25.7 20.2 L25.2 27.7" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.65"/>' +
        '<path d="M31.0 21.4 L29.6 27.0" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.65"/>'
      : '<path d="M14.0 21.4 L15.4 27.0" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.82"/>' +
        '<path d="M19.3 20.2 L19.8 27.7" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.82"/>' +
        '<path d="M25.7 20.2 L25.2 27.7" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.82"/>' +
        '<path d="M31.0 21.4 L29.6 27.0" ' + dStroke(p.lineSoft, '0.95') + ' opacity="0.82"/>';

    var bandAndBaseLines = p.isWhite
      ? '<path d="M14.0 28.2 Q22.5 30.3 31.0 28.2" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M13.2 34.8 Q22.5 35.7 31.8 34.8" ' + dStroke(p.line, '1.2') + '/>' +
        '<path d="M11.9 37.0 Q22.5 37.9 33.1 37.0" ' + dStroke(p.line, '1.2') + '/>' +
        '<circle cx="22.5" cy="29.3" r="0.95" fill="' + p.line + '"/>'
      : '<path d="M14.5 28.2 Q22.5 30.2 30.5 28.2" ' + dStroke(p.line, '1.1') + '/>' +
        '<path d="M14.2 34.9 Q22.5 35.7 30.8 34.9" ' + dStroke(p.line, '1.1') + '/>' +
        '<path d="M12.6 37.1 Q22.5 38.0 32.4 37.1" ' + dStroke(p.lineSoft, '1.05') + '/>' +
        '<circle cx="22.5" cy="29.3" r="1.0" fill="' + p.line + '"/>';

    return (
      '<path d="' + stemPath + '" fill="' + p.fill + '"/>' +
      stemShade +
      '<path d="' + stemPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + basePath + '" fill="' + p.fill + '"/>' +
      baseShade +
      '<path d="' + basePath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + coronetPath + '" fill="' + p.fill + '"/>' +
      coronetShade +
      crownRibs +
      '<path d="' + coronetPath + '" fill="none" ' + pStroke(p) + '/>' +
      pearlMarkup +
      '<path d="' + bandPath + '" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M24.8 27.6 L31.6 26.8 L30.8 29.6 Q27.6 30.4 24.4 30.6 Z" fill="' + p.shade + '"/>'
        : '<path d="M13.4 26.8 L20.0 27.6 L20.2 30.6 Q17.0 30.4 14.2 29.6 Z" fill="' + p.shade + '"/>') +
      '<path d="' + bandPath + '" fill="none" ' + pStroke(p) + '/>' +
      bandAndBaseLines
    );
  }

  function buildKing(p) {
    var crossPath =
      'M21.0 4.6 L24.0 4.6 L24.0 7.2 L27.0 7.2 L27.0 10.0 L24.0 10.0 ' +
      'L24.0 12.6 L21.0 12.6 L21.0 10.0 L18.0 10.0 L18.0 7.2 L21.0 7.2 Z';
    var domePath =
      'M17.4 20.6 C17.2 14.6 19.6 11.8 22.5 11.8 C25.4 11.8 27.8 14.6 27.6 20.6 Z';
    var crownPath =
      'M13.8 26.4 ' +
      'C9.8 23.0 8.8 17.8 11.4 15.0 ' +
      'C13.6 12.7 17.8 13.4 20.8 16.6 ' +
      'C21.6 17.4 22.1 18.2 22.5 19.0 ' +
      'C22.9 18.2 23.4 17.4 24.2 16.6 ' +
      'C27.2 13.4 31.4 12.7 33.6 15.0 ' +
      'C36.2 17.8 35.2 23.0 31.2 26.4 ' +
      'Q22.5 28.6 13.8 26.4 Z';
    var collarPath =
      'M13.5 26.2 Q22.5 28.4 31.5 26.2 L30.8 29.2 Q22.5 31.4 14.2 29.2 Z';
    var stemPath =
      'M14.2 29.2 C14.6 31.5 13.8 33.3 12.8 34.6 L32.2 34.6 C31.2 33.3 30.4 31.5 30.8 29.2 Z';
    var basePath =
      'M12.8 34.6 C11.2 34.9 10.8 36.0 11.4 36.9 L10.3 38.0 C10.0 38.8 10.5 39.5 11.6 39.5 ' +
      'L33.4 39.5 C34.5 39.5 35.0 38.8 34.7 38.0 L33.6 36.9 C34.2 36.0 33.8 34.9 32.2 34.6 Z';

    var domeShade = p.isWhite
      ? '<path d="M22.5 11.8 C25.4 11.8 27.8 14.6 27.6 20.6 L22.5 20.6 Z" fill="' + p.shade + '"/>'
      : '<path d="M22.5 11.8 C19.6 11.8 17.2 14.6 17.4 20.6 L22.5 20.6 Z" fill="' + p.shade + '"/>' +
        '<path d="M19.3 15.6 C19.6 14.0 20.6 13.0 21.8 12.9" ' + dStroke(p.lineSoft, '0.9') + ' opacity="0.7"/>';

    var crownShade = p.isWhite
      ? '<path d="M22.5 19.0 C22.9 18.2 23.4 17.4 24.2 16.6 C27.2 13.4 31.4 12.7 33.6 15.0 C36.2 17.8 35.2 23.0 31.2 26.4 Q26.8 27.5 22.5 27.5 Z" fill="' + p.shade + '"/>' +
        '<path d="M30.8 13.8 C34.4 15.8 35.4 21.8 31.2 26.4 L28.2 26.8 C32.0 22.4 32.6 16.8 30.8 13.8 Z" fill="' + p.shadeDeep + '"/>' +
        '<path d="M12.6 16.8 C11.4 19.0 12.0 22.2 14.2 24.2" ' + dStroke(p.glint, '1.1') + '/>'
      : '<path d="M13.8 26.4 C9.8 23.0 8.8 17.8 11.4 15.0 C13.6 12.7 17.8 13.4 20.8 16.6 C21.6 17.4 22.1 18.2 22.5 19.0 L22.5 27.5 Q18.2 27.5 13.8 26.4 Z" fill="' + p.shade + '"/>' +
        '<path d="M31.6 14.2 C35.0 16.4 35.6 22.2 31.2 26.4 L28.2 26.9 C31.8 22.6 32.8 17.4 31.6 14.2 Z" fill="' + p.shadeDeep + '"/>';

    var stemShade = p.isWhite
      ? '<path d="M24.2 29.8 L30.8 29.2 C30.4 31.5 31.2 33.3 32.2 34.6 L26.4 34.6 C25.6 33.2 25.0 31.5 24.2 29.8 Z" fill="' + p.shade + '"/>' +
        '<path d="M14.2 29.2 Q22.5 31.4 30.8 29.2 L30.8 30.8 Q22.5 32.8 14.2 30.8 Z" fill="' + p.shadeDeep + '"/>'
      : '<path d="M14.2 29.2 L20.4 29.8 C19.8 31.5 19.2 33.2 18.4 34.6 L12.8 34.6 C13.8 33.3 14.6 31.5 14.2 29.2 Z" fill="' + p.shade + '"/>';

    var baseShade = p.isWhite
      ? '<path d="M26.2 34.8 L32.2 34.6 C33.8 34.9 34.2 36.0 33.6 36.9 L34.7 38.0 C35.0 38.8 34.5 39.5 33.4 39.5 L27.2 39.5 C28.2 38.2 27.8 36.2 26.2 34.8 Z" fill="' + p.shade + '"/>'
      : '<path d="M12.8 34.6 C11.2 34.9 10.8 36.0 11.4 36.9 L10.3 38.0 C10.0 38.8 10.5 39.5 11.6 39.5 L18.0 39.5 C17.0 38.2 17.2 36.2 18.8 34.8 Z" fill="' + p.shade + '"/>';

    var crownDetails =
      '<path d="M22.5 19.0 L22.5 27.3" ' + dStroke(p.line, '1.25') + '/>' +
      '<path d="M15.8 25.4 C12.4 22.6 11.8 18.4 13.7 16.4 C15.2 14.9 18.4 15.8 20.8 19.4" ' + dStroke(p.isWhite ? p.line : p.lineSoft, '1.05') + '/>' +
      '<path d="M29.2 25.4 C32.6 22.6 33.2 18.4 31.3 16.4 C29.8 14.9 26.6 15.8 24.2 19.4" ' + dStroke(p.isWhite ? p.line : p.lineSoft, '1.05') + '/>';

    var collarAndBaseLines = p.isWhite
      ? '<path d="M13.9 27.7 Q22.5 29.8 31.1 27.7" ' + dStroke(p.line, '1.2') + '/>' +
        '<path d="M12.8 34.6 Q22.5 35.6 32.2 34.6" ' + dStroke(p.line, '1.2') + '/>' +
        '<path d="M11.4 36.9 Q22.5 37.9 33.6 36.9" ' + dStroke(p.line, '1.2') + '/>'
      : '<path d="M14.4 27.7 Q22.5 29.8 30.6 27.7" ' + dStroke(p.line, '1.15') + '/>' +
        '<path d="M13.8 34.7 Q22.5 35.6 31.2 34.7" ' + dStroke(p.line, '1.1') + '/>' +
        '<path d="M12.1 37.0 Q22.5 38.0 32.9 37.0" ' + dStroke(p.lineSoft, '1.05') + '/>';

    return (
      '<path d="' + crossPath + '" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M22.5 4.6 L24.0 4.6 L24.0 7.2 L27.0 7.2 L27.0 10.0 L24.0 10.0 L24.0 12.6 L22.5 12.6 Z" fill="' + p.shade + '"/>'
        : '<path d="M21.0 4.6 L22.5 4.6 L22.5 12.6 L21.0 12.6 L21.0 10.0 L18.0 10.0 L18.0 7.2 L21.0 7.2 Z" fill="' + p.shade + '"/>') +
      '<path d="' + crossPath + '" fill="none" ' + pStroke(p, '1.45') + '/>' +
      '<path d="' + domePath + '" fill="' + p.fill + '"/>' +
      domeShade +
      '<path d="' + domePath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + stemPath + '" fill="' + p.fill + '"/>' +
      stemShade +
      '<path d="' + stemPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + basePath + '" fill="' + p.fill + '"/>' +
      baseShade +
      '<path d="' + basePath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + crownPath + '" fill="' + p.fill + '"/>' +
      crownShade +
      crownDetails +
      '<path d="' + crownPath + '" fill="none" ' + pStroke(p) + '/>' +
      '<path d="' + collarPath + '" fill="' + p.fill + '"/>' +
      (p.isWhite
        ? '<path d="M24.8 27.1 L31.5 26.2 L30.8 29.2 Q27.6 30.1 24.4 30.3 Z" fill="' + p.shade + '"/>'
        : '<path d="M13.5 26.2 L20.0 27.1 L20.2 30.3 Q17.0 30.1 14.2 29.2 Z" fill="' + p.shade + '"/>') +
      '<path d="' + collarPath + '" fill="none" ' + pStroke(p) + '/>' +
      collarAndBaseLines
    );
  }

  var BUILDERS = {
    p: buildPawn,
    r: buildRook,
    n: buildKnight,
    b: buildBishop,
    q: buildQueen,
    k: buildKing
  };

  function getSvg(pieceCode, options) {
    if (typeof pieceCode !== 'string' || !hasOwn(LABELS, pieceCode)) {
      return '';
    }

    var colorKey = pieceCode.charAt(0);
    var typeKey = pieceCode.charAt(1);
    var palette = PALETTES[colorKey];
    var builder = BUILDERS[typeKey];

    if (!palette || !builder) {
      return '';
    }

    var opts = options && typeof options === 'object' ? options : {};
    var size = normalizeSize(opts.size);
    var widthAttr = size ? escapeAttr(size) : '100%';
    var heightAttr = size ? escapeAttr(size) : '100%';
    var className = typeof opts.className === 'string' ? opts.className.trim() : '';
    var classAttr = className ? ' class="' + escapeAttr(className) + '"' : '';

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" ' +
      'width="' + widthAttr + '" height="' + heightAttr + '"' +
      classAttr + ' aria-hidden="true">' +
      builder(palette) +
      '</svg>'
    );
  }

  function getAllCodes() {
    return PIECE_CODES.slice();
  }

  function getLabel(pieceCode) {
    if (typeof pieceCode !== 'string' || !hasOwn(LABELS, pieceCode)) {
      return '';
    }
    return LABELS[pieceCode];
  }

  window.ChessApp.Pieces = {
    getSvg: getSvg,
    getAllCodes: getAllCodes,
    getLabel: getLabel
  };
})();
