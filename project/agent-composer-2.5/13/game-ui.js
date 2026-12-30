import {
  GLASS_MAX_ML,
  POUR_RATE_ML_PER_SEC,
  INGREDIENTS,
  RECIPES,
  pourIngredient,
  totalMl,
  scoreCocktail,
  getRecipeById,
} from './game-logic.js';

const GARNISH_LABELS = {
  lime_wedge: '青柠角',
  mint_sprig: '薄荷叶',
  orange_peel: '橙皮',
  cherry: '樱桃',
};

const ICE_LABELS = { cube: '冰块', crushed: '碎冰', large: '大冰块' };

const CUSTOMERS = [
  { name: 'Alex', line: '今晚只想听 Saxophone，还有一杯像样的金汤力。' },
  { name: 'Mira', line: '厨子刚下班——给我尼格罗尼，苦一点才叫活着。' },
  { name: 'Jun', line: '哈瓦那的回忆：自由古巴，可乐要满泡。' },
  { name: 'Sofia', line: '玛格丽特，盐边别手抖。' },
  { name: 'Oliver', line: '莫吉托要碎冰，薄荷拍香。' },
  { name: 'Eva', line: '古典威士忌，一块大德冰，谢谢。' },
];

export function createGame(root) {
  const canvas = root.querySelector('#glass-canvas');
  const ctx = canvas.getContext('2d');
  const customerPanel = root.querySelector('#customer-panel');
  const shelfPanel = root.querySelector('#shelf-panel');
  const recipeBook = root.querySelector('#recipe-book');
  const recipePages = root.querySelector('#recipe-pages');
  const mlDisplay = root.querySelector('#ml-display');
  const overflowWarn = root.querySelector('#overflow-warn');
  const feedback = root.querySelector('#feedback');
  const statsEl = root.querySelector('#stats');

  let glass = emptyGlass();
  let pouringId = null;
  let lastFrame = performance.now();
  let bubbles = [];
  let iceBodies = [];
  let animStir = 0;
  let animShake = 0;
  let streamPhase = 0;
  let order = null;
  let reputation = 3;
  let totalTips = 0;
  let recipeIndex = 0;

  function emptyGlass() {
    return { layers: [], ice: [], garnishes: [], rim: null, overflow: false, stirred: false, shaken: false };
  }

  function renderRecipeBook() {
    recipePages.innerHTML = RECIPES.map((r, i) => {
      const ing = r.ingredients
        .map((x) => `${INGREDIENTS[x.id].name} ${x.ml}ml`)
        .join(' · ');
      const garnish = r.garnishes.map((g) => GARNISH_LABELS[g] || g).join('、') || '无';
      const ice = r.ice ? ICE_LABELS[r.ice] : '—';
      const rim = r.rim === 'salt' ? '盐边' : '—';
      return `<article class="recipe-page ${i === recipeIndex ? 'active' : ''}" data-index="${i}">
        <h3>${r.name} <span>${r.nameEn}</span></h3>
        <p class="ing">${ing}</p>
        <p>冰：${ice} · 装饰：${garnish}${r.rim ? ` · 杯口：${rim}` : ''}</p>
      </article>`;
    }).join('');
  }

  function newOrder() {
    const recipe = RECIPES[Math.floor(Math.random() * RECIPES.length)];
    const c = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)];
    order = { recipeId: recipe.id, customer: c };
    customerPanel.innerHTML = `
      <div class="customer">
        <strong>${c.name}</strong>
        <p class="dialogue">「${c.line}」</p>
        <p class="order">点单：<em>${recipe.name}</em>（${recipe.nameEn}）</p>
      </div>`;
  }

  function buildShelf() {
    const ids = Object.keys(INGREDIENTS);
    shelfPanel.innerHTML = `
      <p class="shelf-hint">按住酒瓶向杯中倒酒</p>
      <div class="bottles">${ids
        .map(
          (id) =>
            `<button type="button" class="bottle" data-ing="${id}" aria-label="${INGREDIENTS[id].name}">${INGREDIENTS[id].name}</button>`,
        )
        .join('')}</div>
      <div class="tools">
        <button type="button" id="btn-ice-cube">+冰块</button>
        <button type="button" id="btn-ice-crushed">+碎冰</button>
        <button type="button" id="btn-ice-large">+大冰</button>
        <button type="button" id="btn-stir">搅拌 Stir</button>
        <button type="button" id="btn-shake">摇壶 Shake</button>
        <button type="button" id="btn-rim-salt">盐边</button>
      </div>
      <div class="garnish-row">
        <button type="button" data-garnish="lime_wedge">青柠</button>
        <button type="button" data-garnish="mint_sprig">薄荷</button>
        <button type="button" data-garnish="orange_peel">橙皮</button>
        <button type="button" data-garnish="cherry">樱桃</button>
      </div>
      <button type="button" class="serve-btn" id="btn-serve">呈给客人 Serve</button>
      <button type="button" class="dump-btn" id="btn-dump">倒掉重调</button>`;

    shelfPanel.querySelectorAll('.bottle').forEach((btn) => {
      const id = btn.dataset.ing;
      const start = () => {
        pouringId = id;
      };
      const stop = () => {
        pouringId = null;
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        start();
      });
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('pointerleave', stop);
    });

    shelfPanel.querySelector('#btn-ice-cube')?.addEventListener('click', () => addIce('cube'));
    shelfPanel.querySelector('#btn-ice-crushed')?.addEventListener('click', () => addIce('crushed'));
    shelfPanel.querySelector('#btn-ice-large')?.addEventListener('click', () => addIce('large'));
    shelfPanel.querySelector('#btn-stir')?.addEventListener('click', () => {
      animStir = 1;
      glass.stirred = true;
    });
    shelfPanel.querySelector('#btn-shake')?.addEventListener('click', () => {
      animShake = 1;
      glass.shaken = true;
    });
    shelfPanel.querySelector('#btn-rim-salt')?.addEventListener('click', () => {
      glass = { ...glass, rim: 'salt' };
    });
    shelfPanel.querySelectorAll('[data-garnish]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!glass.garnishes.includes(b.dataset.garnish)) {
          glass = { ...glass, garnishes: [...glass.garnishes, b.dataset.garnish] };
        }
      });
    });
    shelfPanel.querySelector('#btn-serve')?.addEventListener('click', serve);
    shelfPanel.querySelector('#btn-dump')?.addEventListener('click', dumpGlass);
  }

  function addIce(type) {
    glass = { ...glass, ice: [...glass.ice, type] };
    syncIceBodies();
  }

  function syncIceBodies() {
    const level = liquidTopY();
    iceBodies = glass.ice.map((type, i) => ({
      type,
      x: 130 + (i % 4) * 18 + Math.random() * 8,
      y: level - 8 - (Math.floor(i / 4)) * 12,
      vx: 0,
      vy: 0,
      w: type === 'large' ? 22 : type === 'crushed' ? 10 : 14,
      h: type === 'large' ? 22 : type === 'crushed' ? 8 : 14,
    }));
  }

  function resetGlass() {
    glass = emptyGlass();
    bubbles = [];
    iceBodies = [];
    overflowWarn.hidden = true;
  }

  function dumpGlass() {
    resetGlass();
    feedback.textContent = '';
  }

  function serve() {
    if (!order) return;
    const recipe = getRecipeById(order.recipeId);
    const result = scoreCocktail(recipe, glass);
    totalTips += result.tip;
    reputation = Math.min(5, Math.max(1, reputation + (result.score >= 85 ? 0.3 : result.score < 50 ? -0.5 : 0)));
    feedback.innerHTML = `<strong>${result.score} 分</strong> · 小费 +$${result.tip}<br>${result.comment}`;
    statsEl.textContent = `口碑 ${reputation.toFixed(1)} ★ · 累计小费 $${totalTips}`;
    resetGlass();
    newOrder();
  }

  function spawnBubbles(count) {
    for (let i = 0; i < count; i++) {
      bubbles.push({
        x: 120 + Math.random() * 80,
        y: liquidTopY() + 20 + Math.random() * 40,
        r: 1 + Math.random() * 2.5,
        vy: -0.4 - Math.random() * 0.8,
        life: 1,
      });
    }
  }

  function mixColor(layers) {
    if (!layers.length) return 'rgba(40,30,20,0.2)';
    let r = 0,
      g = 0,
      b = 0,
      w = 0;
    for (const l of layers) {
      const hex = l.color.replace('#', '');
      const lr = parseInt(hex.slice(0, 2), 16);
      const lg = parseInt(hex.slice(2, 4), 16);
      const lb = parseInt(hex.slice(4, 6), 16);
      r += lr * l.ml;
      g += lg * l.ml;
      b += lb * l.ml;
      w += l.ml;
    }
    r = Math.round(r / w);
    g = Math.round(g / w);
    b = Math.round(b / w);
    return `rgb(${r},${g},${b})`;
  }

  function glassPath() {
    ctx.beginPath();
    ctx.moveTo(100, 70);
    ctx.lineTo(220, 70);
    ctx.quadraticCurveTo(230, 200, 205, 365);
    ctx.lineTo(115, 365);
    ctx.quadraticCurveTo(90, 200, 100, 70);
    ctx.closePath();
  }

  function liquidTopY() {
    const vol = totalMl(glass);
    const ratio = Math.min(1, vol / GLASS_MAX_ML);
    const bottom = 355;
    const top = 95;
    const wave = Math.sin(streamPhase * 0.08) * 2 * ratio;
    return bottom - (bottom - top) * ratio + wave;
  }

  function drawGlass() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#251810');
    grad.addColorStop(1, '#120c08');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    glassPath();
    ctx.save();
    ctx.clip();

    const topY = liquidTopY();
    const bottom = 358;
    if (totalMl(glass) > 0) {
      const lg = ctx.createLinearGradient(0, topY, 0, bottom);
      const c = mixColor(glass.layers);
      lg.addColorStop(0, c);
      lg.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(108, topY);
      for (let x = 108; x <= 212; x += 4) {
        ctx.lineTo(x, topY + Math.sin((x + streamPhase) * 0.05) * 3);
      }
      ctx.lineTo(205, bottom);
      ctx.lineTo(115, bottom);
      ctx.closePath();
      ctx.fill();
    }

    for (const b of bubbles) {
      ctx.fillStyle = `rgba(255,255,255,${b.life * 0.55})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const ice of iceBodies) {
      ctx.fillStyle = 'rgba(220,235,255,0.75)';
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(ice.x, ice.y, ice.w, ice.h);
      ctx.strokeRect(ice.x, ice.y, ice.w, ice.h);
    }

    if (glass.rim === 'salt') {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(160, 72, 58, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    glassPath();
    ctx.strokeStyle = 'rgba(244,232,208,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

  ctx.save();
  ctx.translate(160, 40);
  if (animShake > 0) ctx.rotate(Math.sin(streamPhase * 0.4) * 0.08 * animShake);
  if (animStir > 0) ctx.rotate(Math.sin(streamPhase * 0.15) * 0.04 * animStir);
  ctx.restore();

    for (const g of glass.garnishes) {
      const idx = glass.garnishes.indexOf(g);
      ctx.fillStyle = g === 'mint_sprig' ? '#4a8a50' : g === 'orange_peel' ? '#e89030' : g === 'cherry' ? '#c02030' : '#9acd32';
      ctx.beginPath();
      ctx.arc(145 + idx * 18, 62 - idx * 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (pouringId) {
      drawStream(pouringId);
    }

    ctx.fillStyle = 'rgba(244,232,208,0.85)';
    ctx.font = '13px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(totalMl(glass))} / ${GLASS_MAX_ML} ml`, 160, 395);

    for (let i = 0; i <= 3; i++) {
      const y = 95 + ((355 - 95) / 3) * i;
      const ml = GLASS_MAX_ML - (GLASS_MAX_ML / 3) * i;
      ctx.strokeStyle = 'rgba(201,162,39,0.2)';
      ctx.beginPath();
      ctx.moveTo(92, y);
      ctx.lineTo(98, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(201,162,39,0.35)';
      ctx.font = '10px Georgia';
      ctx.textAlign = 'right';
      ctx.fillText(`${ml}`, 88, y + 3);
    }
  }

  function drawStream(ingredientId) {
    const meta = INGREDIENTS[ingredientId];
    const startX = 280;
    const startY = 30;
    const endX = 160 + Math.sin(streamPhase * 0.2) * 8;
    const endY = liquidTopY() - 5;
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(startX - 40, startY + 60, endX + 50, endY - 40, endX, endY);
    ctx.stroke();
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(endX, endY, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    streamPhase += 1;

    if (pouringId) {
      const delta = POUR_RATE_ML_PER_SEC * dt;
      const before = totalMl(glass);
      const res = pourIngredient(glass, pouringId, delta);
      glass = res.glass;
      if (res.poured > 0 && INGREDIENTS[pouringId].carbonated) spawnBubbles(3);
      if (glass.overflow || (before < GLASS_MAX_ML && totalMl(glass) >= GLASS_MAX_ML && res.poured < delta)) {
        overflowWarn.hidden = false;
      }
    }

    const level = liquidTopY();
    for (const ice of iceBodies) {
      const targetY = level - ice.h * 0.6;
      ice.y += (targetY - ice.y) * 0.12;
      if (animStir > 0 || animShake > 0) {
        ice.vx += (Math.random() - 0.5) * 0.6;
        ice.x += ice.vx;
        ice.vx *= 0.85;
        ice.x = Math.max(118, Math.min(188 - ice.w, ice.x));
      }
    }

    bubbles = bubbles.filter((b) => {
      b.y += b.vy;
      b.life -= 0.008;
      return b.life > 0 && b.y > liquidTopY() - 30;
    });

    animStir = Math.max(0, animStir - dt * 0.8);
    animShake = Math.max(0, animShake - dt * 0.6);

    mlDisplay.textContent = `${Math.round(totalMl(glass))} ml`;
    drawGlass();
    requestAnimationFrame(tick);
  }

  root.querySelector('#btn-recipe-toggle')?.addEventListener('click', () => {
    recipeBook.classList.toggle('open');
  });
  root.querySelector('#btn-recipe-prev')?.addEventListener('click', () => {
    recipeIndex = (recipeIndex - 1 + RECIPES.length) % RECIPES.length;
    renderRecipeBook();
  });
  root.querySelector('#btn-recipe-next')?.addEventListener('click', () => {
    recipeIndex = (recipeIndex + 1) % RECIPES.length;
    renderRecipeBook();
  });

  renderRecipeBook();
  buildShelf();
  newOrder();
  statsEl.textContent = `口碑 ${reputation.toFixed(1)} ★ · 累计小费 $${totalTips}`;
  requestAnimationFrame(tick);

  return {
    getGlass: () => glass,
    pour: (id, ml) => {
      glass = pourIngredient(glass, id, ml).glass;
    },
    reset: resetGlass,
    serve,
    getOrder: () => order,
  };
}