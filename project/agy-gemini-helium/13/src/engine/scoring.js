(function (global) {
  'use strict';

  const BAR_DATA = global.MIDNIGHT_BAR;
  const INGREDIENTS = BAR_DATA.INGREDIENTS;
  const GLASS_TYPES = BAR_DATA.GLASS_TYPES;
  const ICE_TYPES = BAR_DATA.ICE_TYPES;
  const GARNISH_TYPES = BAR_DATA.GARNISH_TYPES;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  /**
   * Evaluate a player's drink strictly against a recipe (+ optional guest overrides).
   *
   * @param {Object} state - current drink state
   *   {
   *     glassType: string,
   *     layers: Array<{ id: string, amount: number }>, // or volumes: Record<string, number>
   *     volumes: Record<string, number>,
   *     iceType: string, // 'none'|'cube'|'largeCube'|'crushed'
   *     wasChilledWithIce: boolean, // remembers if ice was used before straining on shake/stir
   *     garnishes: string[], // includes 'saltRim' if applied
   *     stirCount: number,
   *     shakeCount: number,
   *     lastMethod: string|null, // 'stir'|'shake'|null
   *     spillCount: number,
   *     spillMl: number,
   *   }
   * @param {Object} recipe - recipe definition
   * @param {Object} [guestOverride] - optional e.g. { preferMethod: 'shake', note: '...' }
   */
  function evaluateDrink(state, recipe, guestOverride) {
    const volumes = {};
    if (state.volumes) {
      Object.keys(state.volumes).forEach((k) => {
        if (state.volumes[k] > 0.5) volumes[k] = state.volumes[k];
      });
    } else if (Array.isArray(state.layers)) {
      state.layers.forEach((l) => {
        if (l.amount > 0) {
          volumes[l.id] = (volumes[l.id] || 0) + l.amount;
        }
      });
    }

    const totalLiquid = Object.values(volumes).reduce((a, b) => a + b, 0);
    const comments = [];
    const breakdown = [];
    const warnings = [];
    let isFatalSwap = false;

    const reqMap = {};
    recipe.ingredients.forEach((item) => {
      reqMap[item.id] = item;
    });

    // Edge case: empty glass
    if (totalLiquid < 5) {
      return {
        totalScore: 0,
        stars: 1,
        grade: '空杯惊魂',
        tip: 0,
        breakdown: [
          { key: 'ingredients', label: '原料准确度', score: 0, max: 40 },
          { key: 'ratio', label: '配比精度', score: 0, max: 25 },
          { key: 'ice', label: '冰块规格', score: 0, max: 12 },
          { key: 'garnish', label: '装饰与盐边', score: 0, max: 13 },
          { key: 'technique', label: '调酒技法', score: 0, max: 10 },
          { key: 'spill', label: '杯面与溢出', score: 0, max: 0 },
        ],
        summary: '客人盯着手里空荡荡的玻璃杯陷入沉思：“你这是在致敬国王的新酒吗？”',
        comments: ['杯子里几乎没有酒液，先按住酒瓶倒酒再呈上吧！'],
        warnings: ['空杯'],
        isFatalSwap: true,
        isPerfect: false,
      };
    }

    // 1. Ingredient accuracy (40 pts)
    const ingMax = 40;
    let ingScore = ingMax;
    const reqIds = recipe.ingredients.map((i) => i.id);
    const perMissingPenalty = ingMax / Math.max(1, reqIds.length);
    const missingNames = [];
    const extraNames = [];

    reqIds.forEach((id) => {
      const actual = volumes[id] || 0;
      if (actual < 1.5) {
        ingScore -= perMissingPenalty;
        missingNames.push(INGREDIENTS[id] ? INGREDIENTS[id].name : id);
      }
    });

    Object.keys(volumes).forEach((id) => {
      if (!reqMap[id] && volumes[id] >= 1.5) {
        const swapMsg = recipe.forbiddenSwaps && recipe.forbiddenSwaps[id];
        if (swapMsg) {
          ingScore -= 24;
          isFatalSwap = true;
          warnings.push(swapMsg);
          comments.push(swapMsg);
        } else {
          const penalty = clamp(12 + (volumes[id] / 25) * 6, 12, 22);
          ingScore -= penalty;
        }
        extraNames.push(INGREDIENTS[id] ? INGREDIENTS[id].name : id);
      }
    });

    if (missingNames.length > 0 && !isFatalSwap) {
      comments.push(`缺少关键原料：${missingNames.join('、')}。`);
    } else if (missingNames.length > 0 && isFatalSwap) {
      comments.push(`且漏加了正宗配方中的：${missingNames.join('、')}。`);
    }
    if (extraNames.length > 0 && !isFatalSwap) {
      comments.push(`多出了配方外的原料：${extraNames.join('、')}，风味偏离经典。`);
    }
    if (missingNames.length === 0 && extraNames.length === 0) {
      comments.push('原料零误差，分毫不差地找齐了每一瓶灵魂基酒与辅料。');
    }

    ingScore = clamp(Math.round(ingScore), 0, ingMax);

    // 2. Ratio & volume accuracy (25 pts)
    // Evaluates BOTH exact ml proximity AND relative ratio accuracy (generous if scaled evenly)
    const ratioMax = 25;
    let ratioScoreSum = 0;
    const ratioNotes = [];

    recipe.ingredients.forEach((item) => {
      const actual = volumes[item.id] || 0;
      if (actual < 1.5) {
        ratioScoreSum += 0;
        return;
      }
      const diff = Math.abs(actual - item.amount);
      const tol = item.tolerance || Math.max(5, item.amount * 0.16);
      let itemPct = 1;
      if (diff <= tol * 0.65) {
        itemPct = 1;
      } else if (diff <= tol) {
        itemPct = 0.86 + 0.14 * (1 - (diff - tol * 0.65) / (tol * 0.35));
      } else {
        const excess = diff - tol;
        const scale = Math.max(item.amount * 0.68, 15);
        itemPct = clamp(0.86 - (excess / scale) * 0.86, 0, 0.86);
        const ingName = INGREDIENTS[item.id] ? INGREDIENTS[item.id].name : item.id;
        if (actual > item.amount) {
          ratioNotes.push(`${ingName}倒多了（${Math.round(actual)}ml / 标准 ${item.amount}ml）`);
        } else {
          ratioNotes.push(`${ingName}偏少了（${Math.round(actual)}ml / 标准 ${item.amount}ml）`);
        }
      }
      ratioScoreSum += itemPct;
    });

    let ratioScore = Math.round((ratioScoreSum / Math.max(1, recipe.ingredients.length)) * ratioMax);

    // Negroni special check: highlight strict 1:1:1 balance
    if (recipe.id === 'negroni') {
      const g = volumes.gin || 0;
      const c = volumes.campari || 0;
      const sv = volumes.sweetVermouth || 0;
      if (g >= 10 && c >= 10 && sv >= 10) {
        const maxV = Math.max(g, c, sv);
        const minV = Math.min(g, c, sv);
        if (maxV - minV <= 6) {
          comments.push('尼格罗尼 1:1:1 黄金等比拿捏得恰到好处！');
        } else {
          if (maxV - minV > 12) {
            ratioScore = Math.max(0, ratioScore - 5);
          }
          ratioNotes.push('尼格罗尼讲究严格 1:1:1 等比，失衡会偏苦或偏甜');
        }
      }
    }
    if (ratioNotes.length > 0) {
      comments.push(`配比偏差：${ratioNotes.join('；')}。`);
    } else if (missingNames.length === 0) {
      comments.push('倾倒量极为精准，堪称人肉量酒器。');
    }
    ratioScore = clamp(ratioScore, 0, ratioMax);

    // 3. Ice accuracy (12 pts)
    const iceMax = 12;
    let iceScore = iceMax;
    const effectiveIce = state.iceType || 'none';
    const hasIceOrChilled = effectiveIce !== 'none' || Boolean(state.wasChilledWithIce);
    const desiredIce = recipe.ice;

    if (desiredIce && desiredIce !== 'none') {
      if (effectiveIce === desiredIce || (state.wasChilledWithIce && (recipe.strainOnShake || recipe.strainOnStir))) {
        iceScore = iceMax;
        if (desiredIce === 'crushed') {
          comments.push('碎冰铺得满满当当，清凉透彻。');
        } else if (desiredIce === 'largeCube') {
          comments.push('大冰块稳沉杯中，融水缓慢风味悠长。');
        } else if (state.wasChilledWithIce && effectiveIce === 'none') {
          comments.push('加冰摇匀/搅拌后滤冰冰镇，手法非常地道！');
        }
      } else if (hasIceOrChilled) {
        iceScore = 7;
        const wantName = ICE_TYPES[desiredIce].name;
        const gotName = ICE_TYPES[effectiveIce] ? ICE_TYPES[effectiveIce].name : effectiveIce;
        comments.push(`冰型稍欠火候：推荐${wantName}，你用了${gotName}。`);
      } else {
        iceScore = 2;
        comments.push(`忘加${ICE_TYPES[desiredIce].name}了！常温鸡尾酒喝起来像半途而废的实验品。`);
      }
    }

    // 4. Garnish & salt rim (13 pts)
    const garMax = 13;
    const userGarnishes = Array.isArray(state.garnishes) ? state.garnishes : [];
    const reqGarnishes = recipe.garnishes || [];
    const optGarnishes = recipe.optionalGarnishes || [];
    let garScore = garMax;

    if (reqGarnishes.length === 0) {
      garScore = garMax;
      userGarnishes.forEach((g) => {
        if (!optGarnishes.includes(g)) {
          garScore -= 3;
          comments.push(`多放了不太搭调的装饰：${GARNISH_TYPES[g] ? GARNISH_TYPES[g].name : g}。`);
        }
      });
    } else {
      const eachPen = garMax / reqGarnishes.length;
      const missingGar = [];
      reqGarnishes.forEach((g) => {
        if (!userGarnishes.includes(g)) {
          garScore -= eachPen;
          missingGar.push(GARNISH_TYPES[g] ? GARNISH_TYPES[g].name : g);
        }
      });
      userGarnishes.forEach((g) => {
        if (!reqGarnishes.includes(g) && !optGarnishes.includes(g)) {
          garScore -= 3;
          comments.push(`装饰画蛇添足：多放了${GARNISH_TYPES[g] ? GARNISH_TYPES[g].name : g}。`);
        }
      });
      if (missingGar.length > 0) {
        comments.push(`少了点睛装饰：${missingGar.join('、')}。`);
      } else {
        comments.push(`装饰完美到位（${reqGarnishes.map((g) => GARNISH_TYPES[g].name).join(' + ')}）！`);
      }
    }
    garScore = clamp(Math.round(garScore), 0, garMax);

    // 5. Technique & glassware (10 pts)
    const techMax = 10;
    let techScore = techMax;
    const targetMethod = (guestOverride && guestOverride.preferMethod) || recipe.method;
    const avoidMethod = guestOverride && guestOverride.preferMethod
      ? (guestOverride.preferMethod === 'shake' ? 'stir' : 'shake')
      : recipe.avoidMethod;

    const didStir = (state.stirCount || 0) > 0;
    const didShake = (state.shakeCount || 0) > 0;

    if (targetMethod === 'shake') {
      if (didShake) {
        if (didStir && state.lastMethod === 'stir') {
          techScore -= 2;
        }
        comments.push(guestOverride && guestOverride.preferMethod === 'shake'
          ? '听从了客人的怪癖要求——摇匀不搅拌！'
          : '摇壶摇匀充分乳化冰镇，绵密顺口！');
      } else {
        techScore -= 6;
        comments.push('这道经典需要用「摇壶摇匀（Shake）」充分融合与冰镇！');
      }
    } else if (targetMethod === 'stir') {
      if (avoidMethod === 'shake' && didShake) {
        techScore -= 6;
        const hasFizz = recipe.ingredients.some((i) => INGREDIENTS[i.id] && INGREDIENTS[i.id].carbonation > 0.5);
        comments.push(
          hasFizz
            ? '糟糕！把含气酒放进摇壶猛摇，气泡全炸飞了！应该轻轻搅拌。'
            : '摇壶把原本应该晶莹透亮的酒体摇浑且过分稀释了，应当静谧搅拌。'
        );
      } else if (didStir) {
        comments.push('吧勺优雅画圈搅拌，酒体融洽通透。');
      } else {
        techScore -= 4;
        comments.push('如果用吧勺稍微搅拌一下，香气与冰温会更加匀称。');
      }
    }

    // Small glassware mismatch penalty (-3 inside technique bucket, soft teaching nudge)
    if (state.glassType && state.glassType !== recipe.glass) {
      techScore -= 3;
      const wantGlass = GLASS_TYPES[recipe.glass].name;
      comments.push(`杯型小提示：经典出品通常使用「${wantGlass}」。`);
    }
    techScore = clamp(Math.round(techScore), 0, techMax);

    // 6. Spill / overflow penalty (up to -18)
    const spillCount = state.spillCount || 0;
    const spillMl = state.spillMl || 0;
    let spillPenalty = 0;
    if (spillCount > 0 || spillMl > 0) {
      spillPenalty = clamp(Math.round(5 + spillCount * 4 + spillMl * 0.15), 5, 22);
      warnings.push(`倒洒溢出了 ${Math.round(spillMl)} ml（${spillCount} 次满杯警告）`);
      comments.push(`吧台湿了一片！满杯后还在继续倾倒，扣 ${spillPenalty} 分（酒水也是成本呀）。`);
    }

    // Final total
    const rawTotal = ingScore + ratioScore + iceScore + garScore + techScore - spillPenalty;
    const totalScore = clamp(Math.round(rawTotal), 0, 100);

    // Stars (1-5)
    let stars = 1;
    if (totalScore >= 92 && !isFatalSwap) stars = 5;
    else if (totalScore >= 80 && !isFatalSwap) stars = 4;
    else if (totalScore >= 62) stars = 3;
    else if (totalScore >= 40) stars = 2;
    else stars = 1;

    // Humorous grade + headline summary
    let grade = '';
    let summary = '';
    if (isFatalSwap && recipe.id === 'gin_tonic' && volumes.sodaWater >= 1.5) {
      grade = '苏打水刺客';
      summary = '客人抿了一口，眉毛拧成麻花：“兄弟，你管加了苏打水的金酒叫金汤力？我的奎宁灵魂呢！”';
    } else if (isFatalSwap) {
      grade = '配方事故';
      summary = '客人礼貌地把杯子推回来半寸：“这味道颇具……先锋实验艺术气息。”';
    } else if (totalScore >= 95) {
      grade = '传奇大师';
      summary = '爵士乐似乎在这一刻为这杯酒放慢了节拍——客人闭眼微笑：“今晚最好的决定，就是推开你家的门。”';
    } else if (totalScore >= 88) {
      grade = '金牌调酒师';
      summary = '香气层次分明、收口利落干净！客人忍不住敲了敲吧台：“再来一杯——哦不，先记我账上！”';
    } else if (totalScore >= 75) {
      grade = '靠谱熟手';
      summary = '整体很像样，有几处微小火候差一点点就能封神。客人点头致意并爽快留下小费。';
    } else if (totalScore >= 55) {
      grade = '午夜实习生';
      summary = '能喝出你想调什么，但离经典标准还差着半张配方表。建议翻翻角落的皮革手册！';
    } else {
      grade = '黑暗料理师';
      summary = '客人勇敢地咽下第一口，随后沉默地望向窗外：“我突然想起家里煤气没关……”';
    }

    // Tip calculation
    const tipMultiplier =
      stars === 5 ? 1.55 :
      stars === 4 ? 1.2 :
      stars === 3 ? 0.8 :
      stars === 2 ? 0.35 : 0;
    const perfectBonus = totalScore >= 95 ? 8 : 0;
    const tip = Math.max(0, Math.round(recipe.baseTip * tipMultiplier + perfectBonus - spillPenalty * 0.5));

    breakdown.push(
      { key: 'ingredients', label: '原料准确度', score: ingScore, max: ingMax },
      { key: 'ratio', label: '配比精度', score: ratioScore, max: ratioMax },
      { key: 'ice', label: '冰块规格', score: iceScore, max: iceMax },
      { key: 'garnish', label: '装饰与盐边', score: garScore, max: garMax },
      { key: 'technique', label: '技法与杯型', score: techScore, max: techMax }
    );
    if (spillPenalty > 0) {
      breakdown.push({ key: 'spill', label: '溢出扣分', score: -spillPenalty, max: 0, isPenalty: true });
    }

    return {
      totalScore,
      stars,
      grade,
      tip,
      breakdown,
      summary,
      comments,
      warnings,
      isFatalSwap,
      isPerfect: totalScore >= 95 && !isFatalSwap && spillPenalty === 0,
      totalLiquid: Math.round(totalLiquid),
    };
  }

  global.MIDNIGHT_BAR = global.MIDNIGHT_BAR || {};
  global.MIDNIGHT_BAR.evaluateDrink = evaluateDrink;
})(typeof window !== 'undefined' ? window : globalThis);
