/* ============================================================================
 * MathAnim Studio · 60-engine
 * 多幕剧本引擎 + 确定性时间轴渲染器
 * 任意时刻 t 的画面完全由 (film, params, scenes, aspect, t) 决定，
 * 不依赖上一帧，因此拖放 / 快进 / 倒放 / 离线逐帧导出 100% 精准零残影。
 * ========================================================================== */

function getFilmList() {
  const list = [];
  if (typeof PYTHAGORAS_FILM !== 'undefined') list.push(PYTHAGORAS_FILM);
  if (typeof MATRIX_FILM !== 'undefined') list.push(MATRIX_FILM);
  if (typeof TAYLOR_FILM !== 'undefined') list.push(TAYLOR_FILM);
  if (typeof SEARCH_FILM !== 'undefined') list.push(SEARCH_FILM);
  if (typeof PRIMITIVES_FILM !== 'undefined') list.push(PRIMITIVES_FILM);
  return list;
}

function getMainFilms() {
  return getFilmList().filter((f) => f.id !== 'primitives');
}

function getFilm(id) {
  const list = getFilmList();
  for (const f of list) if (f.id === id) return f;
  return null;
}

/** 合并默认场景定义与用户逐幕编辑（字幕 / 时长） */
function resolveScenes(film, params, edits) {
  const e = edits || {};
  const defs = film.sceneDefs(params || film.defaultParams || {});
  return defs.map((d) => {
    const ed = e[d.id] || {};
    let duration = Number(ed.duration);
    if (!isFinite(duration) || duration <= 0) duration = d.duration;
    duration = clamp(duration, 0.5, 60);
    return {
      id: d.id,
      title: d.title,
      duration,
      subtitle: typeof ed.subtitle === 'string' ? ed.subtitle : d.subtitle
    };
  });
}

function totalDuration(scenes) {
  let s = 0;
  for (const sc of scenes) s += sc.duration;
  return s;
}

/** 定位当前 t 所在的幕：返回 sceneIndex / lt / start / end */
function locateScene(scenes, t) {
  const total = totalDuration(scenes);
  const tt = clamp(t, 0, total);
  let acc = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const end = acc + sc.duration;
    if (tt < end || i === scenes.length - 1) {
      const lt = i === scenes.length - 1 && tt >= end - 1e-9 ? sc.duration : Math.max(0, tt - acc);
      return { index: i, scene: sc, start: acc, end, lt, dur: sc.duration, total };
    }
    acc = end;
  }
  return { index: 0, scene: scenes[0], start: 0, end: scenes[0].duration, lt: 0, dur: scenes[0].duration, total };
}

function sceneStartTime(scenes, index) {
  let acc = 0;
  for (let i = 0; i < index && i < scenes.length; i++) acc += scenes[i].duration;
  return acc;
}

/** 核心：把给定状态在任意时刻渲染到 canvas（纯函数式渲染） */
function renderState(canvas, state) {
  const activeFilm = getFilm(state.filmId) || getFilmList()[0];
  if (!activeFilm) return null;
  const env = makeEnv(activeFilm, state.aspect === '9:16' ? '9:16' : '16:9');
  const params = { ...activeFilm.defaultParams, ...(state.params[activeFilm.id] || {}) };
  const edits = state.scenes[activeFilm.id] || {};
  const scenes = resolveScenes(activeFilm, params, edits);
  const total = totalDuration(scenes);
  const t = clamp(Number(state.t) || 0, 0, total);
  const loc = locateScene(scenes, t);
  env.filmTime = t;
  env.total = total;

  const px = env.pixelScale;
  const cw = Math.round(env.W * px);
  const ch = Math.round(env.H * px);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(px, 0, 0, px, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.clearRect(0, 0, env.W, env.H);

  drawBackdrop(ctx, env, t);
  drawStudioMark(ctx, env, activeFilm);
  drawPortraitHeading(ctx, env, activeFilm);

  const st = {
    lt: loc.lt,
    dur: loc.dur,
    scene: loc.scene,
    sceneIndex: loc.index,
    scenes,
    t,
    total,
    params,
    film: activeFilm
  };
  ctx.save();
  activeFilm.draw(ctx, env, st);
  ctx.restore();

  drawChapterBadge(ctx, env, activeFilm, loc.scene, loc.index, scenes.length, loc.lt, loc.dur);
  drawSubtitle(ctx, env, loc.scene, loc.lt, loc.dur);

  return { film: activeFilm, env, scenes, total, t, loc, params, sceneIndex: loc.index, sceneCount: scenes.length };
}

window.MA = window.MA || {};
window.MA.engine = {
  getFilmList, getMainFilms, getFilm, resolveScenes, totalDuration, locateScene, sceneStartTime, renderState
};