/* 4.7 剧情画面 (Story Dialogue, Lore Glossary Tooltips, Auto/Fast-Forward & Chapter Title Card) */
import { STORY_LINES, GLOSSARY, CHAPTER_CARD, HEROES, ELEMENTS, WEAPON_TYPES } from '../data.js';
import { heroCrestSvg, elementBadge, astrolabeSvg, compassIcon } from '../icons.js';
import { audio } from '../audio.js';

function parseDialogueSegments(raw) {
  // Parse <term="key">label</term> into plain text segments with glossary tags
  const out = [];
  const regex = /<term="([^"]+)">([^<]+)<\/term>/g;
  let last = 0;
  let m;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > last) out.push({ type: 'text', text: raw.slice(last, m.index) });
    out.push({ type: 'term', key: m[1], text: m[2] });
    last = regex.lastIndex;
  }
  if (last < raw.length) out.push({ type: 'text', text: raw.slice(last) });
  return out;
}

export function getDialoguePlainLength(lineIdx) {
  const line = STORY_LINES[lineIdx] || STORY_LINES[0];
  return parseDialogueSegments(line.text).reduce((s, seg) => s + seg.text.length, 0);
}

export function renderStoryMarkup() {
  const cast = HEROES.slice(0, 4);
  return `
    <div class="story-top-bar">
      <div class="story-loc-pill">
        ${compassIcon(18)}
        <span>飞空艇「晨星号」· 前甲板</span>
        <span style="color:var(--gold-bright);margin-left:8px;font-size:14px;">第一章</span>
      </div>
      <div class="story-ctrl-bar">
        <button type="button" class="story-ctrl-btn" id="btn-story-auto" data-tour-id="story-auto">自动</button>
        <button type="button" class="story-ctrl-btn" id="btn-story-fast" data-tour-id="story-fast">快进</button>
        <button type="button" class="story-ctrl-btn" id="btn-story-chapter" data-tour-id="story-chapter">章节卡</button>
        <button type="button" class="story-ctrl-btn" id="btn-story-next-screen" data-tour-id="story-skip">跳过至任务</button>
      </div>
    </div>

    <div class="story-cast-stage" id="story-cast-stage">
      ${cast.map((h) => `
        <div class="story-crest-card" data-hero-id="${h.id}">
          ${heroCrestSvg(h, 'hero-crest-lg')}
          <div class="story-crest-name">${h.name}</div>
          <div class="story-crest-role">${h.role} · ${WEAPON_TYPES[h.weapon].name}</div>
          ${elementBadge(h.element, `${ELEMENTS[h.element].name}属性`)}
        </div>
      `).join('')}
    </div>

    <div class="dialogue-shell" id="dialogue-shell">
      <div class="speaker-plaque" id="speaker-plaque">
        <span id="speaker-el-slot"></span>
        <span class="speaker-name" id="speaker-name">艾琳</span>
        <span class="speaker-en" id="speaker-en">EILEEN</span>
      </div>
      <div class="dialogue-box" id="dialogue-box" role="button" tabindex="0" aria-label="继续对话" data-tour-id="story-dialogue">
        <div class="dialogue-text" id="dialogue-text"></div>
        <div class="dialogue-footer">
          <div class="dialogue-progress-dots" id="dialogue-dots">
            ${STORY_LINES.map((_, i) => `<i class="d-dot" data-dot="${i}"></i>`).join('')}
          </div>
          <div style="font-size:14px;color:var(--gold-bright);">点击带虚线标记的<span style="text-decoration:underline dotted;">世界观名词</span>可查阅解释</div>
          <div class="dialogue-next-hint" id="dialogue-next-hint">
            <span>点击继续</span>
            <i class="next-diamond"></i>
          </div>
        </div>
      </div>
    </div>

    <div class="vellum-panel glossary-card" id="glossary-card" role="dialog" aria-label="名词解释">
      <div class="glossary-head">
        <span class="glossary-title" id="gl-title">天渊兽</span>
        <span class="glossary-cat" id="gl-cat">远古威胁</span>
      </div>
      <div class="glossary-body" id="gl-body"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
        <span class="glossary-en" id="gl-en"></span>
        <button type="button" id="gl-close" style="font-size:13px;font-weight:700;color:#8f6218;padding:3px 10px;border:1px solid #8f6218;">关闭</button>
      </div>
    </div>

    <div class="chapter-card" id="chapter-card">
      ${astrolabeSvg('chapter-astrolabe')}
      <div class="chapter-no">${CHAPTER_CARD.no}</div>
      <div class="chapter-cn-no">${CHAPTER_CARD.cnNo}</div>
      <div class="chapter-rule" id="chapter-rule"></div>
      <div class="chapter-title">${CHAPTER_CARD.title}</div>
      <div class="chapter-sub">${CHAPTER_CARD.sub}</div>
      <button type="button" class="g-btn g-btn-gold" id="btn-chapter-continue" style="margin-top:54px;">前往任务柜台</button>
    </div>

    <div class="key-strip">
      <span class="key-strip-item"><kbd class="keycap">Enter</kbd>/<kbd class="keycap">Space</kbd> 下一句</span>
      <span class="key-strip-item"><kbd class="keycap">A</kbd> 自动</span>
      <span class="key-strip-item"><kbd class="keycap">Esc</kbd> 返回标题</span>
    </div>
  `;
}

export function bindStoryEvents(root, app) {
  root.querySelector('#btn-story-auto').addEventListener('click', (e) => {
    e.stopPropagation();
    app.state.storyAuto = !app.state.storyAuto;
    audio.click();
    updateStoryVisuals(root, app.state, app.virtualTime);
  });

  root.querySelector('#btn-story-fast').addEventListener('click', (e) => {
    e.stopPropagation();
    app.state.storyFast = !app.state.storyFast;
    app.state.storyCharProgress = 999;
    audio.click();
    updateStoryVisuals(root, app.state, app.virtualTime);
  });

  root.querySelector('#btn-story-chapter').addEventListener('click', (e) => {
    e.stopPropagation();
    app.state.storyMode = 'chapter';
    app.state.storyGlossaryTerm = null;
    app.state.storyChapterProgress = 0;
    audio.confirm();
    updateStoryVisuals(root, app.state, app.virtualTime);
  });

  root.querySelector('#btn-story-next-screen').addEventListener('click', (e) => {
    e.stopPropagation();
    audio.confirm();
    app.goTo('quest');
  });

  root.querySelector('#btn-chapter-continue').addEventListener('click', () => {
    audio.confirm();
    app.goTo('quest');
  });

  root.querySelector('#gl-close').addEventListener('click', (e) => {
    e.stopPropagation();
    app.state.storyGlossaryTerm = null;
    audio.back();
    updateStoryVisuals(root, app.state, app.virtualTime);
  });

  const dlgBox = root.querySelector('#dialogue-box');
  dlgBox.addEventListener('click', (e) => {
    const termBtn = e.target.closest('.lore-term');
    if (termBtn) {
      e.stopPropagation();
      const key = termBtn.dataset.term;
      app.state.storyGlossaryTerm = app.state.storyGlossaryTerm === key ? null : key;
      audio.click();
      updateStoryVisuals(root, app.state, app.virtualTime);
      return;
    }
    advanceStoryLine(app);
  });

  dlgBox.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      advanceStoryLine(app);
    }
  });

  dlgBox.addEventListener('pointerover', (e) => {
    const termBtn = e.target.closest('.lore-term');
    if (termBtn && !app.state.exportMode) {
      app.state.storyGlossaryTerm = termBtn.dataset.term;
      updateStoryVisuals(root, app.state, app.virtualTime);
    }
  });
}

export function advanceStoryLine(app) {
  const s = app.state;
  if (s.storyMode === 'chapter') {
    app.goTo('quest');
    return;
  }
  s.storyGlossaryTerm = null;
  const fullLen = getDialoguePlainLength(s.storyLineIdx);
  if (s.storyCharProgress < fullLen) {
    s.storyCharProgress = fullLen;
    audio.click();
    return;
  }
  if (s.storyLineIdx < STORY_LINES.length - 1) {
    s.storyLineIdx += 1;
    s.storyCharProgress = 0;
    audio.click();
  } else {
    s.storyMode = 'chapter';
    s.storyChapterProgress = 0;
    audio.confirm();
  }
}

export function updateStoryVisuals(root, state, t) {
  const line = STORY_LINES[state.storyLineIdx] || STORY_LINES[0];
  const hero = HEROES.find((h) => h.id === line.heroId) || HEROES[0];

  root.querySelector('#btn-story-auto').classList.toggle('is-on', state.storyAuto);
  root.querySelector('#btn-story-fast').classList.toggle('is-on', state.storyFast);

  // Speaker cast cards highlight
  root.querySelectorAll('.story-crest-card').forEach((card) => {
    card.classList.toggle('is-speaking', card.dataset.heroId === hero.id);
  });

  // Speaker plaque
  root.querySelector('#speaker-name').textContent = hero.name;
  root.querySelector('#speaker-en').textContent = hero.en;
  root.querySelector('#speaker-el-slot').innerHTML = elementBadge(hero.element);

  // Typewriter text with inline interactive glossary terms
  const textEl = root.querySelector('#dialogue-text');
  const segs = parseDialogueSegments(line.text);
  let remaining = Math.floor(state.storyCharProgress);
  const html = [];
  for (const seg of segs) {
    if (remaining <= 0) break;
    const shown = seg.text.slice(0, remaining);
    remaining -= shown.length;
    if (seg.type === 'term') {
      const openCls = state.storyGlossaryTerm === seg.key ? ' is-open' : '';
      html.push(`<button type="button" class="lore-term${openCls}" data-term="${seg.key}" data-tour-id="term-${seg.key}">${shown}</button>`);
    } else {
      html.push(shown);
    }
  }
  const keyHash = `${state.storyLineIdx}|${Math.floor(state.storyCharProgress)}|${state.storyGlossaryTerm || ''}`;
  if (textEl.dataset.key !== keyHash) {
    textEl.innerHTML = html.join('');
    textEl.dataset.key = keyHash;
  }

  // Dots
  root.querySelectorAll('.d-dot').forEach((dot) => {
    const i = Number(dot.dataset.dot);
    dot.classList.toggle('is-active', i === state.storyLineIdx);
    dot.classList.toggle('is-done', i < state.storyLineIdx);
  });

  // Next diamond gentle bob
  const diamond = root.querySelector('.next-diamond');
  if (diamond) {
    diamond.style.transform = `translateY(${(Math.sin(t * 5.2) * 3.5).toFixed(1)}px)`;
  }

  // Glossary Popover
  const glCard = root.querySelector('#glossary-card');
  if (state.storyGlossaryTerm && GLOSSARY[state.storyGlossaryTerm]) {
    const g = GLOSSARY[state.storyGlossaryTerm];
    glCard.classList.add('is-open');
    root.querySelector('#gl-title').textContent = state.storyGlossaryTerm;
    root.querySelector('#gl-cat').textContent = g.cat;
    root.querySelector('#gl-body').textContent = g.desc;
    root.querySelector('#gl-en').textContent = g.en;

    const termBtn = root.querySelector(`.lore-term[data-term="${state.storyGlossaryTerm}"]`);
    if (termBtn) {
      const stage = document.querySelector('#stage');
      const sr = stage.getBoundingClientRect();
      const tr = termBtn.getBoundingClientRect();
      const scale = sr.width / 1920 || 1;
      const lx = (tr.left - sr.left) / scale;
      const ty = (tr.top - sr.top) / scale;
      const clampedX = Math.max(120, Math.min(1340, lx - 110));
      glCard.style.left = `${clampedX.toFixed(0)}px`;
      glCard.style.top = `${Math.max(180, ty - 256).toFixed(0)}px`;
    } else {
      glCard.style.left = '660px';
      glCard.style.top = '480px';
    }
  } else {
    glCard.classList.remove('is-open');
  }

  // Chapter Card
  const cc = root.querySelector('#chapter-card');
  const isChap = state.storyMode === 'chapter';
  cc.classList.toggle('is-open', isChap);
  if (isChap) {
    const cp = Math.min(1, Math.max(0, state.storyChapterProgress));
    const ease = 1 - Math.pow(1 - cp, 3);
    cc.style.opacity = Math.min(1, cp * 2.4).toFixed(3);
    const rule = root.querySelector('#chapter-rule');
    if (rule) rule.style.transform = `scaleX(${ease.toFixed(3)})`;
    const astro = root.querySelector('.chapter-astrolabe');
    if (astro) astro.style.transform = `rotate(${(t * 7).toFixed(1)}deg)`;
  } else {
    cc.style.opacity = '0';
  }
}
