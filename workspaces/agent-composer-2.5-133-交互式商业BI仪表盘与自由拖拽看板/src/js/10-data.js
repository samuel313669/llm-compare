/* DataDeck BI · 10-data.js
 * Deterministic preset generators and CSV parse / infer / export.
 * Attaches to window.DD.Data. No ES modules.
 */
(function (root) {
  'use strict';

  var DD = root.DD = root.DD || {};

  function rngOf(seed) {
    return DD.mulberry32(seed >>> 0);
  }

  function rand(rng, a, b) {
    return a + (b - a) * rng();
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function pickWeighted(rng, items, weights) {
    var total = 0;
    var i;
    for (i = 0; i < weights.length; i++) total += weights[i];
    var x = rng() * total;
    for (i = 0; i < items.length; i++) {
      x -= weights[i];
      if (x <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function utc(y, m, d) {
    return new Date(Date.UTC(y, m, d));
  }

  function thanksgivingDay(year) {
    var nov1 = utc(year, 10, 1);
    var dow = nov1.getUTCDay();
    var firstThu = 1 + ((4 - dow + 7) % 7);
    return firstThu + 21;
  }

  function ecomPromo(date) {
    var y = date.getUTCFullYear();
    var m = date.getUTCMonth() + 1;
    var d = date.getUTCDate();
    var bf = thanksgivingDay(y) + 1;
    var info = {
      weekend: date.getUTCDay() === 0 || date.getUTCDay() === 6,
      q4: m >= 10,
      peak618: m === 6 && d === 18,
      win618: m === 6 && d >= 15 && d <= 20,
      peak1111: m === 11 && d === 11,
      win1111: m === 11 && d >= 1 && d <= 12,
      peakBF: m === 11 && d === bf,
      winBF: m === 11 && d >= bf - 1 && d <= bf + 3,
      peakXmas: m === 12 && (d === 24 || d === 25),
      winXmas: m === 12 && d >= 20 && d <= 26,
      peak1212: m === 12 && d === 12,
      cnyDip: (m === 1 && d >= 21 && d <= 31) || (m === 2 && d <= 10)
    };
    info.promo = info.win618 || info.win1111 || info.winBF || info.winXmas || info.peak1212;
    info.peak = info.peak618 || info.peak1111 || info.peakBF || info.peakXmas;
    return info;
  }

  var ECOM_COUNTRIES = {
    '北美': ['美国', '加拿大', '墨西哥'],
    '欧洲': ['德国', '英国', '法国', '荷兰', '西班牙', '意大利'],
    '亚太': ['中国', '日本', '韩国', '澳大利亚', '新加坡', '印度'],
    '拉美': ['巴西', '阿根廷', '智利', '哥伦比亚'],
    '中东非': ['阿联酋', '沙特阿拉伯', '南非', '埃及']
  };
  var ECOM_REGIONS = ['北美', '欧洲', '亚太', '拉美', '中东非'];
  var ECOM_CHANNELS = ['官方商城', 'Amazon', '天猫', '线下门店', '直播电商'];
  var ECOM_CATEGORIES = ['消费电子', '时尚服饰', '家居生活', '美妆个护', '食品饮料'];
  var ECOM_AOV = { '消费电子': 188, '时尚服饰': 76, '家居生活': 68, '美妆个护': 44, '食品饮料': 27 };
  var ECOM_MARGIN_RATE = { '消费电子': 0.168, '时尚服饰': 0.402, '家居生活': 0.328, '美妆个护': 0.458, '食品饮料': 0.236 };
  var ECOM_RETURN = { '消费电子': 0.092, '时尚服饰': 0.228, '家居生活': 0.068, '美妆个护': 0.054, '食品饮料': 0.026 };
  var ECOM_REGION_AOV = { '北美': 1.18, '欧洲': 1.12, '亚太': 1.0, '拉美': 0.76, '中东非': 0.9 };
  var ECOM_REGION_VOL = { '北美': 1.16, '欧洲': 1.08, '亚太': 1.22, '拉美': 0.78, '中东非': 0.72 };

  function ecomRegionWeights(promo) {
    var w = [1.18, 1.08, 1.24, 0.78, 0.7];
    if (promo.win618 || promo.win1111 || promo.peak1212) w[2] *= 1.9;
    if (promo.winBF) w[0] *= 1.95;
    if (promo.winXmas) {
      w[0] *= 1.35;
      w[1] *= 1.4;
    }
    return w;
  }

  function ecomChannelWeights(region, country, promo) {
    var w = { '官方商城': 1.15, Amazon: 0.7, '天猫': 0.18, '线下门店': 0.82, '直播电商': 0.55 };
    if (region === '北美') {
      w.Amazon = 1.7; w['天猫'] = 0.04; w['直播电商'] = 0.28;
    } else if (region === '欧洲') {
      w.Amazon = 1.45; w['天猫'] = 0.05; w['直播电商'] = 0.32; w['线下门店'] = 1.05;
    } else if (region === '亚太') {
      w.Amazon = (country === '日本' || country === '澳大利亚' || country === '印度') ? 1.15 : 0.42;
      w['天猫'] = country === '中国' ? 1.85 : 0.22;
      w['直播电商'] = country === '中国' ? 1.7 : 0.7;
      w['官方商城'] = 1.05;
    } else if (region === '拉美') {
      w.Amazon = 1.05; w['天猫'] = 0.03; w['线下门店'] = 1.2;
    } else {
      w.Amazon = 0.85; w['天猫'] = 0.03; w['线下门店'] = 1.15;
    }
    if (promo.win1111 || promo.win618) {
      w['直播电商'] *= 1.45; w['天猫'] *= 1.35; w['官方商城'] *= 1.2;
    }
    if (promo.winBF) w.Amazon *= 1.4;
    return ECOM_CHANNELS.map(function (c) { return w[c]; });
  }

  function ecomDayCount(promo, rng) {
    var n = 1;
    if (rng() < 0.42) n += 1;
    if (promo.weekend) n += 1;
    if (promo.promo) n += 1;
    if (promo.peak) n += 2;
    return n;
  }

  function ecomDemand(date, promo, region, channel, category, rng) {
    var y = date.getUTCFullYear();
    var m = date.getUTCMonth() + 1;
    var mult = 1;
    if (promo.weekend) mult *= 1.2;
    if (promo.q4) mult *= 1.24;
    if (m === 7 || m === 8) mult *= 1.06;
    if (m === 2) mult *= 0.9;
    if (promo.cnyDip && region === '亚太') mult *= 0.78;
    if (promo.win618) mult *= promo.peak618 ? 2.35 : 1.55;
    if (promo.win1111) mult *= promo.peak1111 ? 2.85 : 1.62;
    if (promo.peak1212) mult *= 1.48;
    if (promo.winBF) mult *= promo.peakBF ? 2.55 : 1.58;
    if (promo.winXmas) mult *= promo.peakXmas ? 2.15 : 1.42;
    if ((promo.win618 || promo.win1111 || promo.peak1212) && region === '亚太') mult *= 1.62;
    if (promo.winBF && region === '北美') mult *= 1.78;
    if (promo.winXmas && (region === '北美' || region === '欧洲')) mult *= 1.28;
    if (y === 2025) mult *= 1.16;
    if (channel === '直播电商' && (promo.weekend || promo.promo)) mult *= 1.22;
    if (channel === '线下门店' && promo.weekend) mult *= 1.12;
    if (category === '消费电子' && promo.q4) mult *= 1.1;
    if (category === '时尚服饰' && (m === 3 || m === 4 || m === 9 || m === 10)) mult *= 1.08;
    if (category === '食品饮料' && promo.winXmas) mult *= 1.16;
    mult *= ECOM_REGION_VOL[region];
    mult *= 0.88 + rng() * 0.24;
    return mult;
  }

  function makeEcomRecord(date, iso, promo, rng, forceRegion) {
    var region = forceRegion || pickWeighted(rng, ECOM_REGIONS, ecomRegionWeights(promo));
    var country = pick(rng, ECOM_COUNTRIES[region]);
    var channel = pickWeighted(rng, ECOM_CHANNELS, ecomChannelWeights(region, country, promo));
    var category = pick(rng, ECOM_CATEGORIES);
    var demand = ecomDemand(date, promo, region, channel, category, rng);
    var baseOrders = 18 + rng() * 26;
    if (category === '食品饮料') baseOrders *= 1.25;
    if (category === '消费电子') baseOrders *= 0.72;
    if (channel === '线下门店') baseOrders *= 0.84;
    var orders = Math.max(1, Math.round(baseOrders * demand));
    var aov = ECOM_AOV[category] * ECOM_REGION_AOV[region];
    if (channel === '直播电商') aov *= 0.86;
    if (channel === '官方商城') aov *= 1.06;
    if (date.getUTCFullYear() === 2025) aov *= 1.035;
    if (promo.promo) aov *= 0.94;
    aov *= 0.94 + rng() * 0.12;
    aov = round2(Math.max(8, aov));
    var revenue = round2(aov * orders);
    var mRate = ECOM_MARGIN_RATE[category] * (0.94 + rng() * 0.12);
    if (channel === 'Amazon') mRate *= 0.92;
    if (channel === '直播电商') mRate *= 0.9;
    if (promo.promo) mRate *= 0.93;
    mRate = DD.clamp(mRate, 0.08, 0.62);
    var margin = round2(revenue * mRate);
    var retP = ECOM_RETURN[category];
    if (channel === '直播电商') retP *= 1.18;
    if (channel === '线下门店') retP *= 0.72;
    if (promo.promo) retP *= 1.08;
    var returned = rng() < retP ? 1 : 0;
    var checkouts = orders + Math.max(1, Math.round(orders * (0.08 + rng() * 0.16)));
    var carts = checkouts + Math.max(1, Math.round(checkouts * (0.28 + rng() * 0.32)));
    var sessions = carts + Math.max(2, Math.round(carts * (0.9 + rng() * 1.3)));
    if (channel === '直播电商') sessions = Math.round(sessions * 1.18);
    if (sessions < carts) sessions = carts;
    if (carts < checkouts) carts = checkouts;
    if (checkouts < orders) checkouts = orders;
    return {
      date: iso,
      region: region,
      country: country,
      channel: channel,
      category: category,
      aov: aov,
      orders: orders,
      revenue: revenue,
      margin: margin,
      marginRate: round2(revenue ? margin / revenue : 0),
      returned: returned,
      returnRate: returned,
      sessions: sessions,
      carts: carts,
      checkouts: checkouts,
      fulfilled: returned ? 0 : orders,
      _fulfilled: returned ? 0 : orders
    };
  }

  function generateEcommerce() {
    var rng = rngOf(20240117);
    var records = [];
    var start = utc(2024, 0, 1);
    var end = utc(2025, 11, 31);
    for (var t = start.getTime(); t <= end.getTime(); t += 86400000) {
      var date = new Date(t);
      var iso = DD.isoDate(date);
      var promo = ecomPromo(date);
      var n = ecomDayCount(promo, rng);
      var dayRows = [];
      var used = {};
      var i;
      for (i = 0; i < n; i++) {
        var rec = makeEcomRecord(date, iso, promo, rng, null);
        var key = rec.region + '|' + rec.country + '|' + rec.channel + '|' + rec.category;
        var guard = 0;
        while (used[key] && guard < 8) {
          rec = makeEcomRecord(date, iso, promo, rng, null);
          key = rec.region + '|' + rec.country + '|' + rec.channel + '|' + rec.category;
          guard += 1;
        }
        used[key] = 1;
        dayRows.push(rec);
      }
      var needRegion = null;
      if (promo.peak618 || promo.peak1111 || promo.peak1212) needRegion = '亚太';
      if (promo.peakBF) needRegion = '北美';
      if (needRegion) {
        var has = false;
        for (i = 0; i < dayRows.length; i++) {
          if (dayRows[i].region === needRegion) has = true;
        }
        if (!has) dayRows.push(makeEcomRecord(date, iso, promo, rng, needRegion));
        else dayRows.push(makeEcomRecord(date, iso, promo, rng, needRegion));
      }
      for (i = 0; i < dayRows.length; i++) records.push(dayRows[i]);
    }
    return records;
  }

  function ecommerceDataset() {
    return {
      id: 'ecommerce',
      name: '全球电商零售分析',
      seed: 20240117,
      timeField: 'date',
      timeGrain: 'day',
      currency: 'USD',
      dimensions: [
        { key: 'region', label: '大区' },
        { key: 'country', label: '国家' },
        { key: 'channel', label: '渠道' },
        { key: 'category', label: '类目' }
      ],
      measures: [
        { key: 'revenue', label: '营收', format: 'currency' },
        { key: 'orders', label: '订单数', format: 'int' },
        { key: 'aov', label: '客单价', format: 'currency' },
        { key: 'margin', label: '毛利', format: 'currency' },
        { key: 'marginRate', label: '毛利率', format: 'pct' },
        { key: 'returned', label: '退货标记', format: 'int' },
        { key: 'returnRate', label: '退货率', format: 'pct' },
        { key: 'sessions', label: '会话', format: 'int' },
        { key: 'carts', label: '加购', format: 'int' },
        { key: 'checkouts', label: '结算', format: 'int' }
      ],
      searchFields: ['region', 'country', 'channel', 'category', 'date'],
      kpiDefs: [
        { id: 'revenue', label: '营收', measure: 'revenue', agg: 'sum', format: 'currency', invert: false },
        { id: 'orders', label: '订单数', measure: 'orders', agg: 'sum', format: 'int', invert: false },
        { id: 'marginRate', label: '毛利率', measure: 'marginRate', agg: 'ratio', format: 'pct', invert: false },
        { id: 'returnRate', label: '退货率', measure: 'returnRate', agg: 'ratio', format: 'pct', invert: true }
      ],
      defaults: {
        trendMetric: 'revenue',
        barDim: 'category',
        barGroup: 'channel',
        donutDim: 'channel',
        bubbleX: 'revenue',
        bubbleY: 'marginRate',
        bubbleSize: 'orders',
        bubbleDim: 'country',
        heatMetric: 'revenue',
        heatRow: 'region'
      },
      funnel: [
        { id: 'sessions', label: '会话', field: 'sessions' },
        { id: 'carts', label: '加购', field: 'carts' },
        { id: 'checkouts', label: '结算', field: 'checkouts' },
        { id: 'orders', label: '下单', field: 'orders' },
        { id: 'fulfilled', label: '履约', field: '_fulfilled' }
      ],
      records: generateEcommerce()
    };
  }

  var SAAS_TIERS = ['初创团队', '成长企业', '大型集团'];
  var SAAS_SOURCES = ['内容获客', '付费投放', '渠道伙伴', '销售外呼'];
  var SAAS_PLANS = ['Starter', 'Growth', 'Business', 'Enterprise'];

  function monthList(fromY, fromM, toY, toM) {
    var out = [];
    var y = fromY;
    var m = fromM;
    while (y < toY || (y === toY && m <= toM)) {
      out.push(y + '-' + DD.pad2(m));
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }

  function saasSeason(monthStr) {
    var m = +monthStr.slice(5, 7);
    if (m <= 3) return 0.9;
    if (m <= 6) return 1.02;
    if (m <= 9) return 1.07;
    return 1.2;
  }

  function generateSaas() {
    var rng = rngOf(20240203);
    var months = monthList(2024, 1, 2025, 12);
    var records = [];
    var tierMrr = { '初创团队': 0.42, '成长企业': 1, '大型集团': 2.55 };
    var planMrr = { Starter: 0.52, Growth: 1, Business: 1.92, Enterprise: 3.55 };
    var tierLead = { '初创团队': 1.18, '成长企业': 1, '大型集团': 0.62 };
    var sourceLead = { '内容获客': 1.12, '付费投放': 1.38, '渠道伙伴': 0.86, '销售外呼': 0.74 };
    var sourceChurn = { '内容获客': 0.038, '付费投放': 0.092, '渠道伙伴': 0.034, '销售外呼': 0.056 };
    var planNps = { Starter: 36, Growth: 46, Business: 55, Enterprise: 64 };
    var planSeats = { Starter: 6, Growth: 18, Business: 46, Enterprise: 120 };
    var planPrice = { Starter: 49, Growth: 129, Business: 299, Enterprise: 799 };
    var mi, ti, si, pi;
    for (mi = 0; mi < months.length; mi++) {
      var month = months[mi];
      var season = saasSeason(month);
      var trend = 1 + mi * 0.031;
      var yBoost = month.slice(0, 4) === '2025' ? 1.08 : 1;
      for (ti = 0; ti < SAAS_TIERS.length; ti++) {
        var tier = SAAS_TIERS[ti];
        for (si = 0; si < SAAS_SOURCES.length; si++) {
          var source = SAAS_SOURCES[si];
          for (pi = 0; pi < SAAS_PLANS.length; pi++) {
            var plan = SAAS_PLANS[pi];
            var noise = 0.94 + rng() * 0.12;
            var mrrBase = 8600 * tierMrr[tier] * planMrr[plan] * trend * season * yBoost * noise;
            if (source === '渠道伙伴') mrrBase *= 1.06;
            if (source === '付费投放') mrrBase *= 0.97;
            if (plan === 'Enterprise' && tier === '初创团队') mrrBase *= 0.72;
            if (plan === 'Starter' && tier === '大型集团') mrrBase *= 0.55;
            var mrr = round2(Math.max(400, mrrBase));
            var leads = Math.max(4, Math.round((22 + rng() * 16) * sourceLead[source] * tierLead[tier] * season * trend * (0.9 + rng() * 0.2)));
            var trialRate = 0.3 + rng() * 0.12;
            if (source === '内容获客') trialRate += 0.04;
            if (source === '销售外呼') trialRate += 0.06;
            if (plan === 'Enterprise') trialRate -= 0.05;
            var trials = Math.max(1, Math.min(leads, Math.round(leads * trialRate)));
            var closeRate = 0.24 + rng() * 0.12;
            if (source === '渠道伙伴') closeRate += 0.05;
            if (source === '付费投放') closeRate -= 0.03;
            if (plan === 'Enterprise') closeRate -= 0.04;
            if (tier === '大型集团') closeRate += 0.03;
            var paid = Math.max(0, Math.min(trials, Math.round(trials * closeRate)));
            if (paid < 1 && trials >= 1 && rng() > 0.35) paid = 1;
            if (paid > trials) paid = trials;
            var newCustomers = paid;
            var churnRate = sourceChurn[source] * (plan === 'Starter' ? 1.35 : plan === 'Enterprise' ? 0.62 : 1);
            if (tier === '初创团队') churnRate *= 1.22;
            if (tier === '大型集团') churnRate *= 0.78;
            churnRate *= 0.9 + rng() * 0.2;
            var book = Math.max(newCustomers + 4, Math.round(mrr / Math.max(planPrice[plan], 1)));
            var churned = Math.max(0, Math.round(book * churnRate));
            if (source === '付费投放' && churned < 1) churned = 1;
            var activeSeats = Math.max(planSeats[plan], Math.round(book * planSeats[plan] * (0.72 + rng() * 0.2)));
            var nps = planNps[plan];
            if (tier === '大型集团') nps += 6;
            if (tier === '初创团队') nps -= 3;
            if (source === '付费投放') nps -= 4;
            if (source === '渠道伙伴') nps += 2;
            nps += Math.round((rng() - 0.5) * 8);
            nps += Math.round(mi * 0.12);
            nps = Math.round(DD.clamp(nps, 8, 86));
            var retained = Math.max(0, newCustomers - churned);
            var den = newCustomers + activeSeats / 10;
            records.push({
              month: month,
              tier: tier,
              source: source,
              plan: plan,
              mrr: mrr,
              newCustomers: newCustomers,
              churned: churned,
              activeSeats: activeSeats,
              nps: nps,
              leads: leads,
              trials: trials,
              paid: paid,
              retained: retained,
              churnRate: round2(den ? churned / den : 0)
            });
          }
        }
      }
    }
    return records;
  }

  function saasDataset() {
    return {
      id: 'saas',
      name: 'AI SaaS 增长与留存',
      seed: 20240203,
      timeField: 'month',
      timeGrain: 'month',
      currency: 'USD',
      dimensions: [
        { key: 'tier', label: '客户层级' },
        { key: 'source', label: '获客来源' },
        { key: 'plan', label: '套餐' }
      ],
      measures: [
        { key: 'mrr', label: 'MRR', format: 'currency' },
        { key: 'newCustomers', label: '新增客户', format: 'int' },
        { key: 'churned', label: '流失客户', format: 'int' },
        { key: 'churnRate', label: '流失率', format: 'pct' },
        { key: 'activeSeats', label: '活跃席位', format: 'int' },
        { key: 'nps', label: 'NPS', format: 'number' },
        { key: 'leads', label: '线索', format: 'int' },
        { key: 'trials', label: '试用', format: 'int' },
        { key: 'paid', label: '付费转化', format: 'int' },
        { key: 'retained', label: '留存新增', format: 'int' }
      ],
      searchFields: ['tier', 'source', 'plan', 'month'],
      kpiDefs: [
        { id: 'mrr', label: 'MRR', measure: 'mrr', agg: 'sum', format: 'currency', invert: false },
        { id: 'newCustomers', label: '新增客户', measure: 'newCustomers', agg: 'sum', format: 'int', invert: false },
        { id: 'churnRate', label: '流失率', measure: 'churnRate', agg: 'ratio', format: 'pct', invert: true },
        { id: 'nps', label: 'NPS', measure: 'nps', agg: 'wavg', format: 'number', invert: false }
      ],
      defaults: {
        trendMetric: 'mrr',
        barDim: 'plan',
        barGroup: 'tier',
        donutDim: 'source',
        bubbleX: 'mrr',
        bubbleY: 'nps',
        bubbleSize: 'newCustomers',
        heatMetric: 'mrr',
        heatRow: 'tier'
      },
      funnel: [
        { id: 'leads', label: '线索', field: 'leads' },
        { id: 'trials', label: '试用', field: 'trials' },
        { id: 'paid', label: '付费', field: 'paid' },
        { id: 'retained', label: '留存', field: 'retained' }
      ],
      records: generateSaas()
    };
  }

  var EV_MARKETS = ['中国', '欧洲', '北美', '亚太其他', '中东', '拉美'];
  var EV_MODELS = ['紧凑轿车', '中型轿车', '旗舰轿车', '紧凑SUV', '中型SUV', '旗舰SUV', 'MPV', '皮卡'];
  var EV_POWERTRAINS = ['纯电', '插混', '增程'];
  var EV_PRICE = {
    '紧凑轿车': 129800, '中型轿车': 189800, '旗舰轿车': 336800, '紧凑SUV': 158800,
    '中型SUV': 229800, '旗舰SUV': 372800, 'MPV': 249800, '皮卡': 206800
  };
  var EV_MODEL_VOL = {
    '紧凑轿车': 1.18, '中型轿车': 1.05, '旗舰轿车': 0.42, '紧凑SUV': 1.32,
    '中型SUV': 1.22, '旗舰SUV': 0.5, 'MPV': 0.7, '皮卡': 0.58
  };
  var EV_MARKET_VOL = { '中国': 2.55, '欧洲': 1.12, '北美': 0.96, '亚太其他': 0.78, '中东': 0.52, '拉美': 0.46 };
  var EV_MARKET_PRICE = { '中国': 0.92, '欧洲': 1.14, '北美': 1.1, '亚太其他': 0.98, '中东': 1.06, '拉美': 0.9 };

  function evComboOk(market, model, powertrain) {
    if (powertrain === '增程' && market !== '中国' && market !== '中东') return false;
    if (model === '皮卡' && (market === '欧洲' || market === '亚太其他')) return false;
    if (model === 'MPV' && market === '北美' && powertrain !== '纯电') return false;
    if (model === '旗舰轿车' && market === '拉美' && powertrain === '插混') return false;
    if (powertrain === '增程' && (model === '旗舰轿车' || model === '皮卡') && market === '中东') return false;
    return true;
  }

  function generateEv() {
    var rng = rngOf(20240311);
    var records = [];
    var quarters = [];
    var y, q, qi, mi, di, pi;
    for (y = 2023; y <= 2025; y++) {
      for (q = 1; q <= 4; q++) quarters.push(y + 'Q' + q);
    }
    for (qi = 0; qi < quarters.length; qi++) {
      var quarter = quarters[qi];
      var year = +quarter.slice(0, 4);
      var qn = +quarter.slice(5, 6);
      var yoy = year === 2023 ? 1 : year === 2024 ? 1.24 : 1.51;
      var qSeason = qn === 1 ? 0.86 : qn === 2 ? 0.98 : qn === 3 ? 1.04 : 1.3;
      var dayTrend = 44 - qi * 1.55;
      for (mi = 0; mi < EV_MARKETS.length; mi++) {
        var market = EV_MARKETS[mi];
        for (di = 0; di < EV_MODELS.length; di++) {
          var model = EV_MODELS[di];
          for (pi = 0; pi < EV_POWERTRAINS.length; pi++) {
            var powertrain = EV_POWERTRAINS[pi];
            if (!evComboOk(market, model, powertrain)) continue;
            var ptVol = 1;
            if (powertrain === '纯电') ptVol = (market === '欧洲' || market === '中国') ? 1.18 : 1.05;
            if (powertrain === '插混') ptVol = (market === '北美' || market === '中东') ? 1.12 : 0.92;
            if (powertrain === '增程') ptVol = market === '中国' ? 1.08 : 0.7;
            if (model === '皮卡' && market === '北美') ptVol *= 1.35;
            if (model === 'MPV' && market === '中国') ptVol *= 1.4;
            if ((model === '紧凑SUV' || model === '中型SUV') && qn === 4) ptVol *= 1.06;
            var noise = 0.9 + rng() * 0.2;
            var deliveries = Math.max(8, Math.round(
              86 * EV_MARKET_VOL[market] * EV_MODEL_VOL[model] * ptVol * yoy * qSeason * noise
            ));
            var price = EV_PRICE[model] * EV_MARKET_PRICE[market];
            if (powertrain === '插混') price *= 0.97;
            if (powertrain === '增程') price *= 0.99;
            if (year === 2024) price *= 0.985;
            if (year === 2025) price *= 0.968;
            price *= 0.985 + rng() * 0.03;
            var avgPrice = Math.round(price);
            var marginRate = 0.11;
            if (model.indexOf('旗舰') >= 0) marginRate = 0.168;
            else if (model.indexOf('中型') >= 0 || model === 'MPV') marginRate = 0.138;
            else if (model === '皮卡') marginRate = 0.126;
            if (powertrain === '纯电') marginRate += 0.012;
            if (powertrain === '插混') marginRate -= 0.008;
            if (market === '欧洲') marginRate -= 0.01;
            if (market === '中国') marginRate += 0.006;
            if (year === 2025) marginRate += 0.008;
            marginRate *= 0.95 + rng() * 0.1;
            var unitMargin = Math.round(avgPrice * DD.clamp(marginRate, 0.06, 0.24));
            var deliveryDays = dayTrend;
            if (market === '中国') deliveryDays -= 4;
            if (market === '欧洲' || market === '北美') deliveryDays += 5;
            if (qn === 4) deliveryDays += 3.5;
            if (qn === 1) deliveryDays -= 1.2;
            if (model.indexOf('旗舰') >= 0) deliveryDays += 4;
            deliveryDays += (rng() - 0.5) * 3.2;
            deliveryDays = round1(DD.clamp(deliveryDays, 12, 62));
            var bookings = deliveries + Math.max(2, Math.round(deliveries * (0.08 + rng() * 0.14)));
            var testdrives = bookings + Math.max(3, Math.round(bookings * (0.35 + rng() * 0.28)));
            var inquiries = testdrives + Math.max(6, Math.round(testdrives * (0.7 + rng() * 0.55)));
            if (market === '中国') inquiries = Math.round(inquiries * 1.12);
            records.push({
              quarter: quarter,
              market: market,
              model: model,
              powertrain: powertrain,
              deliveries: deliveries,
              avgPrice: avgPrice,
              unitMargin: unitMargin,
              deliveryDays: deliveryDays,
              inquiries: inquiries,
              testdrives: testdrives,
              bookings: bookings
            });
          }
        }
      }
    }
    return records;
  }

  function evDataset() {
    return {
      id: 'ev',
      name: '新能源车企全球销量',
      seed: 20240311,
      timeField: 'quarter',
      timeGrain: 'quarter',
      currency: 'CNY',
      dimensions: [
        { key: 'market', label: '市场' },
        { key: 'model', label: '车型' },
        { key: 'powertrain', label: '动力类型' }
      ],
      measures: [
        { key: 'deliveries', label: '交付量', format: 'int' },
        { key: 'avgPrice', label: '均价', format: 'currency' },
        { key: 'unitMargin', label: '单车毛利', format: 'currency' },
        { key: 'deliveryDays', label: '交付周期', format: 'number' },
        { key: 'inquiries', label: '问询', format: 'int' },
        { key: 'testdrives', label: '试驾', format: 'int' },
        { key: 'bookings', label: '订单', format: 'int' }
      ],
      searchFields: ['market', 'model', 'powertrain', 'quarter'],
      kpiDefs: [
        { id: 'deliveries', label: '交付量', measure: 'deliveries', agg: 'sum', format: 'int', invert: false },
        { id: 'avgPrice', label: '均价', measure: 'avgPrice', agg: 'wavg', format: 'currency', invert: false },
        { id: 'unitMargin', label: '单车毛利', measure: 'unitMargin', agg: 'wavg', format: 'currency', invert: false },
        { id: 'deliveryDays', label: '交付周期', measure: 'deliveryDays', agg: 'wavg', format: 'number', invert: true }
      ],
      defaults: {
        trendMetric: 'deliveries',
        barDim: 'model',
        barGroup: 'powertrain',
        donutDim: 'market',
        bubbleX: 'deliveries',
        bubbleY: 'unitMargin',
        bubbleSize: 'deliveries',
        heatMetric: 'deliveries',
        heatRow: 'market'
      },
      funnel: [
        { id: 'inquiries', label: '问询', field: 'inquiries' },
        { id: 'testdrives', label: '试驾', field: 'testdrives' },
        { id: 'bookings', label: '预订', field: 'bookings' },
        { id: 'deliveries', label: '交付', field: 'deliveries' }
      ],
      records: generateEv()
    };
  }

  function presets() {
    return {
      ecommerce: ecommerceDataset(),
      saas: saasDataset(),
      ev: evDataset()
    };
  }

  function cellValue(row, key, idx) {
    if (row == null) return '';
    if (Array.isArray(row)) return row[idx];
    return row[key];
  }

  function parseCSV(text) {
    var s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var rawRows = [];
    var row = [];
    var field = '';
    var i = 0;
    var inQuotes = false;
    var sawAny = false;

    function endField() {
      row.push(field);
      field = '';
    }
    function endRow() {
      endField();
      rawRows.push(row);
      row = [];
    }

    while (i < s.length) {
      var c = s.charAt(i);
      sawAny = true;
      if (inQuotes) {
        if (c === '"') {
          if (s.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i += 1; continue;
        }
        field += c; i += 1; continue;
      }
      if (c === '"') { inQuotes = true; i += 1; continue; }
      if (c === ',') { endField(); i += 1; continue; }
      if (c === '\r') {
        if (s.charAt(i + 1) === '\n') i += 1;
        endRow(); i += 1; continue;
      }
      if (c === '\n') { endRow(); i += 1; continue; }
      field += c; i += 1;
    }
    if (sawAny && (field.length || row.length || inQuotes)) endRow();
    while (rawRows.length && rawRows[rawRows.length - 1].length === 1 && rawRows[rawRows.length - 1][0] === '') {
      rawRows.pop();
    }

    var headers = rawRows.length ? rawRows[0].map(function (h, idx) {
      var name = String(h == null ? '' : h).trim();
      return name || ('col' + (idx + 1));
    }) : [];
    var body = [];
    var r, cidx, line, src;
    for (r = 1; r < rawRows.length; r++) {
      src = rawRows[r];
      if (src.length === 1 && src[0] === '') continue;
      line = {};
      for (cidx = 0; cidx < headers.length; cidx++) {
        line[headers[cidx]] = cidx < src.length ? src[cidx] : '';
      }
      body.push(line);
    }
    return { headers: headers, rows: body, delimiter: ',' };
  }

  function isNumericValue(v) {
    if (v == null) return false;
    var s = String(v).trim();
    if (!s) return false;
    s = s.replace(/,/g, '').replace(/^[$¥€£]/, '').replace(/%$/, '');
    if (!s) return false;
    return isFinite(Number(s));
  }

  function toNumber(v) {
    if (typeof v === 'number') return v;
    var s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    var pct = /%$/.test(s);
    s = s.replace(/,/g, '').replace(/^[$¥€£]/, '').replace(/%$/, '');
    var n = Number(s);
    if (!isFinite(n)) return 0;
    return pct ? n / 100 : n;
  }

  function looksLikeTimeHeader(key) {
    var k = String(key || '').toLowerCase();
    return k === 'date' || k === 'month' || k === 'quarter' || k === 'time' ||
      k === 'day' || k === 'week' || k === 'datetime' || k === 'period' ||
      k === '日期' || k === '月份' || k === '季度' || k === '时间';
  }

  function looksLikeTimeValue(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return false;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
    if (/^\d{4}\/\d{1,2}\/\d{1,2}/.test(s)) return true;
    if (/^\d{4}-\d{2}$/.test(s)) return true;
    if (/^\d{4}Q[1-4]$/i.test(s)) return true;
    if (/^\d{4}-Q[1-4]$/i.test(s)) return true;
    return false;
  }

  function inferTimeGrain(values) {
    var quarter = 0, month = 0, day = 0, n = 0, i, s;
    for (i = 0; i < values.length; i++) {
      s = String(values[i] == null ? '' : values[i]).trim();
      if (!s) continue;
      n += 1;
      if (/^\d{4}-?Q[1-4]$/i.test(s)) quarter += 1;
      else if (/^\d{4}-\d{2}$/.test(s)) month += 1;
      else if (looksLikeTimeValue(s)) day += 1;
    }
    if (!n) return 'day';
    if (quarter / n >= 0.6) return 'quarter';
    if (month / n >= 0.6) return 'month';
    return 'day';
  }

  function inferSchema(headers, rows) {
    headers = headers || [];
    rows = rows || [];
    var fields = [];
    var c, r, key, values, nonEmpty, numeric, timed, uniqMap, uniqCount, raw, s, role, type;
    for (c = 0; c < headers.length; c++) {
      key = headers[c];
      values = [];
      nonEmpty = 0;
      numeric = 0;
      timed = 0;
      uniqMap = {};
      uniqCount = 0;
      for (r = 0; r < rows.length; r++) {
        raw = cellValue(rows[r], key, c);
        s = raw == null ? '' : String(raw).trim();
        values.push(s);
        if (!s) continue;
        nonEmpty += 1;
        if (isNumericValue(s) && !looksLikeTimeValue(s)) numeric += 1;
        if (looksLikeTimeValue(s)) timed += 1;
        if (!uniqMap[s]) { uniqMap[s] = 1; uniqCount += 1; }
      }
      role = 'dimension';
      type = 'string';
      if (looksLikeTimeHeader(key) || (nonEmpty && timed / nonEmpty >= 0.7)) {
        role = 'time';
        type = inferTimeGrain(values) === 'day' ? 'date' : 'string';
      } else if (nonEmpty && numeric / nonEmpty >= 0.8) {
        role = 'measure';
        type = 'number';
      }
      fields.push({ key: key, label: key, role: role, type: type });
    }
    return { fields: fields };
  }

  function csvEscape(value) {
    var s = value == null ? '' : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(records, fields) {
    records = records || [];
    var keys;
    if (fields && fields.length) {
      keys = fields.map(function (f) { return typeof f === 'string' ? f : f.key; });
    } else if (records.length) {
      keys = Object.keys(records[0]);
    } else {
      keys = [];
    }
    var lines = [keys.map(csvEscape).join(',')];
    var i, k, rec, cols;
    for (i = 0; i < records.length; i++) {
      rec = records[i] || {};
      cols = [];
      for (k = 0; k < keys.length; k++) cols.push(csvEscape(rec[keys[k]]));
      lines.push(cols.join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  function guessFormat(key, values) {
    var k = String(key || '').toLowerCase();
    if (/rate|pct|percent|ratio|marginrate|returnrate|churn/.test(k)) return 'pct';
    if (/price|revenue|mrr|aov|margin|amount|sales|gmv|cost|profit|销售额|营收|均价/.test(k)) return 'currency';
    var ints = 0, n = 0, i;
    for (i = 0; i < values.length; i++) {
      if (!isNumericValue(values[i])) continue;
      n += 1;
      if (Math.abs(toNumber(values[i]) - Math.round(toNumber(values[i]))) < 1e-9) ints += 1;
    }
    if (n && ints / n >= 0.9) return 'int';
    return 'number';
  }

  function knownFunnel(keys) {
    var set = {};
    var i, c, s, stages, ok;
    for (i = 0; i < keys.length; i++) set[keys[i]] = 1;
    var candidates = [
      [
        { id: 'sessions', label: '会话', field: 'sessions' },
        { id: 'carts', label: '加购', field: 'carts' },
        { id: 'checkouts', label: '结算', field: 'checkouts' },
        { id: 'orders', label: '下单', field: 'orders' }
      ],
      [
        { id: 'leads', label: '线索', field: 'leads' },
        { id: 'trials', label: '试用', field: 'trials' },
        { id: 'paid', label: '付费', field: 'paid' }
      ],
      [
        { id: 'inquiries', label: '问询', field: 'inquiries' },
        { id: 'testdrives', label: '试驾', field: 'testdrives' },
        { id: 'bookings', label: '预订', field: 'bookings' },
        { id: 'deliveries', label: '交付', field: 'deliveries' }
      ]
    ];
    for (c = 0; c < candidates.length; c++) {
      stages = candidates[c];
      ok = true;
      for (s = 0; s < stages.length; s++) {
        if (!set[stages[s].field]) { ok = false; break; }
      }
      if (ok) return stages;
    }
    return null;
  }

  function meanOf(records, key) {
    if (!records.length) return 0;
    var s = 0, i;
    for (i = 0; i < records.length; i++) s += Number(records[i][key]) || 0;
    return s / records.length;
  }

  function fromCSV(text, name) {
    var parsed = parseCSV(text);
    var schema = inferSchema(parsed.headers, parsed.rows);
    var fields = schema.fields;
    var timeField = '';
    var timeGrain = 'day';
    var dimensions = [];
    var measures = [];
    var searchFields = [];
    var i, f, rec, key, raw, r;
    for (i = 0; i < fields.length; i++) {
      f = fields[i];
      if (f.role === 'time' && !timeField) {
        timeField = f.key;
        timeGrain = inferTimeGrain(parsed.rows.map(function (row) { return row[f.key]; }));
      } else if (f.role === 'measure') {
        measures.push({
          key: f.key,
          label: f.label,
          format: guessFormat(f.key, parsed.rows.map(function (row) { return row[f.key]; }))
        });
      } else if (f.role === 'dimension') {
        dimensions.push({ key: f.key, label: f.label });
        searchFields.push(f.key);
      }
    }
    if (!timeField && parsed.headers.length) {
      timeField = parsed.headers[0];
      timeGrain = 'day';
    }
    if (timeField) searchFields.unshift(timeField);

    var records = [];
    for (r = 0; r < parsed.rows.length; r++) {
      rec = {};
      for (i = 0; i < fields.length; i++) {
        key = fields[i].key;
        raw = parsed.rows[r][key];
        rec[key] = fields[i].role === 'measure' ? toNumber(raw) : (raw == null ? '' : String(raw).trim());
      }
      records.push(rec);
    }

    if (!measures.length) {
      measures.push({ key: '_count', label: '计数', format: 'int' });
      for (i = 0; i < records.length; i++) records[i]._count = 1;
    }
    if (!dimensions.length) {
      var fallbackDim = parsed.headers.filter(function (h) { return h !== timeField; })[0] || timeField || 'dim';
      dimensions.push({ key: fallbackDim, label: fallbackDim });
    }

    var kpiDefs = [];
    for (i = 0; i < Math.min(4, measures.length); i++) {
      var m = measures[i];
      kpiDefs.push({
        id: m.key,
        label: m.label,
        measure: m.key,
        agg: m.format === 'pct' ? 'avg' : 'sum',
        format: m.format === 'currency' ? 'currency' : m.format,
        invert: /churn|return|delay|days|cost/.test(String(m.key).toLowerCase())
      });
    }

    var dim0 = dimensions[0].key;
    var dim1 = dimensions[1] ? dimensions[1].key : dim0;
    var m0 = measures[0].key;
    var m1 = measures[1] ? measures[1].key : m0;
    var m2 = measures[2] ? measures[2].key : m0;
    var funnel = knownFunnel(parsed.headers);
    if (!funnel) {
      if (dimensions.length) {
        var dimKey = dim0;
        var dimTotals = {};
        for (i = 0; i < records.length; i++) {
          var dimName = String(records[i][dimKey] == null ? '' : records[i][dimKey]);
          dimTotals[dimName] = (dimTotals[dimName] || 0) + (Number(records[i][m0]) || 0);
        }
        var dimRanked = Object.keys(dimTotals).sort(function (a, b) { return dimTotals[b] - dimTotals[a]; }).slice(0, 4);
        funnel = dimRanked.map(function (name) {
          return { id: name, label: name, field: dimKey, dimValue: name };
        });
      } else {
        var baseKey = measures[0].key;
        for (i = 0; i < records.length; i++) {
          var base = Number(records[i][baseKey]) || 0;
          records[i]._stageVisit = round2(base * 1.8 + 4);
          records[i]._stageIntent = round2(base * 1.25 + 2);
          records[i]._stageConvert = base;
        }
        funnel = [
          { id: '_stageVisit', label: '访问', field: '_stageVisit' },
          { id: '_stageIntent', label: '意向', field: '_stageIntent' },
          { id: '_stageConvert', label: '转化', field: '_stageConvert' }
        ];
      }
    }

    return {
      id: 'csv',
      name: name || '导入数据',
      seed: 0,
      timeField: timeField,
      timeGrain: timeGrain,
      currency: 'USD',
      dimensions: dimensions,
      measures: measures,
      searchFields: searchFields,
      kpiDefs: kpiDefs,
      defaults: {
        trendMetric: m0,
        barDim: dim0,
        barGroup: dim1,
        donutDim: dim0,
        bubbleX: m0,
        bubbleY: m1,
        bubbleSize: m2,
        heatMetric: m0,
        heatRow: dim0
      },
      funnel: funnel,
      records: records
    };
  }

  DD.Data = {
    presets: presets,
    parseCSV: parseCSV,
    inferSchema: inferSchema,
    fromCSV: fromCSV,
    toCSV: toCSV
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
