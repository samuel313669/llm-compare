/** @typedef {{ token: string; logit: number }} Candidate */
/** @typedef {{ id: string; lang: 'zh'|'en'; title: string; prompt: string; loopTokens: string[]; phraseLoops: { trigger: string[]; boost: string; delta: number }[]; steps: Candidate[][] }} Preset */

/** @param {[string, number][]} rows */
function L(rows) {
  const seen = new Set();
  const out = [];
  for (const [token, logit] of rows) {
    if (seen.has(token)) continue;
    seen.add(token);
    out.push({ token, logit });
  }
  return out;
}

function cloneStep(step) {
  return step.map((c) => ({ token: c.token, logit: c.logit }));
}

/**
 * Context-conditioned logit bias: repeated loop tokens and phrase echoes
 * become more attractive, so greedy / low-temperature decoding can fall
 * into mechanical repetition while high temperature still escapes.
 */
export function applyHistoryBias(candidates, generatedTokens, preset) {
  const next = cloneStep(candidates);
  if (!generatedTokens.length) return next;

  const freq = new Map();
  for (const t of generatedTokens) freq.set(t, (freq.get(t) || 0) + 1);
  const last = generatedTokens[generatedTokens.length - 1];
  const window = generatedTokens.slice(-3).join('');

  for (const c of next) {
    const n = freq.get(c.token) || 0;
    if (n > 0 && preset.loopTokens?.includes(c.token)) {
      c.logit += 0.85 + n * 0.55;
    }
    if (c.token === last && n >= 1 && preset.loopTokens?.includes(c.token)) {
      c.logit += 0.7;
    }
  }

  for (const rule of preset.phraseLoops || []) {
    const hit = rule.trigger.every((tok, i, arr) => {
      const idx = generatedTokens.length - arr.length + i;
      return idx >= 0 && generatedTokens[idx] === tok;
    }) || window.includes(rule.trigger.join(''));
    if (!hit) continue;
    const target = next.find((c) => c.token === rule.boost);
    if (target) target.logit += rule.delta;
  }

  return next;
}

const CN_SCIFI_STEPS = [
  L([
    ['一段', 3.15], ['一串', 2.35], ['一阵', 1.85], ['一组', 1.45], ['一道', 1.15],
    ['微弱的', 0.85], ['来历不明的', 0.55], ['断续的', 0.25], ['古老的', -0.05],
    ['被加密的', -0.35], ['重复', 0.95], ['未知', -0.65], ['深空', -0.95],
    ['舰桥', -1.25], ['噪声', -1.55], ['坐标', -1.85],
  ]),
  L([
    ['重复', 3.05], ['异常', 2.25], ['脉冲', 1.85], ['回声', 1.45], ['编码', 1.15],
    ['低频', 0.75], ['窄带', 0.35], ['幽灵', 0.05], ['镜像', -0.25], ['噪声', -0.55],
    ['求救', -0.85], ['导航', -1.15], ['心跳', -1.45], ['潮汐', -1.75],
  ]),
  L([
    ['的', 3.25], ['而', 1.55], ['且', 1.15], ['却', 0.75], ['并', 0.35],
    ['信号', 2.05], ['波形', 0.95], ['频谱', 0.45], ['残响', 0.05], ['载波', -0.35],
    ['回波', -0.65], ['噪声', -0.95], ['脉冲', -1.25], ['暗码', -1.55],
  ]),
  L([
    ['信号', 3.35], ['回声', 2.15], ['脉冲', 1.75], ['低语', 1.25], ['坐标', 0.85],
    ['警告', 0.45], ['名字', 0.15], ['编号', -0.15], ['祷词', -0.45], ['航图', -0.75],
    ['再次', 1.55], ['碎片', -1.05], ['静默', -1.35], ['尘埃', -1.65],
  ]),
  L([
    ['再次', 2.85], ['缓缓', 2.15], ['忽然', 1.75], ['悄然', 1.35], ['反复', 1.55],
    ['仍旧', 0.95], ['重新', 0.65], ['又一次', 0.35], ['猛然', 0.05], ['渐渐', -0.25],
    ['固执地', -0.55], ['机械地', -0.15], ['无声地', -0.85], ['执拗地', -1.15],
  ]),
  L([
    ['出现', 3.25], ['响起', 2.15], ['闪烁', 1.75], ['回荡', 1.45], ['重叠', 1.05],
    ['逼近', 0.65], ['退去', 0.25], ['碎裂', -0.05], ['凝固', -0.35], ['苏醒', -0.65],
    ['重复', 1.85], ['循环', 1.25], ['漂移', -0.95], ['坍缩', -1.25],
  ]),
  L([
    ['，', 3.05], ['。', 2.15], ['……', 1.65], ['；', 1.15], ['——', 0.75],
    ['再次', 2.45], ['又', 1.25], ['仍', 0.85], ['却', 0.45], ['于是', 0.15],
    ['仿佛', -0.15], ['但是', -0.45], ['然后', -0.75], ['最终', -1.05],
  ]),
  L([
    ['再次', 3.15], ['出现', 2.55], ['回声', 1.75], ['信号', 1.45], ['循环', 1.15],
    ['重复', 1.85], ['同样', 0.85], ['一致', 0.45], ['陌生', 0.05], ['熟悉', -0.25],
    ['断裂', -0.55], ['终点', -0.85], ['警告', -1.15], ['真相', -1.45],
  ]),
  L([
    ['出现', 3.05], ['响起', 2.05], ['的', 1.65], ['信号', 1.85], ['再次', 2.35],
    ['，', 1.45], ['。', 1.15], ['循环', 0.85], ['回荡', 0.55], ['重叠', 0.25],
    ['消失', -0.05], ['偏移', -0.35], ['苏醒', -0.65], ['沉默', -0.95],
  ]),
  L([
    ['，', 2.65], ['。', 2.25], ['再次', 2.45], ['出现', 1.85], ['信号', 1.45],
    ['循环', 1.15], ['不止', 0.85], ['如初', 0.45], ['如故', 0.15], ['不息', -0.15],
    ['而已', -0.45], ['罢了', -0.75], ['……', 0.65], ['！', -1.05],
  ]),
];

const CN_POETRY_STEPS = [
  L([
    ['徐来', 3.05], ['入怀', 2.25], ['拂面', 1.85], ['过岭', 1.45], ['满袖', 1.15],
    ['未央', 0.75], ['如水', 0.45], ['似旧', 0.15], ['无言', -0.15], ['有意', -0.45],
    ['穿林', -0.75], ['渡水', -1.05], ['惊鸦', -1.35], ['送晚', -1.65],
  ]),
  L([
    ['，', 3.15], ['。', 1.85], ['；', 1.25], ['……', 0.75], ['！', 0.25],
    ['月', 1.55], ['酒', 0.95], ['舟', 0.55], ['笛', 0.15], ['灯', -0.25],
    ['雁', -0.55], ['桥', -0.85], ['钟', -1.15], ['霜', -1.45],
  ]),
  L([
    ['明月', 2.95], ['孤舟', 2.25], ['远岫', 1.85], ['疏星', 1.45], ['寒砧', 1.15],
    ['归雁', 0.85], ['残荷', 0.45], ['短亭', 0.15], ['古道', -0.15], ['新醅', -0.45],
    ['故人', -0.75], ['青灯', -1.05], ['白露', -1.35], ['苍苔', -1.65],
  ]),
  L([
    ['照', 2.75], ['临', 2.15], ['侵', 1.75], ['沉', 1.35], ['转', 1.05],
    ['泊', 0.75], ['横', 0.45], ['倚', 0.15], ['锁', -0.15], ['洗', -0.45],
    ['浸', -0.75], ['笼', -1.05], ['度', -1.35], ['湿', -1.65],
  ]),
  L([
    ['空山', 2.85], ['寒江', 2.25], ['小楼', 1.85], ['西窗', 1.45], ['芦花', 1.15],
    ['石桥', 0.75], ['渔火', 0.45], ['松风', 0.15], ['竹影', -0.15], ['苔阶', -0.45],
    ['客枕', -0.75], ['戍楼', -1.05], ['烟渚', -1.35], ['霜钟', -1.65],
  ]),
  L([
    ['。', 3.05], ['，', 1.95], ['；', 1.25], ['……', 0.75], ['！', 0.25],
    ['月', 1.35], ['又', 0.85], ['还', 0.45], ['仍', 0.15], ['却', -0.15],
    ['空', -0.45], ['独', -0.75], ['自', -1.05], ['闲', -1.35],
  ]),
  L([
    ['谁', 2.65], ['君', 2.15], ['人', 1.75], ['客', 1.35], ['我', 1.05],
    ['卿', 0.75], ['子', 0.45], ['翁', 0.15], ['僧', -0.15], ['童', -0.45],
    ['舟子', -0.75], ['故人', -1.05], ['酒徒', -1.35], ['渔父', -1.65],
  ]),
  L([
    ['共', 2.75], ['与', 2.15], ['同', 1.75], ['伴', 1.35], ['随', 1.05],
    ['对', 0.75], ['邀', 0.45], ['待', 0.15], ['问', -0.15], ['忆', -0.45],
    ['酌', -0.75], ['听', -1.05], ['望', -1.35], ['吟', -1.65],
  ]),
  L([
    ['酌', 2.85], ['饮', 2.25], ['听雨', 1.85], ['看山', 1.45], ['忆旧', 1.15],
    ['问月', 0.85], ['叹逝', 0.45], ['吟秋', 0.15], ['歌罢', -0.15], ['醉眠', -0.45],
    ['无语', -0.75], ['忘机', -1.05], ['登楼', -1.35], ['归舟', -1.65],
  ]),
  L([
    ['。', 3.15], ['，', 1.75], ['？', 1.25], ['！', 0.85], ['……', 0.55],
    ['月', 1.15], ['酒', 0.75], ['风', 0.35], ['人', 0.05], ['夜', -0.25],
    ['愁', -0.55], ['梦', -0.85], ['归', -1.15], ['闲', -1.45],
  ]),
];

const CN_HUMOR_STEPS = [
  L([
    ['作业', 2.95], ['代码', 2.35], ['外卖', 1.95], ['猫砂', 1.55], ['键盘', 1.25],
    ['冰箱', 0.95], ['闹钟', 0.55], ['会议', 0.25], ['尾款', -0.05], ['理想', -0.35],
    ['袜子', -0.65], ['路由器', -0.95], ['绿植', -1.25], ['计划', -1.55],
  ]),
  L([
    ['写完', 2.85], ['修好', 2.25], ['吃掉', 1.85], ['铲完', 1.45], ['擦亮', 1.15],
    ['清空', 0.75], ['关掉', 0.45], ['开完', 0.15], ['还上', -0.15], ['实现', -0.45],
    ['找到', -0.75], ['重启', -1.05], ['浇水', -1.35], ['执行', -1.65],
  ]),
  L([
    ['，', 3.05], ['。', 1.85], ['！', 1.45], ['……', 0.95], ['结果', 1.25],
    ['然后', 0.75], ['于是', 0.35], ['但是', 0.05], ['可是', -0.25], ['谁知', -0.55],
    ['再次', 0.85], ['居然', -0.85], ['差点', -1.15], ['终于', -1.45],
  ]),
  L([
    ['猫', 2.75], ['外卖', 2.25], ['老板', 1.85], ['路由器', 1.45], ['闹钟', 1.15],
    ['冰箱', 0.85], ['键盘', 0.55], ['邻居', 0.25], ['快递', -0.05], ['会议', -0.35],
    ['我', 1.55], ['他', 0.65], ['再次', 1.05], ['系统', -0.65],
  ]),
  L([
    ['先', 2.55], ['又', 2.15], ['突然', 1.75], ['悄悄', 1.35], ['当众', 1.05],
    ['再次', 1.85], ['顺便', 0.65], ['差点', 0.35], ['终于', 0.05], ['居然', -0.25],
    ['默默', -0.55], ['高调', -0.85], ['光速', -1.15], ['缓慢', -1.45],
  ]),
  L([
    ['把', 2.85], ['被', 2.15], ['给', 1.75], ['对', 1.35], ['跟', 1.05],
    ['向', 0.75], ['从', 0.35], ['在', 0.05], ['拿', -0.25], ['请', -0.55],
    ['让', -0.85], ['替', -1.15], ['帮', -1.45], ['催', -1.75],
  ]),
  L([
    ['泡面', 2.65], ['电脑', 2.15], ['奶茶', 1.75], ['WiFi', 1.35], ['快递', 1.05],
    ['会议纪要', 0.75], ['理想', 0.35], ['尾款', 0.05], ['绿植', -0.25], ['计划表', -0.55],
    ['键盘', -0.85], ['猫', 0.95], ['作业', -1.15], ['闹钟', -1.45],
  ]),
  L([
    ['打翻了', 2.75], ['修好了', 2.15], ['识破了', 1.75], ['误会了', 1.35], ['复读了', 1.55],
    ['躺平了', 0.95], ['起飞了', 0.55], ['翻车了', 0.25], ['真香了', -0.05], ['破防了', -0.35],
    ['社死了', -0.65], ['闭环了', -0.95], ['蒸发了', -1.25], ['加载了', -1.55],
  ]),
  L([
    ['。', 2.85], ['！', 2.15], ['，', 1.65], ['？', 1.15], ['……', 0.85],
    ['然后', 0.55], ['于是', 0.25], ['结果', 0.75], ['毕竟', -0.15], ['再次', 1.05],
    ['全场', -0.45], ['沉默', -0.75], ['鼓掌', -1.05], ['离谱', -1.35],
  ]),
  L([
    ['我', 2.55], ['猫', 2.15], ['老板', 1.75], ['室友', 1.45], ['网友', 1.05],
    ['再次', 1.85], ['全场', 0.65], ['沉默', 0.25], ['鼓掌', -0.05], ['社死', -0.35],
    ['离谱', -0.65], ['真香', -0.95], ['破防', -1.25], ['躺平', -1.55],
  ]),
];

const EN_TECH_STEPS = [
  L([
    [' the', 3.15], [' a', 2.35], [' an', 1.85], [' this', 1.45], [' your', 1.15],
    [' each', 0.95], [' any', 0.55], [' its', 0.25], [' their', -0.05], [' our', -0.35],
    [' no', -0.65], [' one', -0.95], [' every', -1.25], [' another', -1.55],
  ]),
  L([
    [' API', 3.05], [' cache', 2.35], [' request', 1.95], [' thread', 1.55], [' socket', 1.25],
    [' index', 0.85], [' batch', 0.55], [' schema', 0.25], [' queue', -0.05], [' token', -0.35],
    [' worker', -0.65], [' shard', -0.95], [' replica', -1.25], [' gateway', -1.55],
  ]),
  L([
    [' endpoint', 2.95], [' layer', 2.25], [' handler', 1.85], [' worker', 1.45], [' shard', 1.15],
    [' stream', 0.85], [' buffer', 0.45], [' graph', 0.15], [' mirror', -0.15], [' bridge', -0.45],
    [' client', -0.75], [' proxy', -1.05], [' adapter', -1.35], [' runtime', -1.65],
  ]),
  L([
    [' must', 2.85], [' should', 2.25], [' will', 1.85], [' can', 1.45], [' may', 1.15],
    [' might', 0.75], [' shall', 0.35], [' would', 0.05], [' could', -0.25], [' needs to', -0.55],
    [' ought to', -0.85], [' cannot', -1.15], [' never', -1.45], [' always', -1.75],
  ]),
  L([
    [' validate', 2.95], [' retry', 2.25], [' throttle', 1.85], [' compile', 1.45], [' serialize', 1.15],
    [' flush', 0.75], [' rollback', 0.35], [' persist', 0.05], [' emit', -0.25], [' trace', -0.55],
    [' again', 1.35], [' repeat', 0.95], [' skip', -0.85], [' abort', -1.15],
  ]),
  L([
    [' before', 2.75], [' after', 2.15], [' when', 1.75], [' while', 1.35], [' unless', 1.05],
    [' until', 0.75], [' once', 0.35], [' if', 0.05], [' because', -0.25], [' although', -0.55],
    [' whereas', -0.85], [' since', -1.15], [' though', -1.45], [' whenever', -1.75],
  ]),
  L([
    [' returning', 2.85], [' emitting', 2.25], [' persisting', 1.85], [' logging', 1.45], [' failing', 1.05],
    [' echoing', 1.55], [' looping', 1.15], [' retrying', 0.75], [' closing', 0.25], [' opening', -0.05],
    [' sampling', -0.35], [' hashing', -0.65], [' caching', -0.95], [' draining', -1.25],
  ]),
  L([
    [' errors', 2.75], [' metrics', 2.15], [' payloads', 1.75], [' clients', 1.35], [' traces', 1.05],
    [' events', 0.75], [' again', 2.15], [' signals', 0.35], [' frames', 0.05], [' offsets', -0.25],
    [' headers', -0.55], [' cookies', -0.85], [' spans', -1.15], [' budgets', -1.45],
  ]),
  L([
    [' .', 3.05], [',', 2.15], [';', 1.45], [' again', 2.35], [' and', 1.15],
    [' then', 0.75], [' or', 0.35], [' so', 0.05], [' yet', -0.25], [' but', -0.55],
    [' before', -0.85], [' after', -1.15], [' while', -1.45], [' unless', -1.75],
  ]),
  L([
    [' again', 2.95], [' retry', 2.15], [' repeat', 1.75], [' the', 1.35], [' request', 1.05],
    [' .', 1.55], [' loop', 0.65], [' echo', 0.35], [' backoff', 0.05], [' jitter', -0.25],
    [' timeout', -0.55], [' circuit', -0.85], [' breaker', -1.15], [' halt', -1.45],
  ]),
];

const EN_FANTASY_STEPS = [
  L([
    [' the', 3.05], [' a', 2.35], [' her', 1.95], [' his', 1.55], [' our', 1.15],
    [' ancient', 0.85], [' cursed', 0.55], [' hidden', 0.25], [' silver', -0.05], [' last', -0.35],
    [' broken', -0.65], [' singing', -0.95], [' nameless', -1.25], [' wandering', -1.55],
  ]),
  L([
    [' dragon', 2.95], [' forest', 2.35], [' crown', 1.95], [' blade', 1.55], [' spell', 1.25],
    [' tower', 0.95], [' river', 0.55], [' storm', 0.25], [' keep', -0.05], [' witch', -0.35],
    [' oracle', -0.65], [' lantern', -0.95], [' wolf', -1.25], [' gate', -1.55],
  ]),
  L([
    [' whispered', 2.75], [' gleamed', 2.15], [' roared', 1.75], [' crumbled', 1.35], [' awakened', 1.05],
    [' vanished', 0.75], [' knelt', 0.35], [' burned', 0.05], [' drifted', -0.25], [' listened', -0.55],
    [' remembered', -0.85], [' shattered', -1.15], [' waited', -1.45], [' answered', -1.75],
  ]),
  L([
    [' beneath', 2.85], [' beyond', 2.25], [' inside', 1.85], [' across', 1.45], [' against', 1.15],
    [' within', 0.85], [' beside', 0.45], [' under', 0.15], [' through', -0.15], [' toward', -0.45],
    [' around', -0.75], [' above', -1.05], [' along', -1.35], [' past', -1.65],
  ]),
  L([
    [' silver', 2.85], [' ember', 2.25], [' frost', 1.85], [' shadow', 1.55], [' hollow', 1.15],
    [' again', 1.45], [' thorn', 0.75], [' moon', 0.35], [' ash', 0.05], [' glass', -0.25],
    [' bone', -0.55], [' ivy', -0.85], [' dusk', -1.15], [' oath', -1.45],
  ]),
  L([
    [' gates', 2.75], [' thorns', 2.15], [' mirrors', 1.75], [' echoes', 1.95], [' stars', 1.15],
    [' ashes', 0.85], [' roots', 0.45], [' bells', 0.15], [' runes', -0.15], [' wings', -0.45],
    [' halls', -0.75], [' wells', -1.05], [' crowns', -1.35], [' chains', -1.65],
  ]),
  L([
    [' .', 2.95], [',', 2.25], [';', 1.45], [' —', 1.05], ['...', 0.75],
    [' again', 1.85], [' and', 0.95], [' as', 0.45], [' while', 0.05], [' until', -0.25],
    [' though', -0.55], [' where', -0.85], [' when', -1.15], [' before', -1.45],
  ]),
  L([
    [' again', 3.05], [' forever', 1.85], [' never', 1.45], [' always', 1.15], [' once', 0.75],
    [' twice', 1.25], [' still', 0.45], [' yet', 0.15], [' softly', -0.15], [' loudly', -0.45],
    [' elsewhere', -0.75], [' nowhere', -1.05], [' home', -1.35], [' onward', -1.65],
  ]),
  L([
    [' the', 2.65], [' echoes', 2.15], [' dragon', 1.75], [' forest', 1.35], [' again', 2.05],
    [' whispered', 0.95], [' .', 1.25], [',', 0.85], [' moon', 0.35], [' crown', 0.05],
    [' blade', -0.25], [' spell', -0.55], [' storm', -0.85], [' ashes', -1.15],
  ]),
  L([
    [' .', 2.85], [' again', 2.35], [' forever', 1.65], [' still', 1.25], [' onward', 0.95],
    [' home', 0.55], [' never', 0.25], [' always', -0.05], [' once', -0.35], [' twice', 0.75],
    [' ...', 0.45], [' —', -0.65], [' softly', -0.95], [' loudly', -1.25],
  ]),
];

const EN_LOGIC_STEPS = [
  L([
    [' all', 3.05], [' some', 2.35], [' no', 1.95], [' if', 1.55], [' every', 1.25],
    [' exactly', 0.85], [' perhaps', 0.45], [' only', 0.15], [' most', -0.15], [' few', -0.45],
    [' none', -0.75], [' any', -1.05], [' each', -1.35], [' both', -1.65],
  ]),
  L([
    [' ravens', 2.85], [' primes', 2.25], [' sets', 1.95], [' students', 1.55], [' birds', 1.25],
    [' numbers', 0.95], [' graphs', 0.55], [' proofs', 0.25], [' coins', -0.05], [' islands', -0.35],
    [' judges', -0.65], [' boxes', -0.95], [' paths', -1.25], [' axioms', -1.55],
  ]),
  L([
    [' are', 3.05], [' were', 1.95], [' can', 1.55], [' must', 1.25], [' might', 0.85],
    [' cannot', 0.45], [' remain', 0.15], [' become', -0.15], [' seem', -0.45], [' stay', -0.75],
    [' prove', -1.05], [' imply', -1.35], [' equal', -1.65], [' exceed', -1.95],
  ]),
  L([
    [' black', 2.85], [' finite', 2.25], [' equal', 1.85], [' prime', 1.45], [' taller', 1.15],
    [' mortal', 0.85], [' closed', 0.45], [' open', 0.15], [' sound', -0.15], [' valid', -0.45],
    [' empty', -0.75], [' infinite', -1.05], [' odd', -1.35], [' even', -1.65],
  ]),
  L([
    [' unless', 2.75], [' therefore', 2.15], [' because', 1.75], [' although', 1.35], [' whereas', 1.05],
    [' hence', 0.75], [' thus', 0.45], [' so', 0.15], [' yet', -0.15], [' while', -0.45],
    [' if', -0.75], [' since', -1.05], [' provided', -1.35], [' otherwise', -1.65],
  ]),
  L([
    [' proven', 2.75], [' assumed', 2.15], [' observed', 1.75], [' denied', 1.35], [' implied', 1.05],
    [' refuted', 0.65], [' derived', 0.25], [' checked', -0.05], [' ignored', -0.35], [' stated', -0.65],
    [' guessed', -0.95], [' counted', -1.25], [' ordered', -1.55], [' bounded', -1.85],
  ]),
  L([
    [' .', 3.05], [',', 2.15], [';', 1.45], [' so', 1.05], [' then', 0.75],
    [' and', 0.45], [' or', 0.15], [' but', -0.15], [' yet', -0.45], [' hence', -0.75],
    [' thus', -1.05], [' still', -1.35], [' again', 0.85], [' indeed', -1.65],
  ]),
  L([
    [' QED', 2.65], [' contradiction', 2.15], [' paradox', 1.75], [' lemma', 1.35], [' corollary', 1.05],
    [' witness', 0.65], [' counterexample', 0.35], [' invariant', 0.05], [' bound', -0.25], [' case', -0.55],
    [' again', 1.15], [' sets', 0.45], [' proof', -0.85], [' halt', -1.15],
  ]),
  L([
    [' .', 2.85], [' again', 1.95], [' therefore', 1.55], [' QED', 1.25], [' hence', 0.95],
    [' so', 0.65], [',', 0.85], [' thus', 0.25], [' indeed', -0.05], [' still', -0.35],
    [' yet', -0.65], [' but', -0.95], [' or', -1.25], [' and', -1.55],
  ]),
  L([
    [' .', 3.15], [' QED', 2.05], [' again', 1.55], [' indeed', 1.15], [' hence', 0.85],
    [' thus', 0.55], [' therefore', 0.25], [',', -0.05], ['!', -0.35], ['?', -0.65],
    [' lemma', -0.95], [' paradox', -1.25], [' bound', -1.55], [' halt', -1.85],
  ]),
];

/** @type {Preset[]} */
export const PRESETS = [
  {
    id: 'cn-scifi',
    lang: 'zh',
    title: '中文科幻悬疑',
    prompt: '深空监测站在第七夜接收到',
    loopTokens: ['再次', '出现', '重复', '信号', '，'],
    phraseLoops: [
      { trigger: ['出现'], boost: '再次', delta: 1.35 },
      { trigger: ['再次'], boost: '出现', delta: 1.45 },
      { trigger: ['信号'], boost: '再次', delta: 0.95 },
      { trigger: ['，'], boost: '再次', delta: 1.15 },
    ],
    steps: CN_SCIFI_STEPS,
  },
  {
    id: 'cn-poetry',
    lang: 'zh',
    title: '古典诗词续写',
    prompt: '远山含黛，清风',
    loopTokens: ['，', '。', '月'],
    phraseLoops: [
      { trigger: ['，'], boost: '月', delta: 0.55 },
      { trigger: ['。'], boost: '谁', delta: 0.35 },
    ],
    steps: CN_POETRY_STEPS,
  },
  {
    id: 'cn-humor',
    lang: 'zh',
    title: '幽默日常对话',
    prompt: '我跟室友说今天一定要把',
    loopTokens: ['再次', '我', '猫', '，'],
    phraseLoops: [
      { trigger: ['再次'], boost: '把', delta: 0.65 },
      { trigger: ['。'], boost: '再次', delta: 0.85 },
    ],
    steps: CN_HUMOR_STEPS,
  },
  {
    id: 'en-tech',
    lang: 'en',
    title: 'Technical API doc',
    prompt: 'To reduce latency, each',
    loopTokens: [' again', ' retry', ' the', ' .'],
    phraseLoops: [
      { trigger: [' again'], boost: ' retry', delta: 1.15 },
      { trigger: [' .'], boost: ' again', delta: 1.25 },
      { trigger: [' errors'], boost: ' again', delta: 1.05 },
    ],
    steps: EN_TECH_STEPS,
  },
  {
    id: 'en-fantasy',
    lang: 'en',
    title: 'Fantasy narrative',
    prompt: 'When the last ember fell,',
    loopTokens: [' again', ' echoes', ' the', ' .'],
    phraseLoops: [
      { trigger: [' again'], boost: ' the', delta: 0.75 },
      { trigger: [' .'], boost: ' again', delta: 1.2 },
      { trigger: [' echoes'], boost: ' again', delta: 1.05 },
    ],
    steps: EN_FANTASY_STEPS,
  },
  {
    id: 'en-logic',
    lang: 'en',
    title: 'Logic reasoning',
    prompt: 'Assume that observed',
    loopTokens: [' again', ' sets', ' .'],
    phraseLoops: [
      { trigger: [' .'], boost: ' again', delta: 0.95 },
      { trigger: [' again'], boost: ' all', delta: 0.55 },
    ],
    steps: EN_LOGIC_STEPS,
  },
];

export function getPresetById(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset: ${id}`);
  return p;
}

export function listPresets(lang) {
  if (!lang) return PRESETS.slice();
  return PRESETS.filter((p) => p.lang === lang);
}

export function getStepCandidates(preset, generatedTokens = []) {
  const depth = generatedTokens.length;
  const stepIdx = Math.min(depth, preset.steps.length - 1);
  const base = cloneStep(preset.steps[stepIdx]);
  return applyHistoryBias(base, generatedTokens, preset);
}

export function maxGenerationSteps(preset) {
  return preset.steps.length;
}
