import {
  el, setAttrs, FONT_SANS, FONT_SERIF, FONT_MONO,
  buildPostmark, buildOrigamiStar,
} from '../defs.js';
import { createStyledPelican } from '../pelicans.js';
import {
  clamp, lerp, easeOutCubic, easeInOutCubic,
  createRng,
} from '../../timeline.js';

/**
 * 4.13 水墨国风 (Chinese Ink Painting)
 * Vertical hanging Xuan-paper landscape scroll mounted on silk brocade!
 * Camera pans down from towering ink mountains -> bamboo & arched bridge -> pavilion scholar
 * whose own unfinished painting ALREADY shows the cycling pelican!
 */
export function createWorld13() {
  const root = el('g');

  // Museum/gallery wall + silk brocade mount flanking vertical hanging scroll
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#2B2621' }));
  root.appendChild(el('rect', { x: '420', y: '0', width: '1080', height: '1080', fill: '#C9B996' })); // silk mounting
  root.appendChild(el('rect', { x: '464', y: '0', width: '992', height: '1080', fill: '#EFE9D8', stroke: '#7D6A4E', 'stroke-width': '4' }));

  // Clip scroll viewport
  const scrollClip = el('clipPath', { id: 'w13-scroll-clip' }, [
    el('rect', { x: '466', y: '0', width: '988', height: '1080' }),
  ]);
  root.appendChild(scrollClip);

  // Tall 1900px vertical landscape world inside the hanging scroll that pans downward!
  const scrollWorld = el('g', { 'clip-path': 'url(#w13-scroll-clip)' });
  const landscape = el('g', { transform: 'translate(0, 0)' });

  // Distant misty mountains (top of scroll)
  landscape.appendChild(el('path', { d: 'M 466,520 Q 680,140 890,460 Q 1080,100 1320,440 L 1454,320 L 1454,700 L 466,700 Z', fill: '#9E9B92', opacity: '0.45' }));
  landscape.appendChild(el('path', { d: 'M 466,680 Q 740,360 1020,640 Q 1240,390 1454,600 L 1454,960 L 466,960 Z', fill: '#6D6960', opacity: '0.62' }));

  // Flowing mist clouds across mid-mountain
  const mist = el('g', { opacity: '0.75' }, [
    el('ellipse', { cx: '780', cy: '680', rx: '290', ry: '42', fill: '#F4EFE0' }),
    el('ellipse', { cx: '1180', cy: '740', rx: '240', ry: '36', fill: '#F4EFE0' }),
  ]);
  landscape.appendChild(mist);

  // Bamboo grove left + arched stone bridge over ink stream
  for (let i = 0; i < 4; i++) {
    const bx = 540 + i * 28;
    landscape.appendChild(el('path', { d: `M ${bx},1420 Q ${bx + 12},1200 ${bx - 8},960`, fill: 'none', stroke: '#2F2E2A', 'stroke-width': '5' }));
  }
  landscape.appendChild(el('path', { d: 'M 466,1180 Q 700,1150 860,1260 Q 1060,1360 1454,1320', fill: 'none', stroke: '#C8B99E', 'stroke-width': '48', 'stroke-linecap': 'round' }));
  landscape.appendChild(el('path', { d: 'M 680,1240 Q 780,1160 880,1240', fill: 'none', stroke: '#3A3834', 'stroke-width': '16' }));
  landscape.appendChild(el('path', { d: 'M 730,1240 Q 780,1450 860,1750', fill: 'none', stroke: '#7A8280', 'stroke-width': '46', opacity: '0.45' }));

  // Pavilion & Scholar painting on a low table (y = 1360)
  const pavilion = el('g', { transform: 'translate(1180, 1340)' }, [
    el('path', { d: 'M -135,-160 Q 0,-240 135,-160 L 105,-140 H -105 Z', fill: '#2B2926' }),
    el('line', { x1: '-85', y1: '-140', x2: '-85', y2: '10', stroke: '#3A3834', 'stroke-width': '8' }),
    el('line', { x1: '85', y1: '-140', x2: '85', y2: '10', stroke: '#3A3834', 'stroke-width': '8' }),
    el('path', { d: 'M -45,10 Q -25,-70 0,-75 Q 25,-70 40,10 Z', fill: '#4A4640' }),
    el('circle', { cx: '-4', cy: '-92', r: '18', fill: '#E8DFC8', stroke: '#2B2926', 'stroke-width': '3' }),
    el('rect', { x: '-72', y: '-18', width: '96', height: '14', fill: '#6E5A42' }),
    el('line', { x1: '-16', y1: '-48', x2: '-56', y2: '-26', stroke: '#1E1D1B', 'stroke-width': '4' }),
  ]);
  landscape.appendChild(pavilion);

  // Proactive Expansion #1: Hidden vermilion origami seal-star near mountaintop cloud
  const hiddenStar = buildOrigamiStar('#B93429', '#1E1D1B');
  setAttrs(hiddenStar, { transform: 'translate(1075, 290) scale(0.85)' });
  landscape.appendChild(hiddenStar);

  // Ink Wash Pelican riding along mountain path (small at first in vast landscape!)
  const pelican = createStyledPelican(12);
  const pelWrap = el('g', { transform: 'translate(540, 1180) scale(0.95)' }, [pelican.root]);
  landscape.appendChild(pelWrap);

  scrollWorld.appendChild(landscape);
  root.appendChild(scrollWorld);

  // Reveal of Scholar's Scroll Painting (already containing an ink pelican cycling!) + Vermilion Seal!
  const scrollReveal = el('g', { transform: 'translate(960, 520) scale(0)', opacity: '0' }, [
    el('rect', { x: '-270', y: '-165', width: '540', height: '330', rx: '4', fill: '#F7F1DF', stroke: '#5C4D3C', 'stroke-width': '6', filter: 'url(#f-soft-shadow)' }),
    el('path', { d: 'M -220,85 Q -120,25 0,75 T 210,55', fill: 'none', stroke: '#8C8476', 'stroke-width': '4' }),
    el('g', { transform: 'translate(0, 62) scale(0.75)' }, [
      el('circle', { cx: '-40', cy: '0', r: '22', fill: 'none', stroke: '#222', 'stroke-width': '3.5' }),
      el('circle', { cx: '40', cy: '0', r: '22', fill: 'none', stroke: '#222', 'stroke-width': '3.5' }),
      el('ellipse', { cx: '-10', cy: '-52', rx: '24', ry: '14', fill: '#4A4640' }),
      el('path', { d: 'M 8,-58 L 16,-92 L 54,-82 L 16,-74', fill: '#B93429', fillOpacity: '0.65', stroke: '#222', 'stroke-width': '2.5' }),
    ]),
    el('text', { x: '-220', y: '-105', fill: '#2B2926', 'font-family': FONT_SERIF, 'font-size': '26', 'font-weight': '700' }, ['画中有鸟，骑车送书']),
  ]);
  const vermilionSeal = el('g', { transform: 'translate(175, -75)', opacity: '0' }, [buildPostmark(12, 1.15)]);
  scrollReveal.appendChild(vermilionSeal);
  root.appendChild(scrollReveal);

  // Title Card: Vertical Traditional Calligraphic Title Slip (题签) on top-right scroll border
  root.appendChild(
    el('g', { transform: 'translate(1350, 56)' }, [
      el('rect', { x: '0', y: '0', width: '78', height: '360', fill: '#F7F1DF', stroke: '#7D6A4E', 'stroke-width': '3' }),
      el('text', { x: '39', y: '54', 'text-anchor': 'middle', fill: '#B93429', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '22' }, ['十三']),
      el('text', { x: '39', y: '108', 'text-anchor': 'middle', fill: '#1E1D1B', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '34' }, ['水']),
      el('text', { x: '39', y: '154', 'text-anchor': 'middle', fill: '#1E1D1B', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '34' }, ['墨']),
      el('text', { x: '39', y: '200', 'text-anchor': 'middle', fill: '#1E1D1B', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '34' }, ['国']),
      el('text', { x: '39', y: '246', 'text-anchor': 'middle', fill: '#1E1D1B', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '34' }, ['风']),
      el('text', { x: '39', y: '305', 'text-anchor': 'middle', fill: '#6E6455', 'font-family': FONT_MONO, 'font-size': '13', transform: 'rotate(90 39 305)' }, ['CHINESE INK']),
    ])
  );

  function update(localT) {
    const panP = easeInOutCubic(clamp(localT / 2.2, 0, 1));
    setAttrs(landscape, { transform: `translate(0, ${(-panP * 580).toFixed(1)})` });
    setAttrs(mist, { transform: `translate(${(Math.sin(localT * 0.9) * 35).toFixed(1)}, 0)` });

    let pFrac;
    if (localT < 2.2) {
      pFrac = (localT / 2.2) * 0.55;
    } else if (localT < 4.1) {
      pFrac = 0.55;
    } else {
      pFrac = 0.55 + ((localT - 4.1) / 1.9) * 0.45;
    }
    const px = lerp(520, 1410, pFrac);
    const py = 1230 + Math.sin(pFrac * Math.PI * 1.5) * 65;
    const sc = lerp(0.88, 1.18, pFrac);
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(${sc.toFixed(2)})` });
    pelican.update({ wheelAngle: (px - 520) / 36, pinwheelAngle: localT * 5 });

    if (localT >= 2.35 && localT < 4.65) {
      const sp = easeOutCubic(clamp((localT - 2.35) / 0.4, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.25) / 0.4, 0, 1)));
      setAttrs(scrollReveal, { opacity: sp.toFixed(2), transform: `translate(960, 295) scale(${Math.max(0.01, sp * 0.84).toFixed(2)})` });
      setAttrs(vermilionSeal, { opacity: localT >= 3.15 ? '1' : '0' });
    } else {
      setAttrs(scrollReveal, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.14 浮世绘 (Ukiyo-e)
 */
export function createWorld14() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#F2E5C7' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-woodgrain)' }));

  root.appendChild(el('polygon', { points: '960,540 1280,290 1600,540', fill: '#3A5E8C', stroke: '#1B2D48', 'stroke-width': '4' }));
  root.appendChild(el('polygon', { points: '1200,352 1280,290 1360,352 1325,365 1280,342 1235,365', fill: '#FFFDF7' }));
  root.appendChild(el('circle', { cx: '1640', cy: '230', r: '62', fill: '#FFB8C6', opacity: '0.75' }));
  root.appendChild(el('circle', { cx: '1720', cy: '280', r: '48', fill: '#FF9EB3', opacity: '0.75' }));

  root.appendChild(el('rect', { x: '0', y: '785', width: '1920', height: '295', fill: '#DFC79A', stroke: '#1B2D48', 'stroke-width': '4' }));
  root.appendChild(el('rect', { x: '0', y: '670', width: '1920', height: '120', fill: '#2B5B94', opacity: '0.28' }));

  const hiddenStar = buildOrigamiStar('#D14828', '#1B2D48');
  setAttrs(hiddenStar, { transform: 'translate(1685, 215) scale(0.8)' });
  root.appendChild(hiddenStar);

  const hikyaku = el('g', { transform: 'translate(1520, 785)' }, [
    el('path', { d: 'M -12,0 L -24,-55 L 18,-55 L 22,0', fill: '#1E4C8A', stroke: '#182436', 'stroke-width': '3' }),
    el('circle', { cx: '-4', cy: '-76', r: '18', fill: '#F0CFA0', stroke: '#182436', 'stroke-width': '3' }),
    el('path', { d: 'M -24,-84 H 18', stroke: '#FFFFFF', 'stroke-width': '6' }),
    el('line', { x1: '-45', y1: '-62', x2: '45', y2: '-68', stroke: '#8C5E2A', 'stroke-width': '6' }),
    el('rect', { x: '18', y: '-96', width: '38', height: '28', fill: '#C9893B', stroke: '#182436', 'stroke-width': '3' }),
  ]);
  root.appendChild(hikyaku);

  const pelican = createStyledPelican(13);
  const pelWrap = el('g', { transform: 'translate(1720, 745) scale(1.6)' }, [pelican.root]);
  root.appendChild(pelWrap);

  const greatWave = el('g', { transform: 'translate(220, 820)' }, [
    el('path', {
      d: 'M -220,40 C -80,-320 260,-480 680,-460 C 890,-450 990,-360 950,-280 C 860,-340 680,-350 560,-280 C 420,-200 440,-40 580,40 Z',
      fill: '#1E4C8A', stroke: '#14263D', 'stroke-width': '5',
    }),
    el('path', {
      d: 'M -120,40 C 10,-230 280,-360 620,-360 C 760,-360 850,-320 840,-270 C 710,-300 540,-280 430,-200 C 330,-120 350,0 440,40 Z',
      fill: '#4C84C0',
    }),
    el('path', {
      d: 'M 680,-460 L 760,-495 L 740,-440 L 820,-475 L 795,-420 L 875,-450 L 840,-395 L 920,-415 L 895,-355 L 965,-365 L 930,-305',
      fill: '#FFFDF7', stroke: '#14263D', 'stroke-width': '3.5', 'stroke-linejoin': 'round',
    }),
  ]);
  root.appendChild(greatWave);

  root.appendChild(el('rect', { x: '36', y: '36', width: '1848', height: '1008', fill: 'none', stroke: '#1B2D48', 'stroke-width': '8' }));
  root.appendChild(
    el('g', { transform: 'translate(1730, 74)' }, [
      el('rect', { x: '0', y: '0', width: '92', height: '305', fill: '#D14828', stroke: '#1B2D48', 'stroke-width': '4' }),
      el('rect', { x: '8', y: '8', width: '76', height: '289', fill: '#F5E4C2' }),
      el('text', { x: '46', y: '56', 'text-anchor': 'middle', fill: '#D14828', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '22' }, ['14']),
      el('text', { x: '46', y: '115', 'text-anchor': 'middle', fill: '#1B2D48', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '38' }, ['浮']),
      el('text', { x: '46', y: '165', 'text-anchor': 'middle', fill: '#1B2D48', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '38' }, ['世']),
      el('text', { x: '46', y: '215', 'text-anchor': 'middle', fill: '#1B2D48', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '38' }, ['绘']),
      el('text', { x: '46', y: '266', 'text-anchor': 'middle', fill: '#1E4C8A', 'font-family': FONT_MONO, 'font-size': '13', 'font-weight': '700' }, ['UKIYO-E']),
    ])
  );
  const stationMark = el('g', { transform: 'translate(130, 900)', opacity: '0' }, [buildPostmark(13, 1.3)]);
  root.appendChild(stationMark);

  function update(localT, beat) {
    const p = easeInOutCubic(localT / 6.0);
    const px = lerp(1760, 140, p);
    const hx = lerp(1640, 290, p) + Math.sin(localT * 6) * 28;
    const hBob = Math.abs(Math.sin(beat * Math.PI * 2)) * -12;

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, 744) scale(1.6)` });
    pelican.update({
      pedalAngle: localT * Math.PI * 2.4,
      wheelAngle: (1760 - px) / 40,
      pinwheelAngle: localT * 10,
    });
    setAttrs(hikyaku, { transform: `translate(${hx.toFixed(1)}, ${(785 + hBob).toFixed(1)})` });

    let waveScale = 1.0;
    if (localT < 2.0) {
      waveScale = lerp(0.65, 1.08, easeOutCubic(localT / 2.0));
    } else if (localT < 3.9) {
      waveScale = 1.08;
    } else {
      waveScale = lerp(1.08, 0.92, (localT - 3.9) / 2.1);
    }
    setAttrs(greatWave, { transform: `translate(220, 820) scale(${waveScale.toFixed(3)})` });
    setAttrs(stationMark, { opacity: localT >= 3.2 ? '1' : '0' });
  }

  return { root, update };
}

/**
 * 4.15 剪纸艺术 (Paper Cut)
 */
export function createWorld15() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#193047' }));
  root.appendChild(el('circle', { cx: '1448', cy: '240', r: '105', fill: '#0A1826', opacity: '0.45' }));
  root.appendChild(el('circle', { cx: '1440', cy: '230', r: '105', fill: '#FFF5D6' }));

  // Layer 1 with crisp offset paper shadow path
  const layerBack = el('g', {}, [
    el('path', { d: 'M -142,772 Q 388,492 968,692 T 2128,632 L 2128,1162 L -142,1162 Z', fill: '#09141F', opacity: '0.4' }),
    el('path', { d: 'M -150,760 Q 380,480 960,680 T 2120,620 L 2120,1150 L -150,1150 Z', fill: '#2B536E' }),
    el('rect', { x: '1328', y: '520', width: '200', height: '150', fill: '#09141F', opacity: '0.35' }),
    el('rect', { x: '1320', y: '510', width: '200', height: '150', fill: '#F7E7CE' }),
    el('polygon', { points: '1295,520 1420,400 1545,520', fill: '#E05A47' }),
    el('rect', { x: '1395', y: '575', width: '48', height: '85', rx: '24', fill: '#FFE270' }),
  ]);

  // Layer 2 with soft offset paper shadow
  const layerMid = el('g', {}, [
    el('path', { d: 'M -142,852 Q 488,752 1058,822 T 2128,772 L 2128,1162 L -142,1162 Z', fill: '#09141F', opacity: '0.42' }),
    el('path', { d: 'M -150,840 Q 480,740 1050,810 T 2120,760 L 2120,1150 L -150,1150 Z', fill: '#3E7A7D' }),
    el('polygon', { points: '348,800 428,450 508,800', fill: '#09141F', opacity: '0.32' }),
    el('polygon', { points: '340,790 420,440 500,790', fill: '#2B5A5E' }),
    el('polygon', { points: '768,820 843,500 918,820', fill: '#09141F', opacity: '0.32' }),
    el('polygon', { points: '760,810 835,490 910,810', fill: '#2B5A5E' }),
    el('rect', { x: '560', y: '720', width: '32', height: '90', fill: '#FFF7EB' }),
    el('path', { d: 'M 515,725 Q 576,650 637,725 Z', fill: '#E05A47' }),
    el('circle', { cx: '560', cy: '702', r: '9', fill: '#FFF7EB' }),
    el('circle', { cx: '598', cy: '708', r: '7', fill: '#FFF7EB' }),
  ]);

  const hiddenStar = buildOrigamiStar('#FFF5D6', '#193047');
  setAttrs(hiddenStar, { transform: 'translate(1420, 448) scale(0.8)' });
  layerBack.appendChild(hiddenStar);

  const paperFox = el('g', { transform: 'translate(920, 790)' }, [
    el('polygon', { points: '-35,0 -18,-55 28,-50 38,0', fill: '#E05A47' }),
    el('polygon', { points: '-35,-12 -74,-34 -54,-6', fill: '#FFF7EB' }),
    el('polygon', { points: '12,-50 48,-66 36,-32', fill: '#E05A47' }),
    el('polygon', { points: '16,-56 20,-78 28,-54', fill: '#E05A47' }),
    el('circle', { cx: '34', cy: '-52', r: '3', fill: '#193047' }),
  ]);
  const foxHeldMail = el('rect', { x: '42', y: '-54', width: '34', height: '22', fill: '#FFFDF8', stroke: '#193047', 'stroke-width': '2', opacity: '0' });
  paperFox.appendChild(foxHeldMail);

  const pelican = createStyledPelican(14);
  const pelWrap = el('g', { transform: 'translate(260, 795) scale(1.6)' }, [pelican.root]);

  const layerFront = el('g', {}, [
    el('path', { d: 'M -112,922 Q 528,872 1128,932 T 2068,897 L 2068,1162 L -112,1162 Z', fill: '#09141F', opacity: '0.42' }),
    el('path', { d: 'M -120,910 Q 520,860 1120,920 T 2060,885 L 2060,1150 L -120,1150 Z', fill: '#22474A' }),
    el('polygon', { points: '40,1080 120,420 200,1080', fill: '#1A363A' }),
    el('polygon', { points: '1740,1080 1830,440 1920,1080', fill: '#1A363A' }),
  ]);

  const returnedCard = el('g', { transform: 'translate(1320, 320) scale(0)', opacity: '0' }, [
    el('rect', { x: '-127', y: '-75', width: '270', height: '170', fill: '#09141F', opacity: '0.4' }),
    el('rect', { x: '-135', y: '-85', width: '270', height: '170', fill: '#FFFDF8', stroke: '#D2C8B8', 'stroke-width': '4' }),
    el('circle', { cx: '-60', cy: '14', r: '18', fill: '#193047' }),
    el('circle', { cx: '-76', cy: '-10', r: '7', fill: '#193047' }),
    el('circle', { cx: '-60', cy: '-16', r: '7', fill: '#193047' }),
    el('circle', { cx: '-44', cy: '-10', r: '7', fill: '#193047' }),
  ]);
  const windowFlowerSeal = el('g', { transform: 'translate(64, 18)', opacity: '0' }, [buildPostmark(14, 1.1)]);
  returnedCard.appendChild(windowFlowerSeal);

  const boxFrame = el('rect', { x: '22', y: '22', width: '1876', height: '1036', rx: '10', fill: 'none', stroke: '#C8A97E', 'stroke-width': '24' });

  const titleTag = el('g', { transform: 'translate(76, 52)' }, [
    el('rect', { x: '6', y: '8', width: '390', height: '82', rx: '6', fill: '#09141F', opacity: '0.4' }),
    el('rect', { x: '0', y: '0', width: '390', height: '82', rx: '6', fill: '#FFFDF8' }),
    el('circle', { cx: '26', cy: '41', r: '8', fill: '#193047' }),
    el('text', { x: '52', y: '51', fill: '#E05A47', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '25' }, ['15']),
    el('text', { x: '96', y: '41', fill: '#193047', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '30' }, ['剪纸艺术']),
    el('text', { x: '96', y: '67', fill: '#3E7A7D', 'font-family': FONT_MONO, 'font-size': '15', 'font-weight': '700' }, ['PAPER CUT']),
  ]);

  root.append(layerBack, layerMid, paperFox, pelWrap, layerFront, returnedCard, boxFrame, titleTag);

  function update(localT) {
    const pan = (localT / 6.0) * 90;
    setAttrs(layerBack, { transform: `translate(${(-pan * 0.35).toFixed(1)}, 0)` });
    setAttrs(layerMid, { transform: `translate(${(-pan * 0.75).toFixed(1)}, 0)` });
    setAttrs(layerFront, { transform: `translate(${(-pan * 1.25).toFixed(1)}, 0)` });

    const px = lerp(240, 1660, easeInOutCubic(localT / 6.0));
    const py = 805 - Math.sin((localT / 6.0) * Math.PI) * 35;
    let flipAngle = 0;
    if (localT >= 2.55 && localT < 3.65) {
      flipAngle = ((localT - 2.55) / 1.1) * Math.PI * 2;
    }
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(1.6)` });
    pelican.update({ wheelAngle: (px - 240) / 42, flipAngle, pinwheelAngle: localT * 8 });

    const foxX = localT < 2.2 ? lerp(1120, 860, localT / 2.2) : localT < 3.9 ? lerp(860, 1180, (localT - 2.2) / 1.7) : 1180;
    setAttrs(paperFox, { transform: `translate(${foxX.toFixed(1)}, 785)` });
    setAttrs(foxHeldMail, { opacity: localT >= 2.0 && localT < 3.9 ? '1' : '0' });

    if (localT >= 3.6 && localT < 5.5) {
      const rp = easeOutCubic(clamp((localT - 3.6) / 0.35, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 5.1) / 0.4, 0, 1)));
      setAttrs(returnedCard, { opacity: rp.toFixed(2), transform: `translate(1320, 320) scale(${Math.max(0.01, rp).toFixed(2)})` });
      setAttrs(windowFlowerSeal, { opacity: localT >= 4.0 ? '1' : '0' });
    } else {
      setAttrs(returnedCard, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.16 印象派 (Impressionism)
 */
export function createWorld16() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#3B3026' }));
  const easelGroup = el('g', { transform: 'translate(960, 540) scale(0.84) translate(-960, -540)' });
  easelGroup.appendChild(el('rect', { x: '-24', y: '-24', width: '1968', height: '1128', fill: '#F7F1E1', stroke: '#8C6239', 'stroke-width': '26' }));

  easelGroup.appendChild(el('rect', { width: '1920', height: '1080', fill: '#A8D0E6' }));
  easelGroup.appendChild(el('rect', { x: '0', y: '560', width: '1920', height: '520', fill: '#5F93B0' }));

  const rng = createRng(1616);
  const skyColors = ['#BCE0F2', '#FFF4CE', '#D2EAF7', '#A9D3EA'];
  for (let i = 0; i < 60; i++) {
    easelGroup.appendChild(
      el('ellipse', {
        cx: (rng() * 1920).toFixed(0), cy: (rng() * 520).toFixed(0),
        rx: (26 + rng() * 35).toFixed(0), ry: (9 + rng() * 10).toFixed(0),
        fill: skyColors[i % skyColors.length], opacity: '0.78',
        transform: `rotate(${((rng() - 0.5) * 20).toFixed(0)})`,
      })
    );
  }

  easelGroup.appendChild(el('polygon', { points: '0,620 820,560 1120,640 0,1080', fill: '#94BA65' }));
  easelGroup.appendChild(el('polygon', { points: '0,770 900,595 1030,618 260,1080', fill: '#E8D5A7', opacity: '0.88' }));

  const leafCols = ['#5E9E52', '#8BC34A', '#DCE775', '#3B7A4B'];
  for (let i = 0; i < 55; i++) {
    easelGroup.appendChild(
      el('ellipse', {
        cx: (60 + rng() * 680).toFixed(0), cy: (120 + rng() * 440).toFixed(0),
        rx: (18 + rng() * 24).toFixed(0), ry: (8 + rng() * 10).toFixed(0),
        fill: leafCols[i % leafCols.length], opacity: '0.82',
      })
    );
  }

  easelGroup.appendChild(el('path', { d: 'M 960,610 Q 1280,450 1600,600', fill: 'none', stroke: '#6EA88A', 'stroke-width': '26', 'stroke-linecap': 'round' }));
  easelGroup.appendChild(el('path', { d: 'M 960,565 Q 1280,405 1600,555', fill: 'none', stroke: '#8FC4A6', 'stroke-width': '10', 'stroke-linecap': 'round' }));

  for (let i = 0; i < 16; i++) {
    const lx = 780 + rng() * 1040;
    const ly = 720 + rng() * 280;
    easelGroup.appendChild(el('ellipse', { cx: lx.toFixed(0), cy: ly.toFixed(0), rx: '34', ry: '14', fill: '#6AA86D', opacity: '0.85' }));
    if (i % 3 === 0) {
      easelGroup.appendChild(el('circle', { cx: lx.toFixed(0), cy: (ly - 5).toFixed(0), r: '8', fill: '#FFD1DC' }));
    }
  }

  const hiddenStar = buildOrigamiStar('#F0B643', '#2B5B84');
  setAttrs(hiddenStar, { transform: 'translate(415, 310) scale(0.8)' });
  easelGroup.appendChild(hiddenStar);

  const painter = el('g', { transform: 'translate(460, 740)' }, [
    el('ellipse', { cx: '0', cy: '-52', rx: '22', ry: '34', fill: '#3E658C' }),
    el('circle', { cx: '0', cy: '-98', r: '18', fill: '#F7D2B5' }),
    el('ellipse', { cx: '0', cy: '-114', rx: '28', ry: '7', fill: '#E8C57B' }),
    el('line', { x1: '55', y1: '-95', x2: '40', y2: '15', stroke: '#7A4E24', 'stroke-width': '6' }),
    el('line', { x1: '75', y1: '-95', x2: '95', y2: '15', stroke: '#7A4E24', 'stroke-width': '6' }),
    el('rect', { x: '35', y: '-115', width: '74', height: '58', fill: '#FFF7E6', stroke: '#7A4E24', 'stroke-width': '4' }),
    el('ellipse', { cx: '65', cy: '-82', rx: '12', ry: '7', fill: '#7FB3D5' }),
    el('rect', { id: 'w16-mini-letter', x: '78', y: '-88', width: '12', height: '9', fill: '#FF7096', opacity: '0' }),
  ]);
  const miniLetter = painter.children[6];
  easelGroup.appendChild(painter);

  const pelReflection = createStyledPelican(15);
  const reflWrap = el('g', { transform: 'translate(280, 920) scale(1.2, -0.7)', opacity: '0.42' }, [pelReflection.root]);
  easelGroup.appendChild(reflWrap);

  const pelican = createStyledPelican(15);
  const pelWrap = el('g', { transform: 'translate(240, 880) scale(1.6)' }, [pelican.root]);
  easelGroup.appendChild(pelWrap);

  const oilSign = el('g', { transform: 'translate(1600, 930)', opacity: '0' }, [buildPostmark(15, 1.35)]);
  easelGroup.appendChild(oilSign);

  root.appendChild(easelGroup);

  root.appendChild(
    el('g', { transform: 'translate(64, 52)' }, [
      el('rect', { x: '0', y: '0', width: '420', height: '82', rx: '6', fill: '#D4AC4A', stroke: '#5C4313', 'stroke-width': '4' }),
      el('text', { x: '26', y: '50', fill: '#2B1F0A', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '25' }, ['16']),
      el('text', { x: '74', y: '41', fill: '#2B1F0A', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '31' }, ['印象派']),
      el('text', { x: '74', y: '67', fill: '#4A3614', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '15' }, ['IMPRESSIONISM']),
    ])
  );

  function getPelicanPos(tVal) {
    if (tVal < 2.1) {
      const p = easeOutCubic(tVal / 2.1);
      return { x: lerp(210, 620, p), y: lerp(880, 725, p), sc: lerp(1.7, 1.35, p) };
    }
    if (tVal < 3.4) {
      return { x: 620, y: 725, sc: 1.35 };
    }
    const p = easeInOutCubic((tVal - 3.4) / 2.6);
    const x = lerp(620, 1460, p);
    const bridgeArc = p > 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) * 145 : 0;
    const y = lerp(725, 580, p) - bridgeArc;
    return { x, y, sc: lerp(1.35, 0.92, p) };
  }

  function update(localT) {
    const zoom = lerp(0.84, 1.0, easeOutCubic(clamp(localT / 1.1, 0, 1)));
    setAttrs(easelGroup, { transform: `translate(960, 540) scale(${zoom.toFixed(3)}) translate(-960, -540)` });

    const cur = getPelicanPos(localT);
    setAttrs(pelWrap, { transform: `translate(${cur.x.toFixed(1)}, ${cur.y.toFixed(1)}) scale(${cur.sc.toFixed(2)})` });
    pelican.update({ wheelAngle: localT * 7, t: localT, pinwheelAngle: localT * 8 });

    const lag = getPelicanPos(Math.max(0, localT - 0.55));
    setAttrs(reflWrap, {
      transform: `translate(${lag.x.toFixed(1)}, ${(910 + (750 - lag.y) * 0.45).toFixed(1)}) scale(${lag.sc.toFixed(2)}, ${(-lag.sc * 0.65).toFixed(2)})`,
    });
    pelReflection.update({ wheelAngle: Math.max(0, localT - 0.55) * 7, t: localT });

    setAttrs(miniLetter, { opacity: localT >= 2.85 ? '1' : '0' });
    setAttrs(oilSign, { opacity: localT >= 3.6 ? '1' : '0' });
  }

  return { root, update };
}

/**
 * 4.17 波普艺术 (Pop Art)
 */
export function createWorld17() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#111111' }));

  const comicPhase = el('g');
  comicPhase.appendChild(el('rect', { x: '36', y: '36', width: '610', height: '1008', fill: '#0099FF', stroke: '#111111', 'stroke-width': '12' }));
  comicPhase.appendChild(el('rect', { x: '36', y: '36', width: '610', height: '1008', fill: 'url(#pat-halftone-yellow)', opacity: '0.55' }));
  comicPhase.appendChild(el('g', { transform: 'translate(290, 760)' }, [
    el('path', { d: 'M -120,280 L -80,0 H 80 L 120,280 Z', fill: '#FF2A55', stroke: '#111111', 'stroke-width': '8' }),
    el('circle', { cx: '0', cy: '-95', r: '88', fill: '#FFE270', stroke: '#111111', 'stroke-width': '8' }),
    el('path', { d: 'M -88,-110 C -70,-210 70,-210 88,-110 Z', fill: '#111111' }),
    el('ellipse', { cx: '18', cy: '-52', rx: '22', ry: '18', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '5' }),
  ]));
  comicPhase.appendChild(el('g', { transform: 'translate(340, 320)' }, [
    el('ellipse', { rx: '230', ry: '95', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '8' }),
    el('polygon', { points: '-50,88 -20,160 15,92', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '6' }),
    el('text', { x: '0', y: '-12', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_SANS, 'font-size': '34', 'font-weight': '900' }, ['等等！']),
    el('text', { x: '0', y: '34', 'text-anchor': 'middle', fill: '#FF2A55', 'font-family': FONT_SANS, 'font-size': '34', 'font-weight': '900' }, ['那是我的信吗？']),
  ]));

  comicPhase.appendChild(el('rect', { x: '670', y: '36', width: '1214', height: '1008', fill: '#FFDC00', stroke: '#111111', 'stroke-width': '12' }));
  comicPhase.appendChild(el('rect', { x: '670', y: '36', width: '1214', height: '1008', fill: 'url(#pat-halftone-red)', opacity: '0.35' }));
  comicPhase.appendChild(el('rect', { x: '670', y: '780', width: '1214', height: '264', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '8' }));

  const pelMain = createStyledPelican(16);
  const pelMainWrap = el('g', { transform: 'translate(980, 740) scale(2.1)' }, [pelMain.root]);
  comicPhase.appendChild(pelMainWrap);

  const dingBurst = el('g', { transform: 'translate(1480, 380) scale(0)', opacity: '0' }, [
    el('polygon', {
      points: '0,-270 65,-110 240,-180 135,-30 290,50 120,100 185,260 30,145 -85,275 -95,115 -265,140 -145,-5 -270,-135 -90,-115',
      fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '10',
    }),
    el('text', { x: '0', y: '48', 'text-anchor': 'middle', fill: '#FF2A55', stroke: '#111111', 'stroke-width': '6', 'paint-order': 'stroke', 'font-family': FONT_SANS, 'font-size': '145', 'font-weight': '900' }, ['叮!']),
  ]);
  comicPhase.appendChild(dingBurst);
  root.appendChild(comicPhase);

  const warholPhase = el('g', { opacity: '0' });
  const cellConfigs = [
    { x: 36, y: 36, bg: '#FF2A55', pal: { body: '#FFDC00', beak: '#00E5FF', accent: '#FFFFFF', wheel: '#0099FF', dots: 'url(#pat-halftone-black)' }, flip: false },
    { x: 974, y: 36, bg: '#0099FF', pal: { body: '#FFFFFF', beak: '#FF2A55', accent: '#FFDC00', wheel: '#FFDC00', dots: 'url(#pat-halftone-red)' }, flip: false },
    { x: 36, y: 554, bg: '#FFDC00', pal: { body: '#00E5FF', beak: '#FF2A55', accent: '#111111', wheel: '#FFFFFF', dots: 'url(#pat-halftone-blue)' }, flip: false },
    { x: 974, y: 554, bg: '#42FF75', pal: { body: '#FF2A55', beak: '#FFDC00', accent: '#0099FF', wheel: '#111111', dots: 'url(#pat-halftone-yellow)' }, flip: true },
  ];
  const warholCells = [];
  for (const cfg of cellConfigs) {
    const cg = el('g', { transform: `translate(${cfg.x}, ${cfg.y})` });
    cg.appendChild(el('rect', { width: '910', height: '490', fill: cfg.bg, stroke: '#111111', 'stroke-width': '12' }));
    cg.appendChild(el('rect', { width: '910', height: '490', fill: 'url(#pat-halftone-black)', opacity: '0.22' }));
    const p = createStyledPelican(16, { palette: cfg.pal });
    const pw = el('g', { transform: `translate(455, 360) scale(${cfg.flip ? '-1.55' : '1.55'}, 1.55)` }, [p.root]);
    cg.appendChild(pw);
    warholPhase.appendChild(cg);
    warholCells.push({ pel: p, wrap: pw, flip: cfg.flip });
  }
  const passedLetter = el('g', { transform: 'translate(490, 280)' }, [
    el('rect', { x: '-65', y: '-42', width: '130', height: '84', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '6' }),
    el('path', { d: 'M -65,-42 L 0,10 L 65,-42', fill: 'none', stroke: '#111111', 'stroke-width': '5' }),
    el('g', { transform: 'translate(35, 16)' }, [buildPostmark(16, 0.72)]),
  ]);
  warholPhase.appendChild(passedLetter);
  root.appendChild(warholPhase);

  const hiddenStar = buildOrigamiStar('#FFDC00', '#111111');
  setAttrs(hiddenStar, { transform: 'translate(1840, 88) scale(0.95)' });
  root.appendChild(hiddenStar);

  root.appendChild(
    el('g', { transform: 'translate(54, 54)' }, [
      el('rect', { x: '0', y: '0', width: '400', height: '84', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '6' }),
      el('rect', { x: '10', y: '10', width: '64', height: '64', fill: '#FF2A55', stroke: '#111111', 'stroke-width': '4' }),
      el('text', { x: '42', y: '53', 'text-anchor': 'middle', fill: '#FFDC00', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '28' }, ['17']),
      el('text', { x: '90', y: '44', fill: '#111111', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '31' }, ['波普艺术']),
      el('text', { x: '90', y: '70', fill: '#0099FF', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '16' }, ['POP ART']),
    ])
  );

  function update(localT) {
    const showWarhol = localT >= 2.9;
    setAttrs(comicPhase, { opacity: showWarhol ? '0' : '1' });
    setAttrs(warholPhase, { opacity: showWarhol ? '1' : '0' });

    if (!showWarhol) {
      const px = lerp(790, 1520, localT / 2.9);
      setAttrs(pelMainWrap, { transform: `translate(${px.toFixed(1)}, 730) scale(2.05)` });
      pelMain.update({ pedalAngle: localT * Math.PI * 2.4, wheelAngle: localT * 9, pinwheelAngle: localT * 10 });

      const dingP = easeOutCubic(clamp((localT - 1.45) / 0.3, 0, 1));
      setAttrs(dingBurst, {
        opacity: dingP.toFixed(2),
        transform: `translate(1480, 380) scale(${Math.max(0.01, dingP).toFixed(2)})`,
      });
    } else {
      const wt = localT - 2.9;
      for (const c of warholCells) {
        c.pel.update({ pedalAngle: wt * Math.PI * 2.5, wheelAngle: wt * 9, pinwheelAngle: wt * 10 });
      }
      const hop = Math.min(3, Math.floor(wt / 0.72));
      const sub = (wt % 0.72) / 0.72;
      const centers = [[490, 260], [1430, 260], [490, 780], [1430, 780]];
      const cA = centers[hop];
      const cB = centers[Math.min(3, hop + 1)];
      const lx = lerp(cA[0], cB[0], easeInOutCubic(sub));
      const ly = lerp(cA[1], cB[1], easeInOutCubic(sub)) - Math.sin(sub * Math.PI) * 90;
      setAttrs(passedLetter, { transform: `translate(${lx.toFixed(1)}, ${ly.toFixed(1)}) rotate(${(sub * 18).toFixed(1)})` });
    }
  }

  return { root, update };
}

/**
 * 4.18 街头涂鸦 (Graffiti)
 */
export function createWorld18() {
  const root = el('g');

  const wallWorld = el('g');
  wallWorld.appendChild(el('rect', { x: '0', y: '0', width: '3400', height: '1080', fill: 'url(#pat-brick)' }));
  wallWorld.appendChild(el('rect', { x: '980', y: '280', width: '480', height: '560', fill: '#4A5159', stroke: '#1B1D20', 'stroke-width': '8' }));
  for (let s = 0; s < 12; s++) {
    wallWorld.appendChild(el('line', { x1: '980', y1: 315 + s * 44, x2: '1460', y2: 315 + s * 44, stroke: '#2B3036', 'stroke-width': '4' }));
  }
  wallWorld.appendChild(el('text', {
    x: '320', y: '340', fill: '#00E5FF', stroke: '#111111', 'stroke-width': '10', 'paint-order': 'stroke',
    'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '118', transform: 'rotate(-6 320 340)',
  }, ['POST!']));
  wallWorld.appendChild(el('text', {
    x: '1640', y: '360', fill: '#FF38A5', stroke: '#111111', 'stroke-width': '10', 'paint-order': 'stroke',
    'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '110', transform: 'rotate(5 1640 360)',
  }, ['EXPRESS']));
  wallWorld.appendChild(el('rect', { x: '0', y: '840', width: '3400', height: '240', fill: '#1C1B1E', stroke: '#42FF75', 'stroke-width': '4' }));

  const hiddenStar = buildOrigamiStar('#42FF75', '#111111');
  setAttrs(hiddenStar, { transform: 'translate(1410, 210) scale(0.9)' });
  wallWorld.appendChild(hiddenStar);

  const wallKid = el('g', { transform: 'translate(840, 770)' }, [
    el('path', { d: 'M -34,60 L -24,-30 H 24 L 34,60 Z', fill: '#FF38A5', stroke: '#111111', 'stroke-width': '5' }),
    el('circle', { cx: '0', cy: '-62', r: '30', fill: '#42FF75', stroke: '#111111', 'stroke-width': '5' }),
    el('rect', { x: '-24', y: '-74', width: '48', height: '14', rx: '4', fill: '#111111' }),
    el('rect', { x: '26', y: '-42', width: '14', height: '26', fill: '#F8FF52', stroke: '#111111', 'stroke-width': '3' }),
  ]);
  wallWorld.appendChild(wallKid);

  const pelTagText = el('text', {
    x: '1980', y: '530', fill: '#F8FF52', stroke: '#111111', 'stroke-width': '8', 'paint-order': 'stroke',
    'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '78', opacity: '0',
  }, ['鹈鹕★']);
  const crookedArrow = el('path', {
    d: 'M 2200,520 Q 2255,560 2275,620 L 2255,606 M 2275,620 L 2292,598',
    fill: 'none', stroke: '#42FF75', 'stroke-width': '10', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '0',
  });
  wallWorld.append(pelTagText, crookedArrow);

  // Spray-painted Pelican
  const pelican = createStyledPelican(17);
  const pelWrap = el('g', { transform: 'translate(340, 795) scale(1.65)' }, [pelican.root]);
  wallWorld.appendChild(pelWrap);

  root.appendChild(wallWorld);

  // Tagged envelope card + spray stencil postmark
  const taggedCard = el('g', { transform: 'translate(1480, 260) scale(0)', opacity: '0' }, [
    el('rect', { x: '-140', y: '-86', width: '280', height: '172', rx: '6', fill: '#F7F3E9', stroke: '#111111', 'stroke-width': '5' }),
    el('path', { d: 'M -100,15 C -50,-40 0,30 60,-20', fill: 'none', stroke: '#FF38A5', 'stroke-width': '8', 'stroke-linecap': 'round' }),
    el('g', { transform: 'translate(70, 26)' }, [buildPostmark(17, 1.05)]),
  ]);
  root.appendChild(taggedCard);

  // Title Card: Spray-paint Stencil Tag top-left
  root.appendChild(
    el('g', { transform: 'translate(64, 54)' }, [
      el('rect', { x: '0', y: '0', width: '400', height: '84', fill: '#141414', fillOpacity: '0.88', stroke: '#42FF75', 'stroke-width': '4' }),
      el('text', { x: '28', y: '52', fill: '#FF38A5', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['18']),
      el('text', { x: '76', y: '43', fill: '#F8FF52', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '31' }, ['街头涂鸦']),
      el('text', { x: '76', y: '69', fill: '#42FF75', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '15' }, ['GRAFFITI']),
    ])
  );

  function update(localT) {
    // Continuous lateral tracking shot along the brick wall!
    const px = lerp(340, 2620, easeInOutCubic(localT / 6.0));
    const camX = clamp(px - 860, 0, 1480);
    setAttrs(wallWorld, { transform: `translate(${(-camX).toFixed(1)}, 0)` });

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, 795) scale(1.65)` });
    pelican.update({ wheelAngle: (px - 340) / 45, pinwheelAngle: localT * 10 });

    // Living graffiti character chases behind pelican during Bar 2
    const kx = localT < 1.8 ? 840 : clamp(px - 170, 840, 1880);
    const ky = 770 + Math.abs(Math.sin(localT * 14)) * -18;
    setAttrs(wallKid, { transform: `translate(${kx.toFixed(1)}, ${ky.toFixed(1)})` });

    // Pelican sprays its name crookedly & adds pointing arrow!
    setAttrs(pelTagText, { opacity: localT >= 3.35 ? '1' : '0' });
    setAttrs(crookedArrow, { opacity: localT >= 3.85 ? '1' : '0' });

    if (localT >= 2.5 && localT < 5.0) {
      const sp = easeOutCubic(clamp((localT - 2.5) / 0.35, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.6) / 0.4, 0, 1)));
      setAttrs(taggedCard, { opacity: sp.toFixed(2), transform: `translate(1480, 260) scale(${Math.max(0.01, sp).toFixed(2)})` });
    } else {
      setAttrs(taggedCard, { opacity: '0' });
    }
  }

  return { root, update };
}
