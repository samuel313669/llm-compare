(function(MB) {
  'use strict';

  // =========================================================================
  // 1. GLASSWARE (杯具库)
  // =========================================================================
  var GLASSES = {
    highball: {
      id: 'highball',
      nameZh: '高球杯',
      nameEn: 'Highball Glass',
      maxVolumeMl: 300,
      shapeType: 'highball',
      description: '修长直筒杯身，锁住绵密碳酸气泡与充沛冰块，经典长饮首选。'
    },
    rocks: {
      id: 'rocks',
      nameZh: '古典杯',
      nameEn: 'Old Fashioned Glass',
      maxVolumeMl: 260,
      shapeType: 'rocks',
      description: '厚底宽口矮杯，沉稳握感衬托老冰与烈酒的琥珀色泽。'
    },
    coupe: {
      id: 'coupe',
      nameZh: '鸡尾酒杯 / 碟形杯',
      nameEn: 'Margarita / Coupe Glass',
      maxVolumeMl: 240,
      shapeType: 'coupe',
      description: '优雅高脚宽碟杯，避免掌温影响酒液，适合摇和或搅匀后滤冰纯饮。'
    }
  };

  var GLASS_ORDER = ['highball', 'rocks', 'coupe'];

  // =========================================================================
  // 2. INGREDIENTS (原料库 — 13 款精准调酒原料)
  // =========================================================================
  var INGREDIENTS = {
    gin: {
      id: 'gin',
      nameZh: '金酒',
      nameEn: 'London Dry Gin',
      category: 'spirit',
      shelf: 'top',
      colorHex: '#e6f4f8',
      rgba: [230, 244, 248, 0.32],
      density: 0.94,
      carbonated: false,
      pourRateMlPerSec: 38,
      abv: 43,
      shortLabel: 'GIN',
      bottleStyle: 'gin',
      noteZh: '经典伦敦干金酒，以杜松子、芫荽籽与柑橘皮蒸馏，清冽辛香。'
    },
    white_rum: {
      id: 'white_rum',
      nameZh: '白朗姆酒',
      nameEn: 'White Rum',
      category: 'spirit',
      shelf: 'top',
      colorHex: '#f5f1e6',
      rgba: [245, 241, 230, 0.30],
      density: 0.95,
      carbonated: false,
      pourRateMlPerSec: 38,
      abv: 40,
      shortLabel: 'RUM',
      bottleStyle: 'rum',
      noteZh: '加勒比甘蔗蒸馏白朗姆，酒体清透柔顺，带淡雅蔗糖清香。'
    },
    bourbon: {
      id: 'bourbon',
      nameZh: '波本威士忌',
      nameEn: 'Bourbon Whiskey',
      category: 'spirit',
      shelf: 'top',
      colorHex: '#c86d1c',
      rgba: [200, 109, 28, 0.78],
      density: 0.95,
      carbonated: false,
      pourRateMlPerSec: 36,
      abv: 45,
      shortLabel: 'BOURBON',
      bottleStyle: 'bourbon',
      noteZh: '美国全新炭烤橡木桶陈酿，饱含焦糖、香草与温暖辛香料气息。'
    },
    tequila: {
      id: 'tequila',
      nameZh: '龙舌兰',
      nameEn: 'Blanco Tequila',
      category: 'spirit',
      shelf: 'top',
      colorHex: '#eef0d8',
      rgba: [238, 240, 216, 0.34],
      density: 0.95,
      carbonated: false,
      pourRateMlPerSec: 38,
      abv: 40,
      shortLabel: 'TEQUILA',
      bottleStyle: 'tequila',
      noteZh: '100% 蓝色韦伯龙舌兰蒸馏，清亮草本、白胡椒与淡淡矿感。'
    },
    campari: {
      id: 'campari',
      nameZh: '金巴利',
      nameEn: 'Campari',
      category: 'liqueur',
      shelf: 'top',
      colorHex: '#d91e36',
      rgba: [217, 30, 54, 0.84],
      density: 1.04,
      carbonated: false,
      pourRateMlPerSec: 34,
      abv: 25,
      shortLabel: 'CAMPARI',
      bottleStyle: 'campari',
      noteZh: '意式宝石红苦味利口酒，以苦橙皮与数十种草本浸渍，苦甜交织。'
    },
    sweet_vermouth: {
      id: 'sweet_vermouth',
      nameZh: '甜味美思',
      nameEn: 'Sweet Vermouth',
      category: 'liqueur',
      shelf: 'top',
      colorHex: '#6d1424',
      rgba: [109, 20, 36, 0.88],
      density: 1.03,
      carbonated: false,
      pourRateMlPerSec: 34,
      abv: 16,
      shortLabel: 'VERMOUTH',
      bottleStyle: 'vermouth',
      noteZh: '意式红甜加烈芳香葡萄酒（Rosso），草本苦韵与焦糖果干气息丰润。'
    },
    cointreau: {
      id: 'cointreau',
      nameZh: '君度橙皮利口酒',
      nameEn: 'Cointreau',
      category: 'liqueur',
      shelf: 'top',
      colorHex: '#f6ecd0',
      rgba: [246, 236, 208, 0.38],
      density: 1.04,
      carbonated: false,
      pourRateMlPerSec: 34,
      abv: 40,
      shortLabel: 'COINTREAU',
      bottleStyle: 'cointreau',
      noteZh: '经典法国白橙皮利口酒（Triple Sec），甜橙与苦橙皮精油芳香明澈。'
    },
    angostura_bitters: {
      id: 'angostura_bitters',
      nameZh: '安格斯图拉苦精',
      nameEn: 'Angostura Bitters',
      category: 'bitters',
      shelf: 'rail',
      colorHex: '#4a140c',
      rgba: [74, 20, 12, 0.94],
      density: 1.02,
      carbonated: false,
      pourRateMlPerSec: 10,
      abv: 44.7,
      shortLabel: 'BITTERS',
      bottleStyle: 'bitters',
      noteZh: '高度浓缩草本芳香苦精，滴瓶缓流设计，点滴即可赋予烈酒深邃辛香。'
    },
    tonic_water: {
      id: 'tonic_water',
      nameZh: '汤力水',
      nameEn: 'Tonic Water',
      category: 'mixer',
      shelf: 'rail',
      colorHex: '#dcf3ff',
      rgba: [220, 243, 255, 0.34],
      density: 1.02,
      carbonated: true,
      pourRateMlPerSec: 55,
      abv: 0,
      shortLabel: 'TONIC',
      bottleStyle: 'tonic',
      noteZh: '含奎宁（Quinine）与微甜柑橘气息的气泡水，苦爽回甘，是金汤力不可替代的灵魂，绝非苏打水！'
    },
    soda_water: {
      id: 'soda_water',
      nameZh: '苏打水',
      nameEn: 'Soda Water',
      category: 'mixer',
      shelf: 'rail',
      colorHex: '#edf8ff',
      rgba: [237, 248, 255, 0.26],
      density: 1.00,
      carbonated: true,
      pourRateMlPerSec: 55,
      abv: 0,
      shortLabel: 'SODA',
      bottleStyle: 'soda',
      noteZh: '纯净无糖充气碳酸水（不含奎宁），口感清冽干净，莫吉托的理想气泡补液。'
    },
    cola: {
      id: 'cola',
      nameZh: '可乐',
      nameEn: 'Cola',
      category: 'mixer',
      shelf: 'rail',
      colorHex: '#2e1309',
      rgba: [46, 19, 9, 0.90],
      density: 1.04,
      carbonated: true,
      pourRateMlPerSec: 52,
      abv: 0,
      shortLabel: 'COLA',
      bottleStyle: 'cola',
      noteZh: '冰镇焦糖香料碳酸可乐，与白朗姆和青柠结合成就经典自由古巴。'
    },
    lime_juice: {
      id: 'lime_juice',
      nameZh: '青柠汁',
      nameEn: 'Fresh Lime Juice',
      category: 'juice',
      shelf: 'rail',
      colorHex: '#a4d648',
      rgba: [164, 214, 72, 0.72],
      density: 1.03,
      carbonated: false,
      pourRateMlPerSec: 28,
      abv: 0,
      shortLabel: 'LIME',
      bottleStyle: 'lime_juice',
      noteZh: '鲜榨翠绿青柠原汁，明亮锐利的天然果酸，是酸酒类鸡尾酒的平衡之眼。'
    },
    simple_syrup: {
      id: 'simple_syrup',
      nameZh: '糖浆',
      nameEn: 'Simple Syrup',
      category: 'syrup',
      shelf: 'rail',
      colorHex: '#f0df9e',
      rgba: [240, 223, 158, 0.48],
      density: 1.32,
      carbonated: false,
      pourRateMlPerSec: 22,
      abv: 0,
      shortLabel: 'SYRUP',
      bottleStyle: 'syrup',
      noteZh: '1:1 纯糖水熬制单糖浆，高密度顺滑酒体，柔和衔接烈酒与果酸。'
    }
  };

  // Spirits & liqueurs (top shelf) first, then mixers, juices, syrup & bitters (rail)
  var INGREDIENT_ORDER = [
    'gin',
    'white_rum',
    'bourbon',
    'tequila',
    'campari',
    'sweet_vermouth',
    'cointreau',
    'tonic_water',
    'soda_water',
    'cola',
    'lime_juice',
    'simple_syrup',
    'angostura_bitters'
  ];

  // =========================================================================
  // 3. ICE TYPES (冰块类型)
  // =========================================================================
  var ICE_TYPES = {
    none: {
      id: 'none',
      nameZh: '无冰',
      nameEn: 'No Ice (Straight Up)',
      description: '滤冰纯饮（Up），将充分冰镇后的酒液注入碟形杯，享受纯净丝滑口感。'
    },
    cube: {
      id: 'cube',
      nameZh: '方冰',
      nameEn: 'Ice Cubes',
      description: '标准晶莹方冰，降温迅速、稀释均衡，适合金汤力与自由古巴等清爽长饮。'
    },
    large_cube: {
      id: 'large_cube',
      nameZh: '大冰块',
      nameEn: 'Large Ice Cube',
      description: '手凿晶透大块老冰，比表面积小、融化极慢，牢牢锁住古典杯烈酒的醇厚层次。'
    },
    crushed: {
      id: 'crushed',
      nameZh: '碎冰',
      nameEn: 'Crushed Ice',
      description: '绵密冰沙碎冰，带来瞬间穿透喉间的冰爽与丰盈视觉，莫吉托的绝佳搭档。'
    }
  };

  var ICE_ORDER = ['none', 'cube', 'large_cube', 'crushed'];

  // =========================================================================
  // 4. GARNISHES (装饰物库)
  // =========================================================================
  var GARNISHES = {
    lime: {
      id: 'lime',
      nameZh: '青柠角',
      nameEn: 'Lime Wedge',
      colorHex: '#7cc636',
      description: '鲜切翠绿青柠，轻挤即可绽放清冽柑橘精油与爽利果酸。'
    },
    mint: {
      id: 'mint',
      nameZh: '薄荷叶',
      nameEn: 'Fresh Mint',
      colorHex: '#2ea85d',
      description: '掌心轻拍唤醒清凉薄荷香气，切忌揉碎以免渗出青涩苦味。'
    },
    orange_peel: {
      id: 'orange_peel',
      nameZh: '橙皮',
      nameEn: 'Orange Peel Twist',
      colorHex: '#eb7a1a',
      description: '沿杯口轻拧释放温润柑橘精油雾，为深沉烈酒画龙点睛。'
    },
    cherry: {
      id: 'cherry',
      nameZh: '樱桃',
      nameEn: 'Maraschino Cherry',
      colorHex: '#a8142b',
      description: '深红酒渍马拉斯奇诺樱桃，曼哈顿与古典鸡尾酒的复古收尾。'
    }
  };

  var GARNISH_ORDER = ['lime', 'mint', 'orange_peel', 'cherry'];

  // =========================================================================
  // 5. CLASSIC COCKTAIL RECIPES (8 款严谨标准经典配方)
  // =========================================================================
  var RECIPES = [
    {
      id: 'gin_tonic',
      nameZh: '金汤力',
      nameEn: 'Gin & Tonic',
      ibaCategory: '酒吧必修经典 · 高球长饮 (Classic Highball)',
      subtitle: '杜松子清香与奎宁微苦气泡的午夜协奏',
      flavorProfile: '干爽清冽 · 奎宁微苦回甘 · 柑橘草本 · 细密气泡',
      serveStyleZh: '高球杯 · 满杯方冰 · 轻搅融合 · 青柠角装饰',
      glassId: 'highball',
      method: 'stir',
      carbonated: true,
      ice: 'cube',
      acceptedIce: ['cube', 'large_cube'],
      garnishes: ['lime'],
      optionalGarnishes: [],
      saltRim: false,
      ingredients: [
        { id: 'gin', amountMl: 50 },
        { id: 'tonic_water', amountMl: 150 }
      ],
      targetTotalMl: 200,
      originStory: '19 世纪驻印度的英属东印度公司军官为抵御疟疾需每日饮用含奎宁（Quinine）的苦味汤力水，于是尝试加入伦敦干金酒与青柠来平衡苦感，意外催生了风靡世界的经典长饮。',
      bartenderTip: '铁律：必须使用含奎宁（Quinine）的「汤力水 (Tonic Water)」，绝不可误用无苦味的「苏打水 (Soda Water)」！碳酸气泡极其娇贵，倒入汤力水后只需用吧勺轻柔搅拌（Stir）一两圈，严禁放进摇壶摇晃（Shake）。'
    },
    {
      id: 'mojito',
      nameZh: '莫吉托',
      nameEn: 'Mojito',
      ibaCategory: 'IBA 当代经典 (Contemporary Classics)',
      subtitle: '哈瓦那夏夜微风里的翠绿薄荷与碎冰',
      flavorProfile: '清凉薄荷 · 鲜爽青柠 · 柔和蔗甜 · 轻盈气泡',
      serveStyleZh: '高球杯 · 满杯碎冰 · 轻搅融合 · 鲜薄荷叶（可搭青柠）',
      glassId: 'highball',
      method: 'stir',
      carbonated: true,
      ice: 'crushed',
      acceptedIce: ['crushed'],
      garnishes: ['mint'],
      optionalGarnishes: ['lime'],
      saltRim: false,
      ingredients: [
        { id: 'white_rum', amountMl: 45 },
        { id: 'lime_juice', amountMl: 20 },
        { id: 'simple_syrup', amountMl: 15 },
        { id: 'soda_water', amountMl: 100 }
      ],
      targetTotalMl: 180,
      originStory: '源自古巴哈瓦那，最早可追溯至 16 世纪以甘蔗烈酒、青柠与薄荷调制的航海饮品「El Draque」。20 世纪在哈瓦那名店 La Bodeguita del Medio 声名鹊起，也因海明威的钟爱而成为全球最受欢迎的清新鸡尾酒之一。',
      bartenderTip: '莫吉托使用纯净「苏打水 (Soda Water)」而非汤力水，并务必装满「碎冰 (Crushed Ice)」与「薄荷叶 (Mint)」。含苏打水切勿摇和，以吧勺自杯底轻柔提拉搅拌（Stir），让薄荷香、青柠酸与细密气泡浑然一体。'
    },
    {
      id: 'negroni',
      nameZh: '尼格罗尼',
      nameEn: 'Negroni',
      ibaCategory: 'IBA 难以忘怀 (The Unforgettables)',
      subtitle: '佛罗伦萨的红宝石，1:1:1 黄金苦甜美学',
      flavorProfile: '草本苦韵 · 醇厚甘甜 · 橙皮芳香 · 烈度饱满',
      serveStyleZh: '古典杯 · 大冰块 · 顺滑搅匀 · 拧喷橙皮油',
      glassId: 'rocks',
      method: 'stir',
      carbonated: false,
      ice: 'large_cube',
      acceptedIce: ['large_cube', 'cube'],
      garnishes: ['orange_peel'],
      optionalGarnishes: [],
      saltRim: false,
      ingredients: [
        { id: 'gin', amountMl: 30 },
        { id: 'campari', amountMl: 30 },
        { id: 'sweet_vermouth', amountMl: 30 }
      ],
      targetTotalMl: 90,
      originStory: '1919 年意大利佛罗伦萨的 Caffè Casoni，卡米洛·尼格罗尼伯爵（Count Camillo Negroni）请调酒师福斯科·斯卡塞利将他常喝的「美式咖啡鸡尾酒（Americano）」中的苏打水换成更有力度的金酒，并改饰橙皮，成就了传世红宝石经典。',
      bartenderTip: '恪守严格的 **1:1:1 黄金等比**（金酒 30ml、金巴利 30ml、甜味美思 30ml）。全酒体配方必须通过「搅拌 (Stir)」静静降温稀释，才能呈现清透如宝石的丝滑质感；搭配「大冰块」与「橙皮」释放迷人苦甜尾韵。'
    },
    {
      id: 'old_fashioned',
      nameZh: '古典',
      nameEn: 'Old Fashioned',
      ibaCategory: 'IBA 难以忘怀 (The Unforgettables)',
      subtitle: '回归鸡尾酒百年原点：烈酒、糖、水与苦精',
      flavorProfile: '烤橡木香草 · 柔和焦糖甜 · 芳香辛辣苦韵 · 醇厚悠长',
      serveStyleZh: '古典杯 · 大冰块 · 慢搅融水 · 橙皮（可缀樱桃）',
      glassId: 'rocks',
      method: 'stir',
      carbonated: false,
      ice: 'large_cube',
      acceptedIce: ['large_cube', 'cube'],
      garnishes: ['orange_peel'],
      optionalGarnishes: ['cherry'],
      saltRim: false,
      ingredients: [
        { id: 'bourbon', amountMl: 50 },
        { id: 'simple_syrup', amountMl: 10 },
        { id: 'angostura_bitters', amountMl: 5 }
      ],
      targetTotalMl: 65,
      originStory: '1806 年美国报刊首次将「Cocktail」定义为烈酒、糖、水与苦精的组合。19 世纪末花哨调酒兴起后，讲究的老派酒客仍向吧台点一杯「老派做法（Old-Fashioned）」威士忌鸡尾酒，这座鸡尾酒世界的基石由此定名。',
      bartenderTip: '波本威士忌是当之无愧的主角，「安格斯图拉苦精 (Angostura Bitters)」流速缓慢，精准倒入 5ml 即可点亮香料层次。放入「大冰块」耐心搅拌（Stir）令糖浆与威士忌丝滑融合，最后以「橙皮」定香（亦可选配一颗樱桃）。'
    },
    {
      id: 'margarita',
      nameZh: '玛格丽特',
      nameEn: 'Margarita',
      ibaCategory: 'IBA 当代经典 (Contemporary Classics)',
      subtitle: '杯沿一圈海盐霜，映衬龙舌兰与青柠的炽烈酸爽',
      flavorProfile: '凌厉青柠酸 · 甜橙果香 · 龙舌兰辛烈 · 咸鲜提味',
      serveStyleZh: '鸡尾酒杯（碟形杯）· 杯口盐边 · 摇和滤冰纯饮（无冰）',
      glassId: 'coupe',
      method: 'shake',
      carbonated: false,
      ice: 'none',
      acceptedIce: ['none'],
      garnishes: [],
      optionalGarnishes: ['lime'],
      saltRim: true,
      ingredients: [
        { id: 'tequila', amountMl: 50 },
        { id: 'cointreau', amountMl: 20 },
        { id: 'lime_juice', amountMl: 15 }
      ],
      targetTotalMl: 85,
      originStory: '20 世纪 30 至 40 年代诞生于墨西哥与美墨边境，脱胎于经典「黛西（Daisy，西班牙语恰为 Margarita）」酒系——以龙舌兰替代白兰地、辅以君度橙酒与鲜青柠汁，迅速成为拉丁美洲最具传奇色彩的鸡尾酒。',
      bartenderTip: '配方含鲜榨青柠汁，必须使用「摇和 (Shake)」让酸度、君度与龙舌兰充分乳化并极速冰镇，随后滤冰纯饮于「无冰」的「鸡尾酒杯/碟形杯 (Coupe)」中。**千万记得为杯口抹上「盐边 (Salt Rim)」**，那一缕海盐能奇迹般放大果香、柔化酒精刺激！'
    },
    {
      id: 'cuba_libre',
      nameZh: '自由古巴',
      nameEn: 'Cuba Libre',
      ibaCategory: 'IBA 当代经典 (Contemporary Classics)',
      subtitle: '不止是朗姆配可乐，那一抹鲜青柠才是灵魂所在',
      flavorProfile: '焦糖香料气泡 · 清润蔗香 · 明亮微酸收口',
      serveStyleZh: '高球杯 · 满杯方冰 · 轻搅融合 · 青柠角装饰',
      glassId: 'highball',
      method: 'stir',
      carbonated: true,
      ice: 'cube',
      acceptedIce: ['cube', 'large_cube'],
      garnishes: ['lime'],
      optionalGarnishes: [],
      saltRim: false,
      ingredients: [
        { id: 'white_rum', amountMl: 50 },
        { id: 'cola', amountMl: 120 },
        { id: 'lime_juice', amountMl: 10 }
      ],
      targetTotalMl: 180,
      originStory: '约 1900 年诞生于古巴哈瓦那。当时瓶装可乐初入古巴，一位酒客在酒吧中将当地白朗姆酒、可乐与鲜榨青柠调合，高举酒杯致敬古巴独立口号「Por Cuba Libre（为了自由古巴）」，这杯满载欢欣的长饮自此流传至今。',
      bartenderTip: '区分「自由古巴」与普通「朗姆可乐」的关键正是 **10ml 鲜青柠汁** 与「青柠角」——爽利果酸能瞬间切开可乐的甜腻，托出白朗姆的细腻蔗香。含碳酸可乐务必使用「搅拌 (Stir)」轻混，切忌摇和。'
    },
    {
      id: 'manhattan',
      nameZh: '曼哈顿',
      nameEn: 'Manhattan',
      ibaCategory: 'IBA 难以忘怀 (The Unforgettables)',
      subtitle: '鸡尾酒之后，纽约午夜琥珀色的深沉诗行',
      flavorProfile: '醇烈威士忌 · 红味美思草本甘润 · 苦精辛香尾韵',
      serveStyleZh: '鸡尾酒杯（碟形杯）· 搅匀滤冰纯饮（无冰）· 马拉斯奇诺樱桃',
      glassId: 'coupe',
      method: 'stir',
      carbonated: false,
      ice: 'none',
      acceptedIce: ['none'],
      garnishes: ['cherry'],
      optionalGarnishes: [],
      saltRim: false,
      ingredients: [
        { id: 'bourbon', amountMl: 50 },
        { id: 'sweet_vermouth', amountMl: 20 },
        { id: 'angostura_bitters', amountMl: 5 }
      ],
      targetTotalMl: 75,
      originStory: '19 世纪 70 年代末诞生于美国纽约曼哈顿俱乐部（Manhattan Club），是最早把威士忌与意式甜味美思、芳香苦精联姻的经典杰作。它以华丽深邃的红琥珀酒色与刚柔并济的风味，与马天尼并称经典双璧，被誉为「鸡尾酒之后」。',
      bartenderTip: '全酒液结构切忌摇和（摇晃会破坏澄清质感并打入杂泡），应当通过「搅拌 (Stir)」丝滑混合后滤冰倒入「无冰」的「鸡尾酒杯/碟形杯 (Coupe)」，最后沉入一颗深红「樱桃 (Cherry)」点缀午夜芳华。'
    },
    {
      id: 'daiquiri',
      nameZh: '代基里',
      nameEn: 'Daiquiri',
      ibaCategory: 'IBA 难以忘怀 (The Unforgettables)',
      subtitle: '极简三元素的终极试金石，检验调酒师的平衡修为',
      flavorProfile: '凌厉鲜酸 · 丝滑清甜 · 纯净朗姆酒韵 · 冰润俐落',
      serveStyleZh: '鸡尾酒杯（碟形杯）· 强力摇匀滤冰纯饮（无冰）· 青柠装饰',
      glassId: 'coupe',
      method: 'shake',
      carbonated: false,
      ice: 'none',
      acceptedIce: ['none'],
      garnishes: ['lime'],
      optionalGarnishes: [],
      saltRim: false,
      ingredients: [
        { id: 'white_rum', amountMl: 60 },
        { id: 'lime_juice', amountMl: 20 },
        { id: 'simple_syrup', amountMl: 15 }
      ],
      targetTotalMl: 95,
      originStory: '1898 年由美国采矿工程师詹宁斯·考克斯（Jennings Cox）在古巴圣地亚哥附近的铁矿村 Daiquirí 创制。彼时他家中金酒告罄，便以白朗姆、鲜青柠与糖调制待客，后来经由美国海军军官传入华盛顿俱乐部，跻身世界最伟大的酸酒传奇。',
      bartenderTip: '仅凭「白朗姆 60ml、青柠汁 20ml、糖浆 15ml」三味原料构筑精准的烈、酸、甜黄金三角。务必强劲「摇和 (Shake)」让果汁与糖浆乳化交融，滤冰纯饮于「无冰」的「碟形杯 (Coupe)」中，饰以「青柠角」即可绽放惊艳锋芒。'
    }
  ];

  var RECIPES_BY_ID = {};
  for (var i = 0; i < RECIPES.length; i++) {
    RECIPES_BY_ID[RECIPES[i].id] = RECIPES[i];
  }

  var CORE_RECIPE_IDS = [
    'gin_tonic',
    'mojito',
    'negroni',
    'old_fashioned',
    'margarita',
    'cuba_libre'
  ];

  // =========================================================================
  // 6. PATRONS (8 位性格鲜明的深夜爵士酒吧常客)
  // =========================================================================
  var PATRONS = [
    {
      id: 'lin_sax',
      nameZh: '林克',
      titleZh: '驻场萨克斯手',
      avatarKey: 'lin_sax',
      favoriteRecipeId: 'gin_tonic',
      moodTag: '刚吹完一段午夜蓝调独奏',
      orderDialogues: {
        gin_tonic: '刚从台上下来，铜管还发着烫。来一杯「金汤力」吧——记住，我要的是带奎宁微苦的真汤力水，加上冰块和青柠，别拿苏打水糊弄我的耳朵和舌头。',
        fallback: function(recipe) {
          return '今晚的节拍慢了半拍，我想换个调子。调酒师，照标准帮我来一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」吧，要像即兴独奏一样利落。';
        }
      },
      reactions: {
        S: '绝了！这股清冽的节奏感简直像 Miles Davis 的一记高音——小费收好，下首曲子献给吧台！',
        A: '漂亮的切分音，香气和收尾都踩在拍子上，喝完这杯我还能再吹三首安可。',
        B: '还算顺耳，只是尾韵稍微抢了半拍，不过深夜里有这一杯已经很舒坦了。',
        C: '唔……这杯有点走音啊朋友，比例和细节好像没对上节拍器，下次得稳住手。',
        D: '咳咳！这简直是萨克斯哨片劈叉的灾难现场……调酒师，咱俩还是先翻翻谱子吧。'
      }
    },
    {
      id: 'detective_chen',
      nameZh: '陈探长',
      titleZh: '夜班私家侦探',
      avatarKey: 'detective_chen',
      favoriteRecipeId: 'old_fashioned',
      moodTag: '风衣肩头还带着雨夜潮气',
      orderDialogues: {
        old_fashioned: '雨下了整夜，案卷也翻到了底。老规矩，一杯「古典（Old Fashioned）」——波本威士忌、一点糖浆、几滴安格斯图拉苦精，配大冰块和橙皮，别玩花哨把戏。',
        fallback: function(recipe) {
          return '今晚线索太杂，我需要一杯诚实的酒来醒醒脑子。来一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」，细节可逃不过我的眼睛。';
        }
      },
      reactions: {
        S: '完美无瑕，没有任何破绽。这杯酒比我经手过的所有证词都要诚实——给你的报酬。',
        A: '干得漂亮，老派又稳妥。喝下这一口，城西那桩悬案好像都有眉目了。',
        B: '证据链基本成立，风味过关，但还有一两处小细节可以推敲得更利落。',
        C: '这杯酒的作案手法太粗糙了，配比和冰饰都留了明显的马脚啊，调酒师。',
        D: '嫌疑人抓到了——就是你手里的酒瓶！这杯喝下去我明天得先查查自己的胃。'
      }
    },
    {
      id: 'writer_su',
      nameZh: '苏晚',
      titleZh: '深夜小说家',
      avatarKey: 'writer_su',
      favoriteRecipeId: 'negroni',
      moodTag: '钢笔停在第十七章的句号前',
      orderDialogues: {
        negroni: '主人公总算在佛罗伦萨的雨里重逢了，可我卡在了最后一句对白。给我一杯「尼格罗尼」吧——1:1:1 的苦与甜，大冰块和橙皮，帮我找回一点锋利的诗意。',
        fallback: function(recipe) {
          return '今晚的灵感像霓虹倒影一样捉摸不定。调酒师，请用一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」帮我写完这一页吧。';
        }
      },
      reactions: {
        S: '天啊，这简直是液态的十四行诗——苦甜交缠得恰到好处，我今晚的结局有着落了！',
        A: '文笔很稳的一杯酒，起承转合都令人回味，谢谢你款待我的灵感。',
        B: '像一篇不错的短篇草稿，神韵到了，只是收尾还可以再润色几分。',
        C: '呃……这杯喝起来像删改过度的错版校样，结构松散，风味都串行了。',
        D: '如果我的小说写得像这杯酒一样失控，编辑大概会当场把稿纸退回我脸上……'
      }
    },
    {
      id: 'singer_vivian',
      nameZh: '薇薇安',
      titleZh: '爵士驻唱歌手',
      avatarKey: 'singer_vivian',
      favoriteRecipeId: 'margarita',
      moodTag: '丝绒长裙上还留着聚光灯余温',
      orderDialogues: {
        margarita: '亲爱的，今晚的掌声真热烈，但我现在只想喝点带锋芒的。来一杯摇得冰凉透彻的「玛格丽特」——碟形杯、龙舌兰、君度、青柠汁，千万别忘了那一圈性感的盐边哦。',
        fallback: function(recipe) {
          return '刚卸下麦克风，嗓子正等着一点迷人的夜色来犒劳。亲爱的，帮我调一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」吧。';
        }
      },
      reactions: {
        S: '哦，太迷人了！从杯口到余韵都像聚光灯一样闪耀——这杯值得全场起立鼓掌！',
        A: '优雅、精准、很有魅力，不愧是我最信任的深夜吧台。',
        B: '整体挺讨喜的，就是离惊艳还差了那么一点星光，下次再精致些哦。',
        C: '甜心，这杯状态不太在线呀，像忘了开嗓就直接登台一样有点勉强。',
        D: '哎呀！这杯差点把我唱了一整晚的好心情直接送走……咱们重新排练一下吧？'
      }
    },
    {
      id: 'architect_zhou',
      nameZh: '周屿',
      titleZh: '失眠建筑师',
      avatarKey: 'architect_zhou',
      favoriteRecipeId: 'manhattan',
      moodTag: '袖口沾着一点铅笔灰与图纸折痕',
      orderDialogues: {
        manhattan: '刚改完摩天楼的立面比例，眼里全是线条和几何。给我一杯「曼哈顿」吧——威士忌、甜味美思、几滴苦精，顺滑搅匀后滤冰倒入碟形杯，沉一颗樱桃，让我看看什么叫黄金结构。',
        fallback: function(recipe) {
          return '画了一整晚严谨的图纸，现在只想检验另一门比例艺术。来一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」，请务必精确。';
        }
      },
      reactions: {
        S: '无懈可击的黄金分割！每一毫升的受力与平衡都精准如结构图，大师级手艺。',
        A: '比例很克制，质感清澈利落，完全符合我对经典建筑与经典鸡尾酒的审美。',
        B: '主体框架立得住，不过局部公差稍微大了一点，还能再收紧些。',
        C: '这杯的荷载完全失衡了……原料和工艺都偏离了蓝图，差点就要塌房啦。',
        D: '违章建筑级翻车！调酒师，动工之前强烈建议先翻开你的配方手册核对尺寸。'
      }
    },
    {
      id: 'sailor_alang',
      nameZh: '阿浪',
      titleZh: '远洋水手',
      avatarKey: 'sailor_alang',
      favoriteRecipeId: 'mojito',
      moodTag: '刚从太平洋夜航靠岸的船员',
      orderDialogues: {
        mojito: '在海上漂了两个月，进门就馋那股加勒比的鲜劲儿！快给我整一杯「莫吉托」——白朗姆、青柠汁、糖浆、苏打水，塞满碎冰和香喷喷的薄荷叶，爽快！',
        fallback: function(recipe) {
          return '刚下甲板脚还有点晃，陆地上的第一杯可不能马虎！老板，来一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」解解馋！';
        }
      },
      reactions: {
        S: '哈！就是这股哈瓦那海风的劲儿！冰爽痛快，比顺风满帆还舒坦，赏你的小费！',
        A: '够味、够凉、够地道！喝完这杯我感觉自己能一口气把锚再拉起来。',
        B: '还行，解渴是挺解渴，就是浪头稍微平了点，离满分还差两海里。',
        C: '喂喂，这杯喝着像是罗盘进了水，方向全偏了呀！下回稳着点掌舵！',
        D: '呸呸！这味道比风暴天灌进嘴里的咸海水还刺激，老板你可别把船开触礁了！'
      }
    },
    {
      id: 'watchmaker_gu',
      nameZh: '顾师傅',
      titleZh: '古董修表匠',
      avatarKey: 'watchmaker_gu',
      favoriteRecipeId: 'daiquiri',
      moodTag: '刚校准完一枚 1920 年代怀表',
      orderDialogues: {
        daiquiri: '越简单的机芯，越考验匠人手艺。酒也一样——给我摇一杯「代基里」吧：白朗姆、青柠汁、糖浆，滤冰纯饮进碟形杯，饰一片青柠。我要听听它酸甜咬合的声音。',
        fallback: function(recipe) {
          return '修了一晚上的细小齿轮，眼睛累了，舌头却很清醒。请为我精准调制一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」。';
        }
      },
      reactions: {
        S: '分秒不差！酸、甜、烈像瑞士擒纵机构般严丝合缝，真是令人肃然起敬的手艺。',
        A: '调校得很准，清透利落，只差一丝一毫便臻于化境，相当难得。',
        B: '走时基本准确，但细品之下每日误差略大了些，比例还可以更细腻。',
        C: '齿轮卡顿了，年轻人。不是原料没配齐，就是冰与手法失了分寸。',
        D: '哎哟，这枚机芯彻底停摆了……别急，翻开配方手册，慢慢把发条重新上好。'
      }
    },
    {
      id: 'miss_lin',
      nameZh: '林小姐',
      titleZh: '午夜电台主播',
      avatarKey: 'miss_lin',
      favoriteRecipeId: 'cuba_libre',
      moodTag: '刚关掉零点情感专线的播音灯',
      orderDialogues: {
        cuba_libre: '听了一整晚城市里的心事，现在轮到我悄悄喘口气啦。给我一杯「自由古巴」吧——白朗姆配冰爽可乐，一定记得加青柠汁和青柠角，那一点酸爽才最治愈。',
        fallback: function(recipe) {
          return '零点后的电台频率归于安静，现在是我的下班时刻。调酒师，点播一杯「' + recipe.nameZh + '（' + recipe.nameEn + '）」送给我吧。';
        }
      },
      reactions: {
        S: '哇，信号满格！这杯简直治愈了整个深夜的疲惫，明天节目里我一定要悄悄夸你的吧台！',
        A: '温柔又恰到好处，像午夜收音机里刚好放到最爱的那首老歌。',
        B: '味道还不错，偶尔有一点点电流杂音，但依然是很温暖的夜宵陪伴。',
        C: '嗯……好像稍微串台了呢，配方或者装饰有点对不上号，下次记得调准频率哦。',
        D: '滋啦——信号中断！这杯喝得我差点当场失声，调酒师快抢修一下吧台吧！'
      }
    }
  ];

  var PATRONS_BY_ID = {};
  var PATRON_BY_FAVORITE = {};
  for (var pIdx = 0; pIdx < PATRONS.length; pIdx++) {
    var patronItem = PATRONS[pIdx];
    PATRONS_BY_ID[patronItem.id] = patronItem;
    if (patronItem.favoriteRecipeId) {
      PATRON_BY_FAVORITE[patronItem.favoriteRecipeId] = patronItem;
    }
  }

  // =========================================================================
  // 7. ORDER BUILDER & QUEUE GENERATOR
  // =========================================================================
  function shuffleCopy(list) {
    var arr = list.slice();
    for (var idx = arr.length - 1; idx > 0; idx--) {
      var rand = Math.floor(Math.random() * (idx + 1));
      var tmp = arr[idx];
      arr[idx] = arr[rand];
      arr[rand] = tmp;
    }
    return arr;
  }

  function buildOrder(patron, recipe) {
    var chosenRecipe = typeof recipe === 'string' ? RECIPES_BY_ID[recipe] : recipe;
    var chosenPatron = typeof patron === 'string' ? PATRONS_BY_ID[patron] : patron;

    if (!chosenRecipe) {
      chosenRecipe = RECIPES[0];
    }
    if (!chosenPatron) {
      chosenPatron = PATRON_BY_FAVORITE[chosenRecipe.id] || PATRONS[0];
    }

    var dialogue = '';
    if (chosenPatron.orderDialogues) {
      if (typeof chosenPatron.orderDialogues[chosenRecipe.id] === 'string') {
        dialogue = chosenPatron.orderDialogues[chosenRecipe.id];
      } else if (typeof chosenPatron.orderDialogues.fallback === 'function') {
        dialogue = chosenPatron.orderDialogues.fallback(chosenRecipe);
      }
    }
    if (!dialogue) {
      dialogue = '晚上好，调酒师。请帮我来一杯「' + chosenRecipe.nameZh + '（' + chosenRecipe.nameEn + '）」。';
    }

    return {
      patron: chosenPatron,
      recipe: chosenRecipe,
      dialogue: dialogue
    };
  }

  /**
   * Build a shuffled order queue of `count` orders.
   * Guarantees:
   * - First 6 orders cover all 6 core classics (gin_tonic, mojito, negroni,
   *   old_fashioned, margarita, cuba_libre) in shuffled order, paired with
   *   their signature patrons.
   * - Orders 7-8 introduce the remaining 2 IBA classics (manhattan, daiquiri)
   *   with their signature patrons, so every player experiences all 8 classics.
   * - Subsequent orders seamlessly cycle shuffled rounds of all 8 classics
   *   without immediate back-to-back duplicate recipes or patrons.
   */
  function createOrderQueue(count) {
    var total = typeof count === 'number' && !isNaN(count) ? Math.max(0, Math.floor(count)) : 16;
    if (total === 0) {
      return [];
    }

    var queue = [];
    var allRecipeIds = [];
    for (var rIdx = 0; rIdx < RECIPES.length; rIdx++) {
      allRecipeIds.push(RECIPES[rIdx].id);
    }

    // Batch 1: Shuffled 6 core cocktails with signature patrons
    var coreBatch = shuffleCopy(CORE_RECIPE_IDS);
    for (var cIdx = 0; cIdx < coreBatch.length && queue.length < total; cIdx++) {
      var coreId = coreBatch[cIdx];
      var coreRecipe = RECIPES_BY_ID[coreId];
      var corePatron = PATRON_BY_FAVORITE[coreId] || PATRONS[cIdx % PATRONS.length];
      queue.push(buildOrder(corePatron, coreRecipe));
    }

    // Batch 2: Remaining classics (manhattan, daiquiri) with signature patrons
    var extraIds = [];
    for (var aIdx = 0; aIdx < allRecipeIds.length; aIdx++) {
      if (CORE_RECIPE_IDS.indexOf(allRecipeIds[aIdx]) === -1) {
        extraIds.push(allRecipeIds[aIdx]);
      }
    }
    var extraBatch = shuffleCopy(extraIds);
    for (var eIdx = 0; eIdx < extraBatch.length && queue.length < total; eIdx++) {
      var extraId = extraBatch[eIdx];
      var extraRecipe = RECIPES_BY_ID[extraId];
      var extraPatron = PATRON_BY_FAVORITE[extraId] || PATRONS[eIdx % PATRONS.length];
      queue.push(buildOrder(extraPatron, extraRecipe));
    }

    // Subsequent batches: Seamless shuffled cycles of all 8 classics
    while (queue.length < total) {
      var roundRecipes = shuffleCopy(allRecipeIds);
      var prevOrder = queue[queue.length - 1];
      if (prevOrder && roundRecipes.length > 1 && roundRecipes[0] === prevOrder.recipe.id) {
        var swapIdx = 1 + Math.floor(Math.random() * (roundRecipes.length - 1));
        var swapTmp = roundRecipes[0];
        roundRecipes[0] = roundRecipes[swapIdx];
        roundRecipes[swapIdx] = swapTmp;
      }

      var roundPatrons = shuffleCopy(PATRONS);
      for (var nIdx = 0; nIdx < roundRecipes.length && queue.length < total; nIdx++) {
        var nextRecipe = RECIPES_BY_ID[roundRecipes[nIdx]];
        var lastPatronId = queue.length > 0 ? queue[queue.length - 1].patron.id : null;
        var sigPatron = PATRON_BY_FAVORITE[nextRecipe.id];
        var nextPatron = null;

        // Mix signature appearances with fresh guest pairings
        if (sigPatron && sigPatron.id !== lastPatronId && Math.random() < 0.45) {
          nextPatron = sigPatron;
        } else {
          for (var k = 0; k < roundPatrons.length; k++) {
            var candidate = roundPatrons[(nIdx + k) % roundPatrons.length];
            if (candidate.id !== lastPatronId) {
              nextPatron = candidate;
              break;
            }
          }
        }
        if (!nextPatron) {
          nextPatron = PATRONS[0];
        }
        queue.push(buildOrder(nextPatron, nextRecipe));
      }
    }

    return queue;
  }

  // =========================================================================
  // EXPORTS ON window.MB
  // =========================================================================
  MB.GLASSES = GLASSES;
  MB.GLASS_ORDER = GLASS_ORDER;
  MB.INGREDIENTS = INGREDIENTS;
  MB.INGREDIENT_ORDER = INGREDIENT_ORDER;
  MB.ICE_TYPES = ICE_TYPES;
  MB.ICE_ORDER = ICE_ORDER;
  MB.GARNISHES = GARNISHES;
  MB.GARNISH_ORDER = GARNISH_ORDER;
  MB.RECIPES = RECIPES;
  MB.RECIPES_BY_ID = RECIPES_BY_ID;
  MB.CORE_RECIPE_IDS = CORE_RECIPE_IDS;
  MB.PATRONS = PATRONS;
  MB.PATRONS_BY_ID = PATRONS_BY_ID;
  MB.buildOrder = buildOrder;
  MB.createOrderQueue = createOrderQueue;
})(window.MB = window.MB || {});
