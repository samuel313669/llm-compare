(function (global) {
  'use strict';

  // Personalized Midnight Jazz Bar patrons with SVG portrait palettes & witty orders.
  const GUESTS = [
    {
      id: 'detective_chen',
      name: '陈默',
      title: '熬夜私家侦探',
      portrait: {
        skin: '#e0b896',
        hair: '#1f1b1a',
        coat: '#3d342d',
        shirt: '#d9ceb8',
        accent: '#a67b4d',
        hat: 'fedora',
        glasses: false,
        accessory: 'collar',
        mood: 'stoic',
      },
      orders: [
        {
          recipeId: 'old_fashioned',
          greeting: '刚盯完三个街区的哨，雨停了我才敢推门。给我来杯「古典」，老规矩——波本、糖浆、苦精，别搞花哨的。',
          hint: '提示：岩石杯 · 大冰块 · 苦精轻点即可 · 搅拌 · 橙皮',
        },
        {
          recipeId: 'negroni',
          greeting: '线索断在一幅佛罗伦萨油画里。调杯「尼格罗尼」吧，1:1:1 谁也不许偏心。',
          hint: '提示：岩石杯 · 等比 30:30:30 · 大冰块 · 搅拌 · 橙皮',
        },
      ],
    },
    {
      id: 'singer_lin',
      name: '林晚照',
      title: '驻唱爵士女伶',
      portrait: {
        skin: '#eccab0',
        hair: '#2b1815',
        coat: '#7d1e32',
        shirt: '#e8d5b5',
        accent: '#d9a441',
        hat: 'none',
        glasses: false,
        accessory: 'earrings',
        mood: 'warm',
        hairStyle: 'wave',
      },
      orders: [
        {
          recipeId: 'gin_tonic',
          greeting: '下台前只想喝点清冽带气泡的。一杯「金汤力」，千万别拿苏打水糊弄我——我的舌头尝得出奎宁。',
          hint: '提示：高球杯 · 金酒+汤力水（非苏打水！）· 标准冰 · 青柠角',
        },
        {
          recipeId: 'margarita',
          greeting: '刚唱完那首拉丁布鲁斯，嗓子需要酸咸的火花！来杯「玛格丽特」，杯口那圈盐边可别漏掉。',
          hint: '提示：高脚杯 · 蘸盐边 · 龙舌兰/君度/青柠 · 加冰摇匀',
        },
      ],
    },
    {
      id: 'coder_zhou',
      name: '周游',
      title: '加班前端工程师',
      portrait: {
        skin: '#e6c2a2',
        hair: '#20242c',
        coat: '#263a4d',
        shirt: '#cad4dc',
        accent: '#59a6b0',
        hat: 'none',
        glasses: true,
        accessory: 'scarf',
        mood: 'tired',
        hairStyle: 'messy',
      },
      orders: [
        {
          recipeId: 'mojito',
          greeting: '线上 Bug 刚修完，大脑烫得像 CPU。来杯冰到透心的「莫吉托」，碎冰加满，薄荷要香！',
          hint: '提示：高球杯 · 白朗姆/青柠/糖浆/苏打水 · 碎冰 · 薄荷叶',
        },
        {
          recipeId: 'cuba_libre',
          greeting: '昨晚通宵写需求，今晚只想喝点简单又提神的——「自由古巴」，可乐配白朗姆，记得滴点青柠汁！',
          hint: '提示：高球杯 · 白朗姆/可乐/青柠汁 · 标准冰 · 青柠角',
        },
      ],
    },
    {
      id: 'critic_shen',
      name: '沈清秋',
      title: '美食与酒评专栏作家',
      portrait: {
        skin: '#e8c4a8',
        hair: '#3b2c25',
        coat: '#264236',
        shirt: '#f0e6d2',
        accent: '#c99b3b',
        hat: 'beret',
        glasses: true,
        accessory: 'brooch',
        mood: 'discerning',
        hairStyle: 'bob',
      },
      orders: [
        {
          recipeId: 'negroni',
          greeting: '听说你这儿的吧台守规矩。请上「尼格罗尼」——我会仔细端详酒体是否透亮，搅拌还是乱摇可瞒不住。',
          hint: '提示：岩石杯 · 金酒/金巴利/甜味美思 1:1:1 · 搅拌不摇',
        },
        {
          recipeId: 'dry_martini',
          greeting: '今晚我想考考你的基本功：经典 6:1「干马天尼」。请冷静搅拌，放一颗绿橄榄。',
          hint: '提示：高脚杯 · 金酒 60 + 干味美思 10 · 搅拌 · 绿橄榄',
        },
      ],
    },
    {
      id: 'captain_lu',
      name: '陆远航',
      title: '退休远洋船长',
      portrait: {
        skin: '#cfa07b',
        hair: '#c8c4bc',
        coat: '#223142',
        shirt: '#dfd9cd',
        accent: '#c7a246',
        hat: 'cap',
        glasses: false,
        accessory: 'beard',
        mood: 'hearty',
      },
      orders: [
        {
          recipeId: 'cuba_libre',
          greeting: '哈瓦那港口的夜风我至今没忘！小伙子，倒一杯地道的「自由古巴」，别忘加青柠！',
          hint: '提示：高球杯 · 白朗姆 50 / 可乐 120 / 青柠 10 · 青柠角',
        },
        {
          recipeId: 'daiquiri',
          greeting: '水手判断一家酒吧好坏，只看它能不能摇好一杯极简的「代基里」。去吧，手腕利落点！',
          hint: '提示：高脚杯 · 白朗姆 60 / 青柠 20 / 糖浆 15 · 摇匀',
        },
      ],
    },
    {
      id: 'novelist_su',
      name: '苏南星',
      title: '深夜推理小说家',
      portrait: {
        skin: '#edd0b7',
        hair: '#1d1c24',
        coat: '#422c4a',
        shirt: '#ece4d5',
        accent: '#b88ec4',
        hat: 'none',
        glasses: false,
        accessory: 'scarf',
        mood: 'mysterious',
        hairStyle: 'bun',
      },
      orders: [
        {
          recipeId: 'gin_tonic',
          greeting: '我正在构思一桩跟“错把苏打水当汤力水”有关的密室谋杀案……先给我来杯绝对正宗的「金汤力」找找灵感。',
          hint: '提示：高球杯 · 务必用汤力水（Tonic Water）！· 青柠角',
        },
        {
          recipeId: 'dry_martini',
          greeting: '今晚我笔下的特工点名要喝「干马天尼」，而且偏要“摇匀，不要搅拌”——你就照他怪癖来吧！',
          hint: '彩蛋要求：金酒 60 + 干味美思 10 · 摇匀（Shake）· 绿橄榄',
          override: {
            preferMethod: 'shake',
          },
        },
      ],
    },
    {
      id: 'painter_gu',
      name: '顾青山',
      title: '霓虹插画师',
      portrait: {
        skin: '#dfb591',
        hair: '#3b2016',
        coat: '#5c3422',
        shirt: '#f0dfbe',
        accent: '#e08e3a',
        hat: 'none',
        glasses: true,
        accessory: 'collar',
        mood: 'playful',
        hairStyle: 'messy',
      },
      orders: [
        {
          recipeId: 'margarita',
          greeting: '刚交了三十张霓虹海报，想喝点颜色明亮又带盐边的！一杯「玛格丽特」，摇得冰爽透亮！',
          hint: '提示：高脚杯 · 盐边 · 龙舌兰 50 / 君度 20 / 青柠 15 · 摇匀',
        },
        {
          recipeId: 'mojito',
          greeting: '绿色薄荷叶撞上碎冰光泽，简直是今晚最棒的配色！来杯「莫吉托」，别用错成发苦的汤力水哦。',
          hint: '提示：高球杯 · 苏打水（非汤力水）· 碎冰 · 薄荷叶',
        },
      ],
    },
  ];

  /**
   * Build a well-paced shift queue of N guests covering distinct classic cocktails,
   * guaranteeing Gin & Tonic appears early so the player experiences the Tonic Water craft.
   */
  function buildShiftQueue(count, shiftNumber) {
    const num = count || 5;
    const shift = shiftNumber || 1;
    const queue = [];

    // Guaranteed signature rotation for shift 1: G&T, Mojito, Negroni, Old Fashioned, Margarita
    if (shift === 1 && num >= 5) {
      const pickOrder = (guestId, recipeId) => {
        const g = GUESTS.find((x) => x.id === guestId);
        const o = g.orders.find((x) => x.recipeId === recipeId);
        return { guest: g, order: o };
      };
      const preset = [
        pickOrder('singer_lin', 'gin_tonic'),
        pickOrder('coder_zhou', 'mojito'),
        pickOrder('critic_shen', 'negroni'),
        pickOrder('detective_chen', 'old_fashioned'),
        pickOrder('painter_gu', 'margarita'),
      ];
      return preset.slice(0, num);
    }

    // Subsequent shifts / endless: shuffled diverse recipes
    const pool = [];
    GUESTS.forEach((guest) => {
      guest.orders.forEach((order) => {
        pool.push({ guest, order });
      });
    });

    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const usedRecipes = new Set();
    const usedGuests = new Set();
    for (let i = 0; i < pool.length && queue.length < num; i++) {
      const item = pool[i];
      if (!usedRecipes.has(item.order.recipeId) && !usedGuests.has(item.guest.id)) {
        queue.push(item);
        usedRecipes.add(item.order.recipeId);
        usedGuests.add(item.guest.id);
      }
    }
    for (let i = 0; i < pool.length && queue.length < num; i++) {
      if (!queue.includes(pool[i])) {
        queue.push(pool[i]);
      }
    }
    return queue;
  }

  /**
   * Pick a random single guest+order for endless mode, avoiding repeating previous recipe.
   */
  function pickRandomOrder(prevRecipeId) {
    const pool = [];
    GUESTS.forEach((guest) => {
      guest.orders.forEach((order) => {
        if (order.recipeId !== prevRecipeId) {
          pool.push({ guest, order });
        }
      });
    });
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * Generate procedural inline SVG character portrait (zero external assets).
   */
  function renderGuestAvatarSVG(guest) {
    const p = guest.portrait;
    let hairBack = '';
    let hairFront = '';
    if (p.hairStyle === 'wave') {
      hairBack = `<path d="M22 52 C14 78, 18 106, 28 114 L92 114 C102 106, 106 78, 98 52 Z" fill="${p.hair}"/>`;
      hairFront = `<path d="M28 56 C28 24, 92 22, 92 56 C86 38, 66 34, 48 40 C38 43, 33 48, 28 56 Z" fill="${p.hair}"/>`;
    } else if (p.hairStyle === 'bob') {
      hairBack = `<path d="M26 52 C22 78, 26 94, 34 98 L86 98 C94 94, 98 78, 94 52 Z" fill="${p.hair}"/>`;
      hairFront = `<path d="M28 54 C28 26, 92 26, 92 54 C80 42, 42 42, 28 54 Z" fill="${p.hair}"/>`;
    } else if (p.hairStyle === 'bun') {
      hairBack = `<circle cx="60" cy="24" r="14" fill="${p.hair}"/><path d="M28 56 C24 78, 30 92, 38 92 L82 92 C90 92, 96 78, 92 56 Z" fill="${p.hair}"/>`;
      hairFront = `<path d="M29 54 C30 28, 90 28, 91 54 C76 38, 46 38, 29 54 Z" fill="${p.hair}"/>`;
    } else if (p.hairStyle === 'messy') {
      hairFront = `<path d="M29 56 C24 38, 38 22, 60 22 C82 22, 95 36, 91 56 L86 44 L76 48 L67 38 L56 46 L46 38 L37 47 Z" fill="${p.hair}"/>`;
    } else {
      hairFront = `<path d="M30 56 C28 30, 92 30, 90 56 C84 40, 36 40, 30 56 Z" fill="${p.hair}"/>`;
    }

    let hatSvg = '';
    if (p.hat === 'fedora') {
      hatSvg = `
        <path d="M12 46 Q60 36 108 46 Q60 54 12 46 Z" fill="#2c241e" stroke="#18130f" stroke-width="1"/>
        <path d="M31 44 C33 18, 44 16, 60 20 C76 16, 87 18, 89 44 Z" fill="#3a3028"/>
        <rect x="31" y="39" width="58" height="6" rx="2" fill="${p.accent}"/>
      `;
    } else if (p.hat === 'beret') {
      hatSvg = `
        <ellipse cx="56" cy="30" rx="34" ry="13" transform="rotate(-10 56 30)" fill="#5c1e2e"/>
        <circle cx="52" cy="17" r="3.5" fill="#5c1e2e"/>
      `;
    } else if (p.hat === 'cap') {
      hatSvg = `
        <path d="M27 42 C28 22, 92 22, 93 42 Z" fill="#1d2c3d"/>
        <path d="M24 41 Q60 35 96 41 L92 48 Q60 44 28 48 Z" fill="#111b26"/>
        <circle cx="60" cy="31" r="4" fill="${p.accent}"/>
        <rect x="30" y="38" width="60" height="4" fill="${p.accent}"/>
      `;
    }

    const glassesSvg = p.glasses
      ? `
        <g stroke="#2a221c" stroke-width="2" fill="rgba(220,240,250,0.16)">
          <circle cx="46" cy="62" r="9.5"/>
          <circle cx="74" cy="62" r="9.5"/>
          <line x1="55.5" y1="62" x2="64.5" y2="62"/>
        </g>
      `
      : '';

    const beardSvg = p.accessory === 'beard'
      ? `<path d="M34 74 C36 96, 84 96, 86 74 C80 86, 68 88, 60 86 C52 88, 40 86, 34 74 Z" fill="${p.hair}" opacity="0.92"/>`
      : '';

    const earringsSvg = p.accessory === 'earrings'
      ? `<circle cx="30" cy="72" r="3.2" fill="${p.accent}"/><circle cx="90" cy="72" r="3.2" fill="${p.accent}"/>`
      : '';

    const scarfSvg = p.accessory === 'scarf'
      ? `<path d="M36 92 Q60 104 84 92 L88 106 Q60 116 32 106 Z" fill="${p.accent}" opacity="0.9"/>`
      : '';

    const broochSvg = p.accessory === 'brooch'
      ? `<circle cx="44" cy="103" r="4" fill="${p.accent}" stroke="#fff4d1" stroke-width="1"/>`
      : '';

    const mouthPath = p.mood === 'warm' || p.mood === 'hearty' || p.mood === 'playful'
      ? 'M51 79 Q60 85 69 79'
      : p.mood === 'tired'
        ? 'M53 81 Q60 79 67 81'
        : 'M52 80 Q60 81.5 68 80';

    const eyeHeight = p.mood === 'tired' ? 2.1 : 3.1;

    return `
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="bg-${guest.id}" cx="50%" cy="38%" r="65%">
            <stop offset="0%" stop-color="#5a3820"/>
            <stop offset="100%" stop-color="#1b120e"/>
          </radialGradient>
        </defs>
        <rect width="120" height="120" rx="16" fill="url(#bg-${guest.id})"/>
        <circle cx="96" cy="24" r="18" fill="#d99a43" opacity="0.14"/>
        ${hairBack}
        <!-- Shoulders -->
        <path d="M16 120 C18 96, 36 90, 60 90 C84 90, 102 96, 104 120 Z" fill="${p.coat}"/>
        <path d="M44 90 L60 112 L76 90 Z" fill="${p.shirt}"/>
        <path d="M51 86 L69 86 L69 98 L51 98 Z" fill="${p.skin}"/>
        ${scarfSvg}
        ${broochSvg}
        <!-- Ears -->
        <circle cx="32" cy="64" r="5" fill="${p.skin}"/>
        <circle cx="88" cy="64" r="5" fill="${p.skin}"/>
        ${earringsSvg}
        <!-- Face -->
        <ellipse cx="60" cy="62" rx="28" ry="30" fill="${p.skin}"/>
        <!-- Subtle cheek warmth -->
        <ellipse cx="42" cy="70" rx="6" ry="3.2" fill="#d97b62" opacity="0.22"/>
        <ellipse cx="78" cy="70" rx="6" ry="3.2" fill="#d97b62" opacity="0.22"/>
        <!-- Eyebrows -->
        <path d="M39 55 Q46 52 53 55" stroke="#2c221d" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M67 55 Q74 52 81 55" stroke="#2c221d" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <!-- Eyes -->
        <ellipse cx="46" cy="62" rx="3" ry="${eyeHeight}" fill="#1f1814"/>
        <ellipse cx="74" cy="62" rx="3" ry="${eyeHeight}" fill="#1f1814"/>
        <circle cx="47" cy="61" r="1" fill="#ffffff" opacity="0.85"/>
        <circle cx="75" cy="61" r="1" fill="#ffffff" opacity="0.85"/>
        ${glassesSvg}
        <!-- Nose -->
        <path d="M60 62 L57 72 L62 73" stroke="#9e7255" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        ${beardSvg}
        <!-- Mouth -->
        <path d="${mouthPath}" stroke="#6b302a" stroke-width="2.3" fill="none" stroke-linecap="round"/>
        ${hairFront}
        ${hatSvg}
      </svg>
    `;
  }

  global.MIDNIGHT_BAR = global.MIDNIGHT_BAR || {};
  global.MIDNIGHT_BAR.GUESTS = GUESTS;
  global.MIDNIGHT_BAR.buildShiftQueue = buildShiftQueue;
  global.MIDNIGHT_BAR.pickRandomOrder = pickRandomOrder;
  global.MIDNIGHT_BAR.renderGuestAvatarSVG = renderGuestAvatarSVG;
})(typeof window !== 'undefined' ? window : globalThis);
