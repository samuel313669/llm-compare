/** @typedef {{ token: string; logit: number }} Cand */

/** @param {[string, number][]} rows */
function L(rows) {
  return rows.map(([token, logit]) => ({ token, logit }));
}

/** @param {Cand[][]} steps */
function padSteps(steps, min = 12) {
  return steps.map((step, si) => {
    if (step.length >= min) return step;
    const out = step.map((c) => ({ ...c }));
    let k = 0;
    while (out.length < min) {
      out.push({ token: `§${si}_${k}`, logit: -2.2 - k * 0.15 });
      k += 1;
    }
    return out;
  });
}

function applyHistoryBias(candidates, generatedTokens, preset) {
  if (!generatedTokens.length) return candidates;
  const freq = new Map();
  for (const t of generatedTokens) freq.set(t, (freq.get(t) || 0) + 1);
  const last = generatedTokens[generatedTokens.length - 1];
  const prev = generatedTokens.length > 1 ? generatedTokens[generatedTokens.length - 2] : '';

  return candidates.map((c) => {
    let logit = c.logit;
    const n = freq.get(c.token) || 0;
    if (n > 0 && preset.loopTokens?.includes(c.token)) {
      logit += 1.1 + n * 0.45;
    }
    if (c.token === last && n >= 1) logit += 0.9;
    if (c.token === '再次' && (last === '出现' || prev === '信号')) logit += 1.3;
    if (c.token === 'again' && (last === 'echo' || prev === 'signal')) logit += 1.2;
    if (c.token === '的' && generatedTokens.filter((t) => t === '的').length >= 2) logit += 0.7;
    return { token: c.token, logit };
  });
}

const CN_SCIFI_STEPS = [
  L([
    ['的', 2.8], ['中', 2.1], ['里', 1.9], ['上', 1.5], ['向', 1.2], ['与', 0.9],
    ['突然', 0.6], ['缓缓', 0.4], ['再次', 0.2], ['被', -0.2], ['仿佛', -0.5], ['却', -0.8],
    ['航道', -1.1], ['星云', -1.3], ['未知', -1.5], ['寂静', -1.7], ['跃迁', -2.0],
  ]),
  L([
    ['信号', 3.0], ['金属', 2.2], ['回声', 1.8], ['阴影', 1.4], ['哨站', 1.1], ['坐标', 0.8],
    ['噪声', 0.5], ['脉冲', 0.3], ['裂痕', 0.1], ['轨道', -0.2], ['冰晶', -0.5], ['幽光', -0.7],
    ['断层', -1.0], ['迷雾', -1.2], ['残骸', -1.4], ['零', -1.8], ['尘埃', -2.1],
  ]),
  L([
    ['在', 2.5], ['从', 2.0], ['像', 1.6], ['如', 1.3], ['正', 1.0], ['被', 0.7],
    ['再次', 0.9], ['缓缓', 0.4], ['突兀', 0.1], ['悄然', -0.2], ['猛然', -0.5], ['渐渐', -0.7],
    ['穿过', -1.0], ['撕裂', -1.2], ['陷入', -1.4], ['悬浮', -1.6], ['坠落', -1.9],
  ]),
  L([
    ['深渊', 2.9], ['幕墙', 2.3], ['边缘', 1.9], ['航道', 1.5], ['海底', 1.2], ['舱壁', 0.9],
    ['再次', 1.4], ['循环', 0.8], ['尽头', 0.5], ['之外', 0.2], ['内部', -0.1], ['表层', -0.4],
    ['灰烬', -0.7], ['星海', -1.0], ['逆行', -1.2], ['断层', -1.5], ['虚无', -1.8],
  ]),
  L([
    ['中', 2.4], ['里', 2.0], ['外', 1.5], ['间', 1.2], ['之上', 0.9], ['之下', 0.6],
    ['缓缓', 0.4], ['再次', 1.2], ['出现', 1.0], ['消失', 0.3], ['回响', 0.0], ['闪烁', -0.3],
    ['回荡', -0.5], ['回响', -0.6], ['燃烧', -0.9], ['冻结', -1.1], ['崩塌', -1.4],
  ]),
  L([
    ['出现', 3.1], ['消失', 2.0], ['回荡', 1.6], ['偏移', 1.2], ['重叠', 0.9], ['裂变', 0.6],
    ['再次', 2.5], ['重复', 1.4], ['复制', 1.0], ['折射', 0.5], ['蒸发', 0.2], ['漂移', -0.1],
    ['分解', -0.4], ['坍缩', -0.7], ['燃烧', -1.0], ['苏醒', -1.2], ['沉默', -1.5],
  ]),
  L([
    ['的', 2.7], ['，', 2.3], ['。', 1.8], ['……', 1.4], ['；', 0.9], ['再次', 2.2],
    ['又', 1.1], ['仍', 0.8], ['却', 0.5], ['于是', 0.2], ['仿佛', -0.1], ['但是', -0.4],
    ['而且', -0.6], ['所以', -0.9], ['然后', -1.1], ['最终', -1.4],
  ]),
  L([
    ['出现', 3.2], ['回声', 1.8], ['信号', 1.5], ['阴影', 1.2], ['循环', 1.0], ['再次', 2.8],
    ['重复', 1.6], ['同样', 1.3], ['一致', 0.9], ['陌生', 0.4], ['熟悉', 0.1], ['断裂', -0.2],
    ['终点', -0.5], ['起点', -0.8], ['警告', -1.0], ['真相', -1.3],
  ]),
];

const CN_POETRY_STEPS = [
  L([['山', 3.0], ['云', 2.5], ['风', 2.2], ['月', 2.0], ['水', 1.7], ['花', 1.4], ['鸟', 1.1], ['松', 0.9], ['竹', 0.6], ['雪', 0.3], ['夜', 0.0], ['春', -0.2], ['秋', -0.5], ['舟', -0.8], ['桥', -1.0]]),
  L([['外', 2.6], ['间', 2.2], ['中', 1.9], ['上', 1.6], ['下', 1.3], ['里', 1.0], ['旁', 0.7], ['畔', 0.4], ['际', 0.1], ['头', -0.2], ['尾', -0.5], ['岸', -0.8], ['边', -1.0], ['阴', -1.2]]),
  L([['清风', 2.8], ['明月', 2.4], ['流水', 2.0], ['孤舟', 1.6], ['斜阳', 1.3], ['薄雾', 1.0], ['落花', 0.7], ['归雁', 0.4], ['长亭', 0.1], ['古道', -0.2], ['残荷', -0.5], ['新酒', -0.8], ['故人', -1.0]]),
  L([['徐来', 2.5], ['如水', 2.1], ['如洗', 1.7], ['渐远', 1.4], ['渐沉', 1.1], ['相送', 0.8], ['自流', 0.5], ['无言', 0.2], ['有意', -0.1], ['生愁', -0.4], ['入梦', -0.7], ['断肠', -1.0]]),
  L([['，', 2.9], ['。', 2.4], ['；', 1.5], ['……', 1.0], ['！', 0.6], ['？', 0.2], ['】', -0.2], ['』', -0.5], ['一', -0.8], ['更', -1.0]]),
  L([['谁', 2.3], ['君', 2.0], ['人', 1.7], ['客', 1.4], ['我', 1.1], ['卿', 0.8], ['子', 0.5], ['兄', 0.2], ['翁', -0.1], ['僧', -0.4], ['童', -0.7]]),
  L([['与', 2.4], ['共', 2.0], ['同', 1.7], ['伴', 1.4], ['随', 1.1], ['立', 0.8], ['坐', 0.5], ['行', 0.2], ['望', -0.1], ['听', -0.4]]),
  L([['酌', 2.6], ['饮', 2.2], ['听', 1.9], ['看', 1.6], ['忆', 1.3], ['问', 1.0], ['叹', 0.7], ['吟', 0.4], ['歌', 0.1], ['醉', -0.2]]),
];

const CN_HUMOR_STEPS = [
  L([['我', 2.9], ['他', 2.3], ['老板', 2.0], ['猫', 1.6], ['外卖', 1.3], ['键盘', 1.0], ['冰箱', 0.7], ['电梯', 0.4], ['程序员', 0.2], ['邻居', -0.1], ['插座', -0.4]]),
  L([['今天', 2.7], ['刚才', 2.2], ['突然', 1.8], ['居然', 1.5], ['差点', 1.2], ['终于', 0.9], ['悄悄', 0.6], ['再次', 1.1], ['永远', 0.1], ['当众', -0.2]]),
  L([['把', 2.8], ['被', 2.3], ['给', 1.9], ['对', 1.5], ['跟', 1.2], ['向', 0.9], ['从', 0.6], ['在', 0.3], ['拿', 0.0], ['请', -0.3]]),
  L([['泡面', 2.5], ['电脑', 2.1], ['奶茶', 1.8], ['WiFi', 1.5], ['闹钟', 1.2], ['快递', 0.9], ['会议', 0.5], ['植发', 0.2], ['理想', -0.1], ['尾款', -0.4]]),
  L([['打翻', 2.6], ['修好', 2.0], ['识破', 1.7], ['拯救', 1.4], ['误会', 1.1], ['复读', 1.3], ['再次', 1.5], ['发誓', 0.5], ['躺平', 0.2], ['起飞', -0.2]]),
  L([['了', 3.0], ['成', 1.8], ['掉', 1.5], ['炸', 1.2], ['糊', 0.9], ['赢', 0.6], ['输', 0.3], ['麻', 0.0], ['裂开', -0.3], ['翻车', -0.5], ['真香', -0.7], ['破防', -0.9]]),
  L([['，', 2.8], ['。', 2.4], ['！', 1.8], ['？', 1.2], ['……', 0.8], ['然后', 0.4], ['于是', 0.1], ['但是', -0.2], ['所以', -0.5], ['结果', -0.7], ['毕竟', -0.9]]),
  L([['全场', 2.2], ['网友', 1.9], ['你妈', 1.5], ['老板', 1.7], ['我', 2.4], ['他', 1.3], ['猫', 1.0], ['再次', 1.6], ['沉默', 0.4], ['鼓掌', 0.1], ['社死', -0.2], ['离谱', -0.5]]),
];

const EN_TECH_STEPS = [
  L([[' the', 3.0], [' a', 2.4], [' an', 2.0], [' this', 1.6], [' your', 1.2], [' each', 0.9], [' any', 0.6], [' its', 0.3], [' their', 0.0], [' our', -0.3], [' no', -0.6]]),
  L([[' API', 2.9], [' cache', 2.3], [' request', 2.0], [' thread', 1.6], [' socket', 1.3], [' index', 1.0], [' batch', 0.7], [' schema', 0.4], [' queue', 0.1], [' token', -0.2]]),
  L([[' endpoint', 2.8], [' layer', 2.2], [' handler', 1.9], [' worker', 1.5], [' shard', 1.2], [' stream', 0.9], [' buffer', 0.6], [' graph', 0.3], [' mirror', 0.0], [' bridge', -0.3]]),
  L([[' must', 2.6], [' should', 2.2], [' will', 1.9], [' can', 1.5], [' may', 1.2], [' might', 0.9], [' shall', 0.6], [' would', 0.3], [' could', 0.0]]),
  L([[' validate', 2.7], [' retry', 2.3], [' throttle', 1.9], [' compile', 1.5], [' serialize', 1.2], [' flush', 0.9], [' rollback', 0.6], [' again', 1.4], [' repeat', 1.0]]),
  L([[' before', 2.5], [' after', 2.1], [' when', 1.8], [' while', 1.4], [' unless', 1.1], [' until', 0.8], [' once', 0.5], [' if', 0.2]]),
  L([[' returning', 2.6], [' emitting', 2.2], [' persisting', 1.8], [' logging', 1.4], [' failing', 1.1], [' echoing', 1.3], [' looping', 1.0]]),
  L([[' errors', 2.4], [' metrics', 2.0], [' payloads', 1.7], [' clients', 1.3], [' again', 2.5], [' signals', 1.0], [' traces', 0.7], [' events', 0.4]]),
];

const EN_FANTASY_STEPS = [
  L([[' the', 2.8], [' a', 2.3], [' her', 1.9], [' his', 1.6], [' our', 1.2], [' ancient', 0.9], [' cursed', 0.6], [' hidden', 0.3]]),
  L([[' dragon', 2.9], [' forest', 2.4], [' crown', 2.0], [' blade', 1.6], [' spell', 1.3], [' tower', 1.0], [' river', 0.7], [' storm', 0.4]]),
  L([[' whispered', 2.5], [' gleamed', 2.1], [' roared', 1.8], [' crumbled', 1.4], [' awakened', 1.1], [' vanished', 0.8]]),
  L([[' beneath', 2.6], [' beyond', 2.2], [' inside', 1.9], [' across', 1.5], [' against', 1.2], [' within', 0.9]]),
  L([[' silver', 2.7], [' ember', 2.3], [' frost', 1.9], [' shadow', 1.6], [' hollow', 1.2], [' again', 1.4]]),
  L([[' gates', 2.4], [' thorns', 2.0], [' mirrors', 1.6], [' echoes', 1.8], [' stars', 1.2], [' ashes', 0.9]]),
  L([[' .', 2.8], [',', 2.3], [';', 1.5], [' —', 1.0], ['...', 0.6]]),
  L([[' again', 2.9], [' forever', 1.8], [' never', 1.4], [' always', 1.1], [' once', 0.8], [' twice', 1.5]]),
];

const EN_LOGIC_STEPS = [
  L([[' All', 2.9], [' Some', 2.3], [' No', 1.9], [' If', 1.6], [' Every', 1.2], [' Exactly', 0.9], [' Perhaps', 0.4]]),
  L([[' ravens', 2.5], [' primes', 2.1], [' sets', 1.8], [' sets', 1.5], [' students', 1.2], [' birds', 1.0], [' numbers', 0.7]]),
  L([[' are', 2.8], [' were', 1.9], [' can', 1.6], [' must', 1.3], [' might', 1.0], [' cannot', 0.7]]),
  L([[' black', 2.6], [' finite', 2.2], [' equal', 1.9], [' prime', 1.5], [' taller', 1.2], [' mortal', 0.9]]),
  L([[' unless', 2.4], [' therefore', 2.0], [' because', 1.7], [' although', 1.4], [' whereas', 1.1], [' hence', 0.8]]),
  L([[' proven', 2.5], [' assumed', 2.1], [' observed', 1.8], [' denied', 1.4], [' implied', 1.1]]),
  L([[' .', 2.9], [',', 2.2], [';', 1.4], [' so', 1.0]]),
  L([[' QED', 2.3], [' contradiction', 2.0], [' paradox', 1.7], [' lemma', 1.3], [' corollary', 1.0]]),
];

export const PRESETS = [
  {
    id: 'cn-scifi',
    lang: 'zh',
    title: '中文科幻悬疑',
    prompt: '深空监测站在第七夜接收到',
    loopTokens: ['再次', '出现', '的', '信号'],
    steps: CN_SCIFI_STEPS,
  },
  {
    id: 'cn-poetry',
    lang: 'zh',
    title: '古典诗词续写',
    prompt: '远山含黛，清风',
    loopTokens: ['，', '月'],
    steps: CN_POETRY_STEPS,
  },
  {
    id: 'cn-humor',
    lang: 'zh',
    title: '幽默日常对话',
    prompt: '我跟室友说今天一定要把',
    loopTokens: ['再次', '我', '老板'],
    steps: CN_HUMOR_STEPS,
  },
  {
    id: 'en-tech',
    lang: 'en',
    title: 'Technical API doc',
    prompt: 'To reduce latency, each',
    loopTokens: [' again', ' request'],
    steps: padSteps(EN_TECH_STEPS),
  },
  {
    id: 'en-fantasy',
    lang: 'en',
    title: 'Fantasy narrative',
    prompt: 'When the last ember fell,',
    loopTokens: [' again', ' echo'],
    steps: padSteps(EN_FANTASY_STEPS),
  },
  {
    id: 'en-logic',
    lang: 'en',
    title: 'Logic reasoning',
    prompt: 'Assume that all observed',
    loopTokens: [' sets'],
    steps: padSteps(EN_LOGIC_STEPS),
  },
];

export function getPresetById(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset: ${id}`);
  return p;
}

export function listPresets(lang) {
  if (!lang) return [...PRESETS];
  return PRESETS.filter((p) => p.lang === lang);
}

export function getStepCandidates(preset, generatedTokens) {
  const stepIdx = Math.min(generatedTokens.length, preset.steps.length - 1);
  const base = preset.steps[stepIdx].map((c) => ({ ...c }));
  return applyHistoryBias(base, generatedTokens, preset);
}