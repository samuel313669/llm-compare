import { CHAPTER_CARD, LORE_GLOSSARY, STORY_SCRIPT } from '../data.js';
import { elementIcon, titleCrestSvg } from '../icons.js';

function renderTypedTokens(tokens, maxChars, activeLoreTerm) {
  let remaining = maxChars;
  let html = '';

  for (const tok of tokens) {
    if (remaining <= 0) break;
    if (tok.type === 'text') {
      const slice = tok.value.slice(0, remaining);
      html += slice;
      remaining -= slice.length;
    } else if (tok.type === 'lore') {
      const term = tok.term;
      const shown = term.slice(0, remaining);
      remaining -= shown.length;
      if (shown.length === term.length) {
        const isActive = activeLoreTerm === term;
        html += `<button type="button" class="lore-term-btn ${isActive ? 'is-active' : ''}" data-lore-term="${term}" data-tour-target="lore-${term}">${term}</button>`;
      } else {
        html += `<span style="color: var(--sky-accent);">${shown}</span>`;
      }
    }
  }
  return html;
}

export function renderStoryScreen(root, state, actions) {
  const st = state.story || {
    lineIdx: 0,
    typedChars: 999,
    activeLoreTerm: null,
    autoMode: false,
    fastMode: false,
    showChapterCard: false,
    chapterAlpha: 0,
  };

  const line = STORY_SCRIPT[st.lineIdx] || STORY_SCRIPT[0];
  const loreEntry = st.activeLoreTerm ? LORE_GLOSSARY[st.activeLoreTerm] : null;
  const typedHtml = renderTypedTokens(line.tokens, st.typedChars, st.activeLoreTerm);
  const typingDone = st.typedChars >= line.text.length;

  if (root.dataset.activeView !== 'story') {
    root.innerHTML = `
      <section class="screen-view screen-story" aria-label="剧情画面">
        <div class="story-top-strip">
          <div class="story-scene-tag" data-sref="scene-tag">
            <span>SCENE // ${line.scene}</span>
          </div>
          <div class="story-controls">
            <button type="button" class="story-ctrl-btn" data-sref="auto-btn" aria-pressed="false" data-action="story-auto" data-tour-target="story-auto-btn">
              <span>自动</span>
              <kbd class="game-keycap">A</kbd>
            </button>
            <button type="button" class="story-ctrl-btn" data-sref="fast-btn" aria-pressed="false" data-action="story-fast" data-tour-target="story-fast-btn">
              <span>快进</span>
              <kbd class="game-keycap">F</kbd>
            </button>
            <button type="button" class="story-ctrl-btn" data-action="story-chapter" data-tour-target="story-chapter-btn">
              <span>章节卡 / 前往任务</span>
            </button>
          </div>
        </div>

        <div class="story-stage-center">
          <div class="story-airship-marker" aria-hidden="true">
            <div style="opacity: 0.35; transform: scale(0.85);">${titleCrestSvg()}</div>
            <span class="hud-title-sub">AETHER CRUISE // 晨星号航行中</span>
          </div>
          <div data-sref="glossary-slot"></div>
        </div>

        <div class="story-dialogue-wrap" data-tour-target="story-box">
          <div class="story-speaker-plate" data-sref="speaker-plate" data-element="${line.element}">
            <span data-sref="speaker-icon" style="color: var(--el-color); display: inline-flex;"></span>
            <span data-sref="speaker-name" class="story-speaker-name"></span>
            <span data-sref="speaker-role" class="story-speaker-role"></span>
          </div>

          <div class="game-plate game-plate--gold story-dialogue-box">
            <p class="story-dialogue-text" data-sref="dialogue-text"></p>

            <div class="story-dialogue-footer">
              <span class="prompt-legend">
                <span class="prompt-legend-item">点击或悬停蓝字名词查看设定</span>
                <span class="prompt-legend-item" data-sref="line-counter"></span>
                <span class="prompt-legend-item"><kbd class="game-keycap">Esc</kbd> 返回标题</span>
              </span>
              <button type="button" class="game-btn game-btn--primary" data-sref="next-btn" data-action="story-next" data-tour-target="story-next-btn"></button>
            </div>
          </div>
        </div>

        <div data-sref="chapter-slot"></div>
      </section>
    `;

    root.dataset.activeView = 'story';
    root.dataset.storyTextKey = '';
    root.dataset.storyLoreKey = '';
    root.dataset.storyChapterKey = '';

    if (actions) {
      root.querySelector('[data-action="story-auto"]')?.addEventListener('click', actions.toggleAuto);
      root.querySelector('[data-action="story-fast"]')?.addEventListener('click', actions.toggleFast);
      root.querySelector('[data-action="story-chapter"]')?.addEventListener('click', actions.triggerChapterCard);
      root.querySelector('[data-action="story-next"]')?.addEventListener('click', actions.advanceLine);

      const textEl = root.querySelector('[data-sref="dialogue-text"]');
      textEl?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-lore-term]');
        if (btn) {
          e.stopPropagation();
          actions.toggleLore(btn.getAttribute('data-lore-term'));
        }
      });
      textEl?.addEventListener('mouseover', (e) => {
        const btn = e.target.closest('[data-lore-term]');
        if (btn) actions.hoverLore(btn.getAttribute('data-lore-term'));
      });
    }
  }

  const q = (ref) => root.querySelector(`[data-sref="${ref}"]`);

  q('auto-btn').setAttribute('aria-pressed', String(Boolean(st.autoMode)));
  q('fast-btn').setAttribute('aria-pressed', String(Boolean(st.fastMode)));

  const speakerPlate = q('speaker-plate');
  speakerPlate.setAttribute('data-element', line.element);
  q('speaker-icon').innerHTML = elementIcon(line.element, 22);
  q('speaker-name').textContent = line.speaker;
  q('speaker-role').textContent = line.role;
  q('scene-tag').innerHTML = `<span>SCENE // ${line.scene}</span>`;
  q('line-counter').innerHTML = `<kbd class="game-keycap">Space</kbd> 下一句 (${st.lineIdx + 1}/${STORY_SCRIPT.length})`;
  q('next-btn').innerHTML = `<span>${st.lineIdx < STORY_SCRIPT.length - 1 ? (typingDone ? '继续对话 ▶' : '显示全文') : '进入第三章 ▶'}</span>`;

  const textKey = `${st.lineIdx}:${st.typedChars}:${st.activeLoreTerm || ''}`;
  if (root.dataset.storyTextKey !== textKey) {
    root.dataset.storyTextKey = textKey;
    q('dialogue-text').innerHTML = typedHtml;
  }

  const loreKey = st.activeLoreTerm || '';
  if (root.dataset.storyLoreKey !== loreKey) {
    root.dataset.storyLoreKey = loreKey;
    q('glossary-slot').innerHTML = loreEntry
      ? `<aside class="story-glossary-popover" role="region" aria-label="世界观名词解释">
          <div class="glossary-head">
            <div class="glossary-term-title"><span>${loreEntry.term}</span></div>
            <span class="glossary-cat">${loreEntry.category}</span>
          </div>
          <p class="glossary-desc">${loreEntry.desc}</p>
        </aside>`
      : '';
  }

  const chKey = st.showChapterCard ? `1:${(st.chapterAlpha ?? 1).toFixed(2)}` : '0';
  if (root.dataset.storyChapterKey !== chKey) {
    root.dataset.storyChapterKey = chKey;
    const chSlot = q('chapter-slot');
    if (st.showChapterCard) {
      chSlot.innerHTML = `
        <div class="chapter-card-overlay" role="dialog" aria-label="章节标题卡" style="opacity: ${(st.chapterAlpha ?? 1).toFixed(3)};">
          <div class="chapter-card-num">${CHAPTER_CARD.chapterNum}</div>
          <h1 class="chapter-card-title">${CHAPTER_CARD.title}</h1>
          <div class="title-divider" style="margin: 22px 0 10px;" aria-hidden="true">
            <span class="title-divider-line"></span>
            <svg width="16" height="16" viewBox="0 0 24 24"><polygon points="12,2 22,12 12,22 2,12" fill="#f9e3a0"/></svg>
            <span class="title-divider-line"></span>
          </div>
          <p class="chapter-card-sub">${CHAPTER_CARD.subtitle}</p>
          <button type="button" class="game-btn game-btn--primary" style="margin-top: 34px;" data-action="chapter-proceed" data-tour-target="chapter-proceed-btn">
            抵达任务柜台 ▶
          </button>
        </div>
      `;
      if (actions) {
        chSlot.querySelector('[data-action="chapter-proceed"]')?.addEventListener('click', actions.proceedToQuest);
      }
    } else {
      chSlot.innerHTML = '';
    }
  }
}
