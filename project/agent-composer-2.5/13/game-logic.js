/** @typedef {{ id: string, name: string, nameEn: string, ingredients: { id: string, ml: number }[], ice: 'cube'|'crushed'|'large'|null, garnishes: string[], rim?: string }} Recipe */
/** @typedef {{ id: string, ml: number, color: string, carbonated?: boolean, density?: number }} PourLayer */
/** @typedef {{ layers: PourLayer[], ice: string[], garnishes: string[], rim: string|null, overflow: boolean, stirred: boolean, shaken: boolean }} GlassState */

export const GLASS_MAX_ML = 300;
export const POUR_RATE_ML_PER_SEC = 85;

/** @type {Record<string, { name: string, color: string, carbonated?: boolean, density?: number }>} */
export const INGREDIENTS = {
  gin: { name: '金酒', color: '#e8f4e8', density: 0.94 },
  tonic: { name: '汤力水', color: '#f5fff0', carbonated: true, density: 1.0 },
  white_rum: { name: '白朗姆酒', color: '#f7f5eb', density: 0.92 },
  lime_juice: { name: '青柠汁', color: '#c8e650', density: 1.03 },
  simple_syrup: { name: '糖浆', color: '#ffe8a8', density: 1.32 },
  soda: { name: '苏打水', color: '#f8ffff', carbonated: true, density: 1.0 },
  campari: { name: '金巴利', color: '#e82828', density: 1.06 },
  sweet_vermouth: { name: '甜味美思', color: '#8b1a1a', density: 1.05 },
  bourbon: { name: '波本威士忌', color: '#c8860a', density: 0.94 },
  bitters: { name: '安格斯图拉苦精', color: '#3d2817', density: 1.0 },
  tequila: { name: '龙舌兰', color: '#e8dcc8', density: 0.96 },
  triple_sec: { name: '君度', color: '#fff4d6', density: 0.98 },
  cola: { name: '可乐', color: '#2a1510', carbonated: true, density: 1.04 },
  dark_rum: { name: '朗姆酒', color: '#8b5a2b', density: 0.95 },
};

/** @type {Recipe[]} */
export const RECIPES = [
  {
    id: 'gin_tonic',
    name: '金汤力',
    nameEn: 'Gin & Tonic',
    ingredients: [
      { id: 'gin', ml: 50 },
      { id: 'tonic', ml: 150 },
    ],
    ice: 'cube',
    garnishes: ['lime_wedge'],
  },
  {
    id: 'mojito',
    name: '莫吉托',
    nameEn: 'Mojito',
    ingredients: [
      { id: 'white_rum', ml: 50 },
      { id: 'lime_juice', ml: 25 },
      { id: 'simple_syrup', ml: 20 },
      { id: 'soda', ml: 100 },
    ],
    ice: 'crushed',
    garnishes: ['mint_sprig'],
  },
  {
    id: 'negroni',
    name: '尼格罗尼',
    nameEn: 'Negroni',
    ingredients: [
      { id: 'gin', ml: 30 },
      { id: 'campari', ml: 30 },
      { id: 'sweet_vermouth', ml: 30 },
    ],
    ice: 'large',
    garnishes: ['orange_peel'],
  },
  {
    id: 'old_fashioned',
    name: '古典',
    nameEn: 'Old Fashioned',
    ingredients: [
      { id: 'bourbon', ml: 60 },
      { id: 'simple_syrup', ml: 10 },
      { id: 'bitters', ml: 2 },
    ],
    ice: 'large',
    garnishes: ['orange_peel'],
  },
  {
    id: 'margarita',
    name: '玛格丽特',
    nameEn: 'Margarita',
    ingredients: [
      { id: 'tequila', ml: 50 },
      { id: 'triple_sec', ml: 25 },
      { id: 'lime_juice', ml: 25 },
    ],
    ice: 'cube',
    garnishes: [],
    rim: 'salt',
  },
  {
    id: 'cuba_libre',
    name: '自由古巴',
    nameEn: 'Cuba Libre',
    ingredients: [
      { id: 'dark_rum', ml: 50 },
      { id: 'cola', ml: 120 },
      { id: 'lime_juice', ml: 15 },
    ],
    ice: 'cube',
    garnishes: ['lime_wedge'],
  },
];

/**
 * @param {GlassState} glass
 * @returns {number}
 */
export function totalMl(glass) {
  return glass.layers.reduce((s, l) => s + l.ml, 0);
}

/**
 * @param {GlassState} glass
 * @param {string} ingredientId
 * @param {number} deltaMl
 * @returns {{ glass: GlassState, poured: number, blocked: boolean }}
 */
export function pourIngredient(glass, ingredientId, deltaMl) {
  const meta = INGREDIENTS[ingredientId];
  if (!meta || deltaMl <= 0) return { glass, poured: 0, blocked: true };

  const current = totalMl(glass);
  const room = Math.max(0, GLASS_MAX_ML - current);
  let poured = Math.min(deltaMl, room);
  let overflow = glass.overflow;
  if (deltaMl > room && room <= 0) {
    overflow = true;
    return { glass: { ...glass, overflow }, poured: 0, blocked: true };
  }
  if (deltaMl > room) overflow = true;

  const layers = glass.layers.map((l) => ({ ...l }));
  const last = layers[layers.length - 1];
  if (last && last.id === ingredientId) {
    last.ml += poured;
  } else {
    layers.push({
      id: ingredientId,
      ml: poured,
      color: meta.color,
      carbonated: meta.carbonated,
      density: meta.density ?? 1,
    });
  }
  return {
    glass: { ...glass, layers, overflow },
    poured,
    blocked: poured < deltaMl && poured === 0,
  };
}

/**
 * @param {Recipe} recipe
 * @param {GlassState} glass
 */
export function scoreCocktail(recipe, glass) {
  const totals = {};
  for (const l of glass.layers) {
    totals[l.id] = (totals[l.id] || 0) + l.ml;
  }

  let ingredientScore = 0;
  let ratioScore = 0;
  const requiredIds = new Set(recipe.ingredients.map((i) => i.id));
  const presentIds = new Set(Object.keys(totals));

  let wrongExtra = false;
  for (const id of presentIds) {
    if (!requiredIds.has(id)) wrongExtra = true;
  }
  if (!wrongExtra) ingredientScore = 40;
  else ingredientScore = Math.max(0, 40 - 15 * [...presentIds].filter((id) => !requiredIds.has(id)).length);

  let ratioPenalty = 0;
  for (const req of recipe.ingredients) {
    const actual = totals[req.id] || 0;
    const err = Math.abs(actual - req.ml) / req.ml;
    ratioPenalty += err;
  }
  ratioScore = Math.max(0, 35 - ratioPenalty * 12);

  let iceScore = 0;
  const iceOk =
    (recipe.ice === 'crushed' && glass.ice.includes('crushed')) ||
    (recipe.ice === 'large' && glass.ice.includes('large')) ||
    (recipe.ice === 'cube' && glass.ice.length > 0);
  if (iceOk) iceScore = 10;

  let garnishScore = 0;
  const needed = new Set(recipe.garnishes);
  let garnishHits = 0;
  for (const g of glass.garnishes) {
    if (needed.has(g)) garnishHits++;
  }
  if (recipe.garnishes.length === 0) garnishScore = 10;
  else garnishScore = Math.round((garnishHits / recipe.garnishes.length) * 10);

  let rimScore = 0;
  if (recipe.rim) {
    rimScore = glass.rim === recipe.rim ? 5 : 0;
  } else {
    rimScore = 5;
  }

  let overflowPenalty = glass.overflow ? 15 : 0;
  const raw = ingredientScore + ratioScore + iceScore + garnishScore + rimScore - overflowPenalty;
  const score = Math.max(0, Math.min(100, Math.round(raw)));

  const comment =
    score >= 95
      ? '教科书级出品，IBA 看了都要鼓掌。'
      : score >= 80
        ? '客人抿了一口：「不错，不过左手再稳一点。」'
        : score >= 60
          ? '这杯酒的故事比味道更精彩——可惜客人要的是好喝。'
          : '酒吧经理默默把你的名字从排班表上划掉了。';

  const tip = Math.round((score / 100) * 28 + (score >= 90 ? 8 : 0));

  return { score, ingredientScore, ratioScore, iceScore, garnishScore, rimScore, overflowPenalty, comment, tip };
}

export function getRecipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function validateRecipesIBA() {
  const errors = [];
  const gt = RECIPES.find((r) => r.id === 'gin_tonic');
  if (!gt?.ingredients.some((i) => i.id === 'tonic')) {
    errors.push('Gin & Tonic must use tonic water, not soda');
  }
  if (gt?.ingredients.some((i) => i.id === 'soda')) {
    errors.push('Gin & Tonic must not list soda water');
  }
  const negroni = RECIPES.find((r) => r.id === 'negroni');
  if (negroni) {
    const [g, c, v] = negroni.ingredients;
    if (!(g.ml === c.ml && c.ml === v.ml)) {
      errors.push('Negroni should be 1:1:1');
    }
  }
  return errors;
}