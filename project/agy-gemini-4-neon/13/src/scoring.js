(function (MB) {
  'use strict';

  var PRESENT_THRESHOLD_ML = 1.5;

  var FALLBACK_INGREDIENTS = {
    gin: { nameZh: '金酒', isSpirit: true, carbonated: false },
    tonic_water: { nameZh: '汤力水', isSpirit: false, carbonated: true },
    soda_water: { nameZh: '苏打水', isSpirit: false, carbonated: true },
    white_rum: { nameZh: '白朗姆酒', isSpirit: true, carbonated: false },
    rum: { nameZh: '朗姆酒', isSpirit: true, carbonated: false },
    dark_rum: { nameZh: '黑朗姆酒', isSpirit: true, carbonated: false },
    gold_rum: { nameZh: '金朗姆酒', isSpirit: true, carbonated: false },
    bourbon: { nameZh: '波本威士忌', isSpirit: true, carbonated: false },
    rye_whiskey: { nameZh: '黑麦威士忌', isSpirit: true, carbonated: false },
    whiskey: { nameZh: '威士忌', isSpirit: true, carbonated: false },
    tequila: { nameZh: '龙舌兰', isSpirit: true, carbonated: false },
    vodka: { nameZh: '伏特加', isSpirit: true, carbonated: false },
    triple_sec: { nameZh: '君度橙酒', isSpirit: true, carbonated: false },
    cointreau: { nameZh: '君度橙酒', isSpirit: true, carbonated: false },
    campari: { nameZh: '金巴利', isSpirit: true, carbonated: false },
    sweet_vermouth: { nameZh: '甜味美思', isSpirit: true, carbonated: false },
    dry_vermouth: { nameZh: '干味美思', isSpirit: true, carbonated: false },
    coffee_liqueur: { nameZh: '咖啡利口酒', isSpirit: true, carbonated: false },
    aperol: { nameZh: '阿佩罗', isSpirit: true, carbonated: false },
    lime_juice: { nameZh: '青柠汁', isSpirit: false, carbonated: false },
    lemon_juice: { nameZh: '柠檬汁', isSpirit: false, carbonated: false },
    simple_syrup: { nameZh: '糖浆', isSpirit: false, carbonated: false },
    sugar_syrup: { nameZh: '糖浆', isSpirit: false, carbonated: false },
    angostura_bitters: { nameZh: '安格斯图拉苦精', isSpirit: false, carbonated: false },
    bitters: { nameZh: '苦精', isSpirit: false, carbonated: false },
    cola: { nameZh: '可乐', isSpirit: false, carbonated: true },
    ginger_beer: { nameZh: '姜汁啤酒', isSpirit: false, carbonated: true },
    prosecco: { nameZh: '普罗塞克起泡酒', isSpirit: true, carbonated: true },
    cranberry_juice: { nameZh: '蔓越莓汁', isSpirit: false, carbonated: false },
    orange_juice: { nameZh: '橙汁', isSpirit: false, carbonated: false },
    grenadine: { nameZh: '红石榴糖浆', isSpirit: false, carbonated: false }
  };

  var FALLBACK_ICE_TYPES = {
    none: { nameZh: '不加冰（净饮）' },
    cube: { nameZh: '标准方冰' },
    large_cube: { nameZh: '手凿大冰块' },
    crushed: { nameZh: '碎冰' }
  };

  var FALLBACK_GARNISHES = {
    lime: { nameZh: '青柠角' },
    lime_wedge: { nameZh: '青柠角' },
    lime_wheel: { nameZh: '青柠片' },
    mint: { nameZh: '薄荷叶' },
    mint_sprig: { nameZh: '薄荷枝' },
    orange_peel: { nameZh: '橙皮卷' },
    orange_twist: { nameZh: '橙皮卷' },
    lemon_peel: { nameZh: '柠檬皮' },
    cherry: { nameZh: '酒渍樱桃' },
    maraschino_cherry: { nameZh: '马拉斯奇诺樱桃' },
    olive: { nameZh: '橄榄' },
    salt_rim: { nameZh: '盐边' }
  };

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function pushUnique(arr, text) {
    if (text && arr.indexOf(text) === -1) {
      arr.push(text);
    }
  }

  function lookupItem(collection, id) {
    if (!collection || !id) {
      return null;
    }
    if (Array.isArray(collection)) {
      for (var i = 0; i < collection.length; i++) {
        if (collection[i] && collection[i].id === id) {
          return collection[i];
        }
      }
      return null;
    }
    if (typeof collection === 'object' && Object.prototype.hasOwnProperty.call(collection, id)) {
      return collection[id];
    }
    return null;
  }

  function extractDisplayName(item, fallbackObj, id) {
    if (item) {
      if (typeof item === 'string') {
        return item;
      }
      var label = item.nameZh || item.name_zh || item.zh || item.label || item.name;
      if (label) {
        return label;
      }
    }
    if (fallbackObj && fallbackObj.nameZh) {
      return fallbackObj.nameZh;
    }
    return String(id || '未知材料');
  }

  function getIngredientName(id) {
    var item = lookupItem(MB.INGREDIENTS, id);
    return extractDisplayName(item, FALLBACK_INGREDIENTS[id], id);
  }

  function isSpiritIngredient(id) {
    var item = lookupItem(MB.INGREDIENTS, id);
    if (item && typeof item === 'object') {
      if (typeof item.category === 'string') {
        var cat = item.category.toLowerCase();
        if (cat === 'spirit' || cat === 'liqueur' || cat === 'base' || cat === 'liquor') {
          return true;
        }
        if (cat === 'mixer' || cat === 'juice' || cat === 'syrup' || cat === 'bitters' || cat === 'soda') {
          return false;
        }
      }
      if (typeof item.abv === 'number') {
        return item.abv >= 15;
      }
    }
    return Boolean(FALLBACK_INGREDIENTS[id] && FALLBACK_INGREDIENTS[id].isSpirit);
  }

  function isCarbonatedIngredient(id) {
    var item = lookupItem(MB.INGREDIENTS, id);
    if (item && typeof item === 'object' && typeof item.carbonated === 'boolean') {
      return item.carbonated;
    }
    return Boolean(FALLBACK_INGREDIENTS[id] && FALLBACK_INGREDIENTS[id].carbonated);
  }

  function getIceName(id) {
    var item = lookupItem(MB.ICE_TYPES, id);
    return extractDisplayName(item, FALLBACK_ICE_TYPES[id], id);
  }

  function getGarnishName(id) {
    var item = lookupItem(MB.GARNISHES, id);
    return extractDisplayName(item, FALLBACK_GARNISHES[id], id);
  }

  function getRecipeName(recipe) {
    if (!recipe) {
      return '这杯鸡尾酒';
    }
    return recipe.nameZh || recipe.name_zh || recipe.name || recipe.id || '这杯鸡尾酒';
  }

  function normalizeRecipeIngredients(recipe) {
    var result = [];
    if (!recipe || !recipe.ingredients) {
      return result;
    }
    var src = recipe.ingredients;
    if (Array.isArray(src)) {
      for (var i = 0; i < src.length; i++) {
        var entry = src[i];
        if (!entry) {
          continue;
        }
        var ingId = entry.id || entry.ingredientId;
        var amount = Number(
          entry.amountMl !== undefined ? entry.amountMl :
          entry.ml !== undefined ? entry.ml :
          entry.amount !== undefined ? entry.amount :
          entry.targetMl !== undefined ? entry.targetMl :
          entry.volumeMl
        );
        if (ingId && !isNaN(amount) && amount > 0) {
          result.push({ id: ingId, targetMl: amount });
        }
      }
    } else if (typeof src === 'object') {
      var keys = Object.keys(src);
      for (var j = 0; j < keys.length; j++) {
        var key = keys[j];
        var val = src[key];
        var ml = typeof val === 'object' && val !== null
          ? Number(val.amountMl !== undefined ? val.amountMl : (val.ml !== undefined ? val.ml : val.amount))
          : Number(val);
        if (!isNaN(ml) && ml > 0) {
          result.push({ id: key, targetMl: ml });
        }
      }
    }
    return result;
  }

  function normalizePours(drinkState) {
    var clean = {};
    var sum = 0;
    var rawPours = (drinkState && drinkState.pours && typeof drinkState.pours === 'object')
      ? drinkState.pours
      : {};
    var keys = Object.keys(rawPours);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      var ml = Number(rawPours[id]);
      if (!isNaN(ml) && ml > 0) {
        clean[id] = ml;
        sum += ml;
      }
    }
    var totalVolumeMl = (drinkState && typeof drinkState.totalVolumeMl === 'number' && !isNaN(drinkState.totalVolumeMl))
      ? Math.max(0, drinkState.totalVolumeMl)
      : sum;
    return {
      pours: clean,
      poursSum: sum,
      totalVolumeMl: totalVolumeMl
    };
  }

  /**
   * Smooth bartender-tolerance accuracy curve in [0, 1].
   * - Within 6% error: full 1.0
   * - 6% to tolerance (12%): gentle taper to 0.95 (near-full marks)
   * - Beyond tolerance up to maxErr: smooth power decay to 0
   */
  function toleranceScoreFactor(err, tolerance, maxErr) {
    if (err <= 0.06) {
      return 1.0;
    }
    if (err <= tolerance) {
      var innerT = (err - 0.06) / Math.max(0.001, tolerance - 0.06);
      return 1.0 - 0.05 * innerT;
    }
    if (err >= maxErr) {
      return 0.0;
    }
    var t = (err - tolerance) / Math.max(0.001, maxErr - tolerance);
    return 0.95 * Math.pow(1 - t, 1.35);
  }

  function getPresentThreshold(targetMl) {
    if (typeof targetMl === 'number' && targetMl > 0 && targetMl < PRESENT_THRESHOLD_ML) {
      return Math.max(0.4, targetMl * 0.5);
    }
    return PRESENT_THRESHOLD_ML;
  }

  function computeGradeTier(totalScore, patron) {
    var grade;
    var stars;
    var minTip;
    var maxTip;
    var tierMinScore;
    var tierMaxScore;

    if (totalScore >= 92) {
      grade = 'S';
      stars = 5;
      minTip = 20;
      maxTip = 28;
      tierMinScore = 92;
      tierMaxScore = 100;
    } else if (totalScore >= 80) {
      grade = 'A';
      stars = totalScore >= 85 ? 4.5 : 4;
      minTip = 14;
      maxTip = 19;
      tierMinScore = 80;
      tierMaxScore = 91;
    } else if (totalScore >= 65) {
      grade = 'B';
      stars = totalScore >= 72 ? 3.5 : 3;
      minTip = 8;
      maxTip = 13;
      tierMinScore = 65;
      tierMaxScore = 79;
    } else if (totalScore >= 45) {
      grade = 'C';
      stars = 2;
      minTip = 3;
      maxTip = 7;
      tierMinScore = 45;
      tierMaxScore = 64;
    } else {
      grade = 'D';
      stars = 1;
      minTip = 0;
      maxTip = 2;
      tierMinScore = 0;
      tierMaxScore = 44;
    }

    var progress = tierMaxScore > tierMinScore
      ? clamp((totalScore - tierMinScore) / (tierMaxScore - tierMinScore), 0, 1)
      : 1;
    var rawTip = minTip + progress * (maxTip - minTip);

    if (patron && typeof patron.tipMultiplier === 'number' && !isNaN(patron.tipMultiplier)) {
      rawTip = rawTip * patron.tipMultiplier;
    } else if (patron && typeof patron.generosity === 'number' && !isNaN(patron.generosity)) {
      rawTip = rawTip + patron.generosity;
    }

    var tipAmount = Math.round(clamp(rawTip, minTip, maxTip));
    if (totalScore < 15) {
      tipAmount = 0;
    }

    return {
      grade: grade,
      stars: stars,
      tipAmount: tipAmount
    };
  }

  function buildHeadline(grade, totalScore, flags) {
    if (flags.ginTonicSodaBlunder) {
      return '汤力水失踪案：这杯“金酒苏打”骗不过老饕！';
    }
    if (flags.carbonatedShakenBlunder) {
      return '摇壶核爆现场：气泡全军覆没！';
    }
    if (flags.mojitoTonicBlunder) {
      return '苦味莫吉托？薄荷与奎宁的意外碰撞';
    }
    if (flags.missingSaltRimBlunder && totalScore < 88) {
      return '少了盐边的玛格丽特：差点意思';
    }
    if (flags.overflowed && totalScore < 80) {
      return '吧台水漫金山！手稳一点啊调酒师';
    }

    if (grade === 'S') {
      return totalScore >= 97
        ? '教科书级神作！深夜吧台的传奇出品'
        : '大师级水准！风味与卖相双双惊艳';
    }
    if (grade === 'A') {
      return '相当出色的调制！老饕也会点头称赞';
    }
    if (grade === 'B') {
      return '中规中矩，微醺夜色里的合格之作';
    }
    if (grade === 'C') {
      return '勉强及格，离经典标准还有一段距离';
    }
    return '暗黑特调诞生……客人陷入了沉思';
  }

  function buildGuestReaction(grade, patron, flags, recipeName) {
    var patronName = patron ? (patron.nameZh || patron.name || patron.title || '') : '';
    var guestLabel = patronName ? patronName : '客人';

    if (patron && patron.reactions && typeof patron.reactions === 'object') {
      if (typeof patron.reactions[grade] === 'string' && patron.reactions[grade]) {
        return patron.reactions[grade];
      }
      var bucket = (grade === 'S' || grade === 'A') ? 'high' : (grade === 'B' ? 'mid' : 'low');
      if (typeof patron.reactions[bucket] === 'string' && patron.reactions[bucket]) {
        return patron.reactions[bucket];
      }
      if (grade === 'S' && typeof patron.reactions.perfect === 'string') {
        return patron.reactions.perfect;
      }
      if (grade === 'A' && typeof patron.reactions.good === 'string') {
        return patron.reactions.good;
      }
      if (grade === 'B' && typeof patron.reactions.okay === 'string') {
        return patron.reactions.okay;
      }
      if ((grade === 'C' || grade === 'D') && typeof patron.reactions.bad === 'string') {
        return patron.reactions.bad;
      }
    }

    if (flags.ginTonicSodaBlunder) {
      return guestLabel + '抿了一口，挑起眉毛：“调酒师，你该不会拿苏打水糊弄我吧？汤力水的灵魂苦味呢？”';
    }
    if (flags.carbonatedShakenBlunder) {
      return guestLabel + '盯着毫无气泡的杯面叹了口气：“这杯' + recipeName + '刚才是不是在摇壶里经历了一场风暴？”';
    }
    if (flags.mojitoTonicBlunder) {
      return guestLabel + '喝了一口突然皱眉：“薄荷倒是清凉，可这股莫名其妙的苦味……你加的是汤力水？”';
    }

    if (grade === 'S') {
      return guestLabel + '轻抿一口后眼前一亮：“太绝了！这杯' + recipeName + '正是我今晚一直在寻找的味道。”说着爽快地放下了丰厚小费。';
    }
    if (grade === 'A') {
      return guestLabel + '微笑着晃了晃杯身：“手法很稳，平衡感恰到好处，今晚没白来。”';
    }
    if (grade === 'B') {
      return guestLabel + '喝了两口点了点头：“味道还算顺口，不过离我记忆里的经典' + recipeName + '还差一点火候。”';
    }
    if (grade === 'C') {
      return guestLabel + '犹豫着抿了一小口，礼貌而不失尴尬地放下杯子：“嗯……很有‘实验精神’的一杯酒。”';
    }
    return guestLabel + '端起杯子刚尝一口就表情凝固：“调酒师，你确定刚才没拿错瓶子吗？”';
  }

  /**
   * Evaluate a player-crafted cocktail against an IBA classic recipe.
   *
   * @param {Object} recipe     Target cocktail recipe definition
   * @param {Object} drinkState Current glass state poured/mixed/garnished by player
   * @param {Object} [patron]   Optional patron object ordering the drink
   * @returns {Object} Structured evaluation breakdown, scores, tip, and witty feedback
   */
  MB.evaluateDrink = function evaluateDrink(recipe, drinkState, patron) {
    var safeRecipe = recipe || {};
    var safeState = drinkState || {};
    var recipeId = safeRecipe.id || '';
    var recipeName = getRecipeName(safeRecipe);
    var normPours = normalizePours(safeState);
    var pours = normPours.pours;
    var totalVolumeMl = normPours.totalVolumeMl;

    // Edge case: completely empty glass (< 5ml)
    if (totalVolumeMl < 5) {
      var emptyCritique = '您端上来的是一杯‘皇帝的新酒’吗？杯子里连一滴酒都没有！';
      var emptyGuestName = patron ? (patron.nameZh || patron.name || '客人') : '客人';
      return {
        totalScore: 0,
        grade: 'D',
        stars: 1,
        tipAmount: 0,
        breakdown: {
          ingredients: { score: 0, max: 35, label: '原料准确度', notes: ['杯中空空如也，未倒入任何原料'] },
          ratios: { score: 0, max: 30, label: '配比与份量', notes: ['总酒量不足 5ml，无法评估配比'] },
          technique: { score: 0, max: 20, label: '冰块与手法', notes: ['尚未完成有效调制'] },
          garnish: { score: 0, max: 15, label: '装饰与杯饰', notes: ['巧妇难为无酒之杯'] },
          overflow: { penalty: 0, maxPenalty: 15, label: '控量溢出', notes: ['未发生溢出（因为根本没倒）'] }
        },
        highlights: [],
        critiques: [emptyCritique],
        headline: '空气特调？空杯直接上桌！',
        guestReaction: emptyGuestName + '低头盯着空空如也的酒杯，怀疑自己是不是误入了某种行为艺术展。'
      };
    }

    var highlights = [];
    var critiques = [];
    var flags = {
      ginTonicSodaBlunder: false,
      mojitoTonicBlunder: false,
      carbonatedShakenBlunder: false,
      missingSaltRimBlunder: false,
      overflowed: Boolean(safeState.overflowed)
    };

    // =========================================================================
    // 1. 原料准确度 (ingredients, max 35)
    // =========================================================================
    var requiredList = normalizeRecipeIngredients(safeRecipe);
    var requiredIds = {};
    var optionalIngredientIds = {};
    var rawOptIngs = Array.isArray(safeRecipe.optionalIngredients) ? safeRecipe.optionalIngredients : [];
    for (var oi = 0; oi < rawOptIngs.length; oi++) {
      optionalIngredientIds[rawOptIngs[oi]] = true;
    }

    var presentCount = 0;
    var missingIds = [];
    var targetSumMl = 0;

    for (var i = 0; i < requiredList.length; i++) {
      var req = requiredList[i];
      requiredIds[req.id] = req.targetMl;
      targetSumMl += req.targetMl;
      var pouredMl = pours[req.id] || 0;
      if (pouredMl >= getPresentThreshold(req.targetMl)) {
        presentCount++;
      } else {
        missingIds.push(req.id);
      }
    }

    var extraIds = [];
    var extraVolumeMl = 0;
    var pouredKeys = Object.keys(pours);
    for (var p = 0; p < pouredKeys.length; p++) {
      var pId = pouredKeys[p];
      var pMl = pours[pId];
      if (pMl >= PRESENT_THRESHOLD_ML && !requiredIds[pId] && !optionalIngredientIds[pId]) {
        extraIds.push(pId);
        extraVolumeMl += pMl;
      }
    }

    var baseIngredientScore = requiredList.length > 0
      ? 35 * (presentCount / requiredList.length)
      : 35;

    var denomVolume = Math.max(totalVolumeMl, normPours.poursSum, 1);
    var extraPenalty = 0;
    for (var e = 0; e < extraIds.length; e++) {
      var exMl = pours[extraIds[e]] || 0;
      var severity = Math.min(1, exMl / Math.max(20, denomVolume * 0.25));
      extraPenalty += 6 + 4 * severity;
    }

    var blunderPenalty = 0;
    var ingredientNotes = [];

    // Special blunder 1: Gin & Tonic with soda_water
    var sodaMl = pours.soda_water || 0;
    var tonicMl = pours.tonic_water || 0;
    if (recipeId === 'gin_tonic' && sodaMl >= PRESENT_THRESHOLD_ML) {
      flags.ginTonicSodaBlunder = true;
      var sodaOvershadowed = tonicMl < PRESENT_THRESHOLD_ML || sodaMl >= tonicMl * 0.5;
      blunderPenalty += sodaOvershadowed ? 8 : 5;
      var gtCritique = '拿苏打水冒充汤力水？灵魂奎宁微苦没了，这顶多算杯金酒苏打！';
      pushUnique(critiques, gtCritique);
      ingredientNotes.push('经典误区：金汤力误用苏打水');
    }

    // Special blunder 2: Mojito with tonic_water
    if (recipeId === 'mojito' && tonicMl >= PRESENT_THRESHOLD_ML) {
      flags.mojitoTonicBlunder = true;
      var tonicOvershadowed = sodaMl < PRESENT_THRESHOLD_ML || tonicMl >= sodaMl * 0.5;
      blunderPenalty += tonicOvershadowed ? 6 : 4;
      var mojitoCritique = '莫吉托加了汤力水？薄荷清香里怎么透着一股奎宁苦味……';
      pushUnique(critiques, mojitoCritique);
      ingredientNotes.push('经典误区：莫吉托误加汤力水');
    }

    // Special blunder 3: Old Fashioned / Manhattan missing Angostura bitters
    if (
      (recipeId === 'old_fashioned' || recipeId === 'manhattan') &&
      (missingIds.indexOf('angostura_bitters') !== -1 ||
        ((pours.angostura_bitters || 0) < getPresentThreshold(requiredIds.angostura_bitters)))
    ) {
      var bittersCritique = '少了安格斯图拉苦精，这杯酒就像没系领结的爵士乐手，少了点睛之笔。';
      pushUnique(critiques, bittersCritique);
      ingredientNotes.push('缺少灵魂苦精');
    }

    // List generic missing & wrong ingredients clearly in Chinese
    if (missingIds.length > 0) {
      var missingNames = [];
      for (var m = 0; m < missingIds.length; m++) {
        missingNames.push(getIngredientName(missingIds[m]));
      }
      var missingLine = '缺少：' + missingNames.join('、');
      ingredientNotes.push(missingLine);
      pushUnique(critiques, missingLine);
    }

    if (extraIds.length > 0) {
      var extraNames = [];
      for (var x = 0; x < extraIds.length; x++) {
        extraNames.push(getIngredientName(extraIds[x]));
      }
      var extraLine = '误加：' + extraNames.join('、');
      ingredientNotes.push(extraLine);
      pushUnique(critiques, extraLine);
    }

    var ingredientsScore = clamp(Math.round(baseIngredientScore - extraPenalty - blunderPenalty), 0, 35);
    if (missingIds.length === 0 && extraIds.length === 0) {
      ingredientNotes.push('全部 ' + requiredList.length + ' 种标准原料准确无误');
    }

    // =========================================================================
    // 2. 配比与份量 (ratios, max 30)
    // =========================================================================
    var ratioNotes = [];
    var targetTotalMl = (typeof safeRecipe.targetTotalMl === 'number' && safeRecipe.targetTotalMl > 0)
      ? safeRecipe.targetTotalMl
      : (targetSumMl > 0 ? targetSumMl : 150);

    var actualTotalForShare = Math.max(normPours.poursSum, totalVolumeMl, 1);
    var shareAbsDiffSum = 0;
    var targetSpiritShare = 0;
    var actualSpiritShare = 0;
    var hasRecipeSpirit = false;
    var hasRecipeNonSpirit = false;

    for (var r = 0; r < requiredList.length; r++) {
      var rItem = requiredList[r];
      var targetShare = targetSumMl > 0 ? (rItem.targetMl / targetSumMl) : (1 / Math.max(1, requiredList.length));
      var actualShare = (pours[rItem.id] || 0) / actualTotalForShare;
      shareAbsDiffSum += Math.abs(actualShare - targetShare);

      if (isSpiritIngredient(rItem.id)) {
        hasRecipeSpirit = true;
        targetSpiritShare += targetShare;
        actualSpiritShare += actualShare;
      } else {
        hasRecipeNonSpirit = true;
      }
    }

    var extraShare = extraVolumeMl / actualTotalForShare;
    var ratioError = Math.min(1, shareAbsDiffSum + extraShare);
    var volumeRatio = totalVolumeMl / targetTotalMl;
    var volumeError = Math.abs(volumeRatio - 1);

    var relativeRatioScore = 18 * toleranceScoreFactor(ratioError, 0.12, 0.65);
    var totalVolumeScore = 12 * toleranceScoreFactor(volumeError, 0.12, 0.70);
    var ratiosScore = clamp(Math.round(relativeRatioScore + totalVolumeScore), 0, 30);

    var avgError = (ratioError + volumeError) / 2;
    var ratioErrPct = Math.round(ratioError * 100);
    var volActualRounded = Math.round(totalVolumeMl);
    var volTargetRounded = Math.round(targetTotalMl);

    if (missingIds.length === 0 && extraIds.length === 0 && avgError < 0.08 && ratioError < 0.10 && volumeError < 0.10) {
      pushUnique(highlights, '精准手控！这黄金比例简直像自带量杯的眼睛。');
      ratioNotes.push('配比极佳（偏差 ' + ratioErrPct + '%），总杯量 ' + volActualRounded + 'ml / ' + volTargetRounded + 'ml');
    } else {
      ratioNotes.push('配比偏差约 ' + ratioErrPct + '%，总杯量 ' + volActualRounded + 'ml（标准 ' + volTargetRounded + 'ml）');
    }

    // Specific witty remarks for ratios & volume
    if (recipeId === 'negroni' && ratioError > 0.14) {
      pushUnique(critiques, '尼格罗尼讲究 1:1:1 黄金平衡，这杯比例有点偏科呀。');
    }

    if (volumeRatio < 0.6) {
      var lowPct = Math.round(volumeRatio * 100);
      pushUnique(critiques, '份量太少啦（仅达标准杯量的 ' + lowPct + '%），客人喝两口就见底，口感也偏浓缩！');
      ratioNotes.push('份量严重偏少');
    } else if (volumeRatio > 1.4) {
      var overPct = Math.round((volumeRatio - 1) * 100);
      pushUnique(critiques, '倒得太满太豪放啦（超出标准杯量 ' + overPct + '%），风味都被稀释变淡了。');
      ratioNotes.push('份量明显过多');
    }

    // Determine carbonation status for both flavor balance & technique checks
    var isCarbonated = typeof safeRecipe.carbonated === 'boolean'
      ? safeRecipe.carbonated
      : false;
    if (typeof safeRecipe.carbonated !== 'boolean') {
      for (var c = 0; c < requiredList.length; c++) {
        if (isCarbonatedIngredient(requiredList[c].id)) {
          isCarbonated = true;
          break;
        }
      }
    }

    // Spirit strength check for mixed drinks containing both spirits and mixers
    if (hasRecipeSpirit && hasRecipeNonSpirit && missingIds.length === 0) {
      var spiritDiff = actualSpiritShare - targetSpiritShare;
      if (spiritDiff > 0.18) {
        pushUnique(critiques, '基酒下得太狠了，酒味冲得像在喝纯烈酒，太烈了！');
        ratioNotes.push('酒精度偏高、口感过烈');
      } else if (spiritDiff < -0.18) {
        if (isCarbonated) {
          pushUnique(critiques, '调饮兑得太多、基酒偏少，喝起来淡得像加味汽水。');
        } else {
          pushUnique(critiques, '辅料加得太多、基酒存在感偏弱，酒体显得偏淡失衡。');
        }
        ratioNotes.push('基酒偏少、酒体偏淡');
      }
    } else if (ratioError > 0.22 && recipeId !== 'negroni' && missingIds.length === 0) {
      pushUnique(critiques, '各原料比例偏差有点大，入口层次不够平衡。');
    }

    // =========================================================================
    // 3. 冰块与手法 (technique, max 20 = ice 10 + method 10)
    // =========================================================================
    var techniqueNotes = [];

    // 3a. Ice check (max 10)
    var rawIceType = safeState.iceType || 'none';
    var actualIce = (rawIceType === 'none' || (typeof safeState.iceCount === 'number' && safeState.iceCount <= 0))
      ? 'none'
      : rawIceType;
    var idealIce = safeRecipe.ice || 'none';
    var acceptedIce = Array.isArray(safeRecipe.acceptedIce) ? safeRecipe.acceptedIce : [];

    var iceScore = 0;
    if (actualIce === idealIce) {
      iceScore = 10;
      techniqueNotes.push(idealIce === 'none' ? '净饮无冰，符合经典规范' : '冰型精准（' + getIceName(actualIce) + '）');
    } else if (acceptedIce.indexOf(actualIce) !== -1) {
      iceScore = 9;
      techniqueNotes.push('冰型可接受（' + getIceName(actualIce) + '，最佳为' + getIceName(idealIce) + '）');
    } else if (idealIce === 'none' && actualIce !== 'none') {
      iceScore = 3;
      techniqueNotes.push('不应留冰（误加' + getIceName(actualIce) + '）');
      if (recipeId === 'margarita') {
        pushUnique(critiques, '标准玛格丽特是摇匀滤冰净饮的，加冰块略显粗犷。');
      } else {
        pushUnique(critiques, '这款经典鸡尾酒讲究滤冰净饮，杯里留冰块会过度稀释酒体。');
      }
    } else if (recipeId === 'mojito' && actualIce !== 'crushed') {
      iceScore = actualIce === 'none' ? 2 : 5;
      techniqueNotes.push('冰型欠佳（需碎冰，实际为' + getIceName(actualIce) + '）');
      pushUnique(critiques, '莫吉托配碎冰才够冰爽透心，差点意思！');
    } else if (actualIce === 'none') {
      iceScore = 2;
      techniqueNotes.push('漏加冰块（应加' + getIceName(idealIce) + '）');
      pushUnique(critiques, '忘了加冰！常温的' + recipeName + '喝起来少了一半灵魂。');
    } else if (actualIce === 'crushed' && (idealIce === 'large_cube' || idealIce === 'cube')) {
      iceScore = 4;
      techniqueNotes.push('冰型偏碎（易过度融水，推荐' + getIceName(idealIce) + '）');
      pushUnique(critiques, '碎冰融化太快，会把' + recipeName + '稀释得太水，换成' + getIceName(idealIce) + '更合适。');
    } else {
      iceScore = 5;
      techniqueNotes.push('冰型欠匹配（推荐' + getIceName(idealIce) + '）');
      pushUnique(critiques, '冰块选型不太对路，这杯酒更适合搭配' + getIceName(idealIce) + '。');
    }

    // 3b. Method & Mixing check (max 10)
    var targetMethod = (safeRecipe.method || 'stir').toLowerCase();
    var shaken = Boolean(safeState.shaken);
    var stirred = Boolean(safeState.stirred);
    var mixingProgress = typeof safeState.mixingProgress === 'number' && !isNaN(safeState.mixingProgress)
      ? clamp(safeState.mixingProgress, 0, 1)
      : ((shaken || stirred) ? 1.0 : 0.0);

    var methodScore = 0;
    if (isCarbonated && shaken) {
      flags.carbonatedShakenBlunder = true;
      methodScore = 2;
      techniqueNotes.push('大忌：含气泡酒体被摇壶摇晃');
      pushUnique(critiques, '天哪！你把气泡酒放进摇壶里摇了？！气泡全跑光了，差点把摇壶顶飞！');
    } else if ((!shaken && !stirred) || mixingProgress < 0.5) {
      methodScore = 3;
      techniqueNotes.push('酒液融合不足（未充分搅拌或摇匀）');
      pushUnique(critiques, '分层还泾渭分明呢，至少搅拌或摇匀一下再端上来吧！');
    } else if (targetMethod === 'shake') {
      if (shaken) {
        methodScore = 10;
        techniqueNotes.push('摇壶摇匀手法标准，泡沫细腻');
      } else {
        methodScore = 5;
        techniqueNotes.push('仅搅拌未摇匀（此酒需 Shake）');
        pushUnique(critiques, '这款含柑橘汁的经典酒需要摇壶充分摇匀起泡，单靠搅拌融合度不够哦。');
      }
    } else {
      // 'stir' or 'build' (non-shaken methods)
      if (stirred && !shaken) {
        methodScore = 10;
        techniqueNotes.push('轻柔搅拌融合到位');
      } else if (shaken && !stirred) {
        methodScore = 6;
        techniqueNotes.push('烈酒基底被摇晃（推荐轻柔搅拌）');
        pushUnique(critiques, '这款纯烈酒基底的经典酒讲究轻柔搅拌保持澄澈，猛摇会带入太多碎冰碴和气泡。');
      } else {
        methodScore = 7;
        techniqueNotes.push('同时摇晃与搅拌，酒体略显混浊');
        pushUnique(critiques, '轻柔搅拌即可呈现澄澈质感，不必再放进摇壶折腾啦。');
      }
    }

    var techniqueScore = clamp(iceScore + methodScore, 0, 20);
    if (techniqueScore === 20) {
      pushUnique(highlights, '冰温与调制手法恰到好处，入口丝滑平衡。');
    }

    // =========================================================================
    // 4. 装饰与杯饰 (garnish, max 15)
    // =========================================================================
    var garnishNotes = [];
    var requiredGarnishes = Array.isArray(safeRecipe.garnishes) ? safeRecipe.garnishes.slice() : [];
    var optionalGarnishes = Array.isArray(safeRecipe.optionalGarnishes) ? safeRecipe.optionalGarnishes.slice() : [];
    var rawStateGarnishes = Array.isArray(safeState.garnishes) ? safeState.garnishes : [];

    var hasSaltRim = Boolean(safeState.saltRim) || rawStateGarnishes.indexOf('salt_rim') !== -1;
    var needsSaltRim = Boolean(safeRecipe.saltRim);

    // Deduplicate player garnishes (ignoring 'salt_rim' if handled via saltRim flag)
    var uniqueStateGarnishes = [];
    for (var g = 0; g < rawStateGarnishes.length; g++) {
      var gId = rawStateGarnishes[g];
      if (!gId) {
        continue;
      }
      if (gId === 'salt_rim' && requiredGarnishes.indexOf('salt_rim') === -1) {
        continue;
      }
      if (uniqueStateGarnishes.indexOf(gId) === -1) {
        uniqueStateGarnishes.push(gId);
      }
    }

    var missingGarnishes = [];
    for (var rg = 0; rg < requiredGarnishes.length; rg++) {
      if (uniqueStateGarnishes.indexOf(requiredGarnishes[rg]) === -1) {
        missingGarnishes.push(requiredGarnishes[rg]);
      }
    }

    var extraGarnishes = [];
    for (var sg = 0; sg < uniqueStateGarnishes.length; sg++) {
      var placedId = uniqueStateGarnishes[sg];
      if (requiredGarnishes.indexOf(placedId) === -1 && optionalGarnishes.indexOf(placedId) === -1) {
        extraGarnishes.push(placedId);
      }
    }

    var garnishScoreRaw = 15;

    // Salt rim check
    if (needsSaltRim && !hasSaltRim) {
      flags.missingSaltRimBlunder = true;
      garnishScoreRaw -= 9;
      garnishNotes.push('漏抹盐边（-9分）');
      if (recipeId === 'margarita' || !recipeId) {
        pushUnique(critiques, '忘了抹盐边！少了咸鲜提味，这杯玛格丽特失去了一半灵魂。');
      } else {
        pushUnique(critiques, '忘了抹盐边！少了咸鲜提味，这杯' + recipeName + '失去了一半灵魂。');
      }
    } else if (!needsSaltRim && hasSaltRim) {
      garnishScoreRaw -= 5;
      garnishNotes.push('误加盐边（-5分）');
      pushUnique(critiques, '这杯酒不需要盐边，第一口咸得我眉毛都皱起来了。');
    } else if (needsSaltRim && hasSaltRim) {
      garnishNotes.push('盐边细密均匀');
    }

    // Missing required garnishes (proportional deduction from remaining garnish budget)
    if (requiredGarnishes.length > 0 && missingGarnishes.length > 0) {
      var garnishBudget = needsSaltRim ? 6 : 15;
      var missingDeduction = garnishBudget * (missingGarnishes.length / requiredGarnishes.length);
      garnishScoreRaw -= missingDeduction;

      var missingGarnishNames = [];
      for (var mg = 0; mg < missingGarnishes.length; mg++) {
        missingGarnishNames.push(getGarnishName(missingGarnishes[mg]));
      }
      var missingGarnishLine = '缺少装饰：' + missingGarnishNames.join('、');
      garnishNotes.push(missingGarnishLine);
      pushUnique(critiques, missingGarnishLine);
    }

    // Unrelated extra garnishes (-3 pts per clash)
    if (extraGarnishes.length > 0) {
      garnishScoreRaw -= extraGarnishes.length * 3;
      var extraGarnishNames = [];
      for (var eg = 0; eg < extraGarnishes.length; eg++) {
        extraGarnishNames.push(getGarnishName(extraGarnishes[eg]));
      }
      garnishNotes.push('多余装饰：' + extraGarnishNames.join('、'));
      pushUnique(critiques, '装饰物堆得像热带果盘，有点画蛇添足啦。');
    }

    var garnishScore = clamp(Math.round(garnishScoreRaw), 0, 15);
    var isPerfectGarnish =
      missingGarnishes.length === 0 &&
      extraGarnishes.length === 0 &&
      hasSaltRim === needsSaltRim;

    if (isPerfectGarnish) {
      garnishScore = 15;
      garnishNotes.push('杯饰与装饰完整到位');
      pushUnique(highlights, '杯饰精致到位，光看卖相就值回票价。');
    }

    // =========================================================================
    // 5. 控量溢出 (overflow, penalty 0 to 15)
    // =========================================================================
    var overflowPenalty = 0;
    var overflowNotes = [];
    if (safeState.overflowed) {
      var overflowCount = Math.max(1, Number(safeState.overflowCount) || 1);
      overflowPenalty = Math.min(15, 10 + Math.max(0, overflowCount - 1) * 3);
      overflowNotes.push('倒酒溢出 ' + overflowCount + ' 次（-' + overflowPenalty + '分）');
      pushUnique(critiques, '倒洒到吧台上了！手别抖，今晚的抹布全归你洗。');
    } else {
      overflowNotes.push('控量稳健，滴酒未洒');
    }

    // =========================================================================
    // Final score, grade, stars, tip, headline & guest reaction
    // =========================================================================
    var rawTotal = ingredientsScore + ratiosScore + techniqueScore + garnishScore - overflowPenalty;
    var totalScore = clamp(Math.round(rawTotal), 0, 100);
    var tier = computeGradeTier(totalScore, patron);
    var headline = buildHeadline(tier.grade, totalScore, flags);
    var guestReaction = buildGuestReaction(tier.grade, patron, flags, recipeName);

    return {
      totalScore: totalScore,
      grade: tier.grade,
      stars: tier.stars,
      tipAmount: tier.tipAmount,
      breakdown: {
        ingredients: {
          score: ingredientsScore,
          max: 35,
          label: '原料准确度',
          notes: ingredientNotes
        },
        ratios: {
          score: ratiosScore,
          max: 30,
          label: '配比与份量',
          notes: ratioNotes
        },
        technique: {
          score: techniqueScore,
          max: 20,
          label: '冰块与手法',
          notes: techniqueNotes
        },
        garnish: {
          score: garnishScore,
          max: 15,
          label: '装饰与杯饰',
          notes: garnishNotes
        },
        overflow: {
          penalty: overflowPenalty,
          maxPenalty: 15,
          label: '控量溢出',
          notes: overflowNotes
        }
      },
      highlights: highlights,
      critiques: critiques,
      headline: headline,
      guestReaction: guestReaction
    };
  };

  /**
   * Compute cumulative bartender reputation from history of star ratings
   * (accepts either an array of numbers like [5, 4.5, 4] or evaluation/order objects
   * containing { stars, tipAmount / tip }).
   *
   * @param {Array<number|Object>} history
   * @returns {{ avgStars: number, totalTips: number, servedCount: number, rankTitleZh: string }}
   */
  MB.computeReputation = function computeReputation(history) {
    if (!Array.isArray(history) || history.length === 0) {
      return {
        avgStars: 0,
        totalTips: 0,
        servedCount: 0,
        rankTitleZh: '实习学徒'
      };
    }

    var starSum = 0;
    var validCount = 0;
    var totalTips = 0;

    for (var i = 0; i < history.length; i++) {
      var item = history[i];
      if (typeof item === 'number' && !isNaN(item)) {
        starSum += clamp(item, 0, 5);
        validCount++;
      } else if (item && typeof item === 'object') {
        var s = Number(item.stars);
        if (!isNaN(s)) {
          starSum += clamp(s, 0, 5);
          validCount++;
        }
        var t = Number(item.tipAmount !== undefined ? item.tipAmount : item.tip);
        if (!isNaN(t) && t > 0) {
          totalTips += t;
        }
      }
    }

    var avgStars = validCount > 0 ? Number((starSum / validCount).toFixed(1)) : 0;
    var rankTitleZh = '实习学徒';

    if (validCount >= 5 && avgStars >= 4.5) {
      rankTitleZh = '传奇调酒大师';
    } else if (validCount >= 3 && avgStars >= 4.0) {
      rankTitleZh = '黄金摇壶手';
    } else if (validCount >= 1 && avgStars >= 3.2) {
      rankTitleZh = '深夜调酒师';
    }

    return {
      avgStars: avgStars,
      totalTips: Math.round(totalTips),
      servedCount: validCount,
      rankTitleZh: rankTitleZh
    };
  };
})(window.MB = window.MB || {});
