// 4.7 剧情画面 (Story Screen): Speaker switching, Typewriter dialogue, Auto & Fast-Forward buttons,
// Highlighted Worldbuilding Lore Keywords with hover/click Codex Popover, and Full-Screen Chapter Title Card.

import { STORY_SCRIPT, LORE_CODEX, CHAPTER_CARD } from '../data/gameData.js';
import { svgElementIcon, svgWeaponIcon } from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

function tokenizeLoreText(raw) {
  // Splits "文字[[空行者]]继续" into [{ type:'text', text }, { type:'lore', term }]
  const tokens = [];
  const regex = /\[\[([^\]]+)\]\]/g;
  let lastIdx = 0;
  let match;
  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', text: raw.slice(lastIdx, match.index) });
    }
    tokens.push({ type: 'lore', text: match[1] });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < raw.length) {
    tokens.push({ type: 'text', text: raw.slice(lastIdx) });
  }
  return tokens;
}

export class StoryScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedKey = '';
  }

  render(state, sceneTime) {
    const lineIdx = Math.max(0, Math.min(STORY_SCRIPT.length - 1, state.storyIndex));
    const line = STORY_SCRIPT[lineIdx];
    const lineElapsed = Math.max(0, sceneTime - state.storyLineStartTime);
    const charsPerSec = state.storyFast ? 95 : 28;
    const plainLen = line.text.replace(/\[\[|\]\]/g, '').length;
    const revealedChars = state.storyRevealAll
      ? plainLen
      : Math.min(plainLen, Math.floor(lineElapsed * charsPerSec));

    const key = `${state.storyShowChapter}|${lineIdx}|${state.storyAuto}|${state.storyFast}|${state.activeLoreTerm || ''}`;
    if (this.mountedKey !== key) {
      this.mountedKey = key;
      this.buildDom(state, line, lineIdx);
    }

    if (!state.storyShowChapter) {
      this.updateTypewriter(line, revealedChars, plainLen, state.activeLoreTerm);
      // Auto-advance support in interactive play
      if (!this.app.exportMode && (state.storyAuto || state.storyFast) && revealedChars >= plainLen) {
        const waitDur = state.storyFast ? 0.55 : 2.1;
        if (lineElapsed >= plainLen / charsPerSec + waitDur) {
          this.app.advanceStory();
        }
      }
    } else {
      // Chapter Title Card entrance choreography
      const cardElapsed = Math.max(0, sceneTime - state.chapterStartTime);
      const cardEl = this.root.querySelector('.chapter-card-stage');
      if (cardEl) {
        const p = Math.max(0, Math.min(1, cardElapsed / 1.1));
        const ease = 1 - Math.pow(1 - p, 3);
        cardEl.style.opacity = String(ease);
        cardEl.style.transform = `scale(${0.94 + 0.06 * ease})`;
      }
      if (!this.app.exportMode && cardElapsed >= 3.4) {
        this.app.navigateTo('quest');
      }
    }
  }

  buildDom(state, line, lineIdx) {
    if (state.storyShowChapter) {
      this.root.innerHTML = `
        <div class="screen-inner story-screen is-chapter-card" data-tour-id="story-chapter-card">
          <div class="chapter-card-stage">
            <div class="chapter-astrolabe-line top"></div>
            <div class="chapter-num">${CHAPTER_CARD.number}</div>
            <h1 class="chapter-title">${CHAPTER_CARD.title}</h1>
            <div class="chapter-en">${CHAPTER_CARD.en}</div>
            <div class="chapter-divider"><span>◆</span></div>
            <div class="chapter-region">${CHAPTER_CARD.region}</div>
            <div class="chapter-astrolabe-line bottom"></div>
            <button type="button" class="chapter-continue-hint" data-action="finish-chapter">
              点击或按 [Enter] 前往任务柜台 ▸
            </button>
          </div>
        </div>
      `;
      const finBtn = this.root.querySelector('[data-action="finish-chapter"]');
      if (finBtn) {
        finBtn.addEventListener('click', () => {
          sfx.confirm();
          this.app.navigateTo('quest');
        });
      }
      this.root.querySelector('.story-screen')?.addEventListener('click', () => {
        sfx.confirm();
        this.app.navigateTo('quest');
      });
      return;
    }

    const loreObj = state.activeLoreTerm ? LORE_CODEX[state.activeLoreTerm] : null;

    this.root.innerHTML = `
      <div class="screen-inner story-screen">
        <!-- Top Bar: Location & Story Controls -->
        <div class="story-top-bar">
          <div class="story-Header-left">
            <button type="button" class="nav-back-btn" data-action="back" data-tour-id="story-back">
              <span class="key-cap">Esc</span><span>返回标题</span>
            </button>
            <div class="story-location-plate">
              <span class="loc-diamond">◆</span>
              <span class="loc-text">${line.location}</span>
            </div>
          </div>

          <div class="story-controls-group">
            <button
              type="button"
              class="story-ctrl-btn ${state.storyAuto ? 'is-active' : ''}"
              data-action="toggle-auto"
              data-tour-id="story-auto-btn"
            >
              <span class="ctrl-dot"></span>
              <span>自动</span>
              <span class="ctrl-en">AUTO</span>
            </button>
            <button
              type="button"
              class="story-ctrl-btn ${state.storyFast ? 'is-active' : ''}"
              data-action="toggle-fast"
              data-tour-id="story-fast-btn"
            >
              <span class="ctrl-dot"></span>
              <span>快进</span>
              <span class="ctrl-en">FAST</span>
            </button>
            <button
              type="button"
              class="story-ctrl-btn"
              data-action="show-chapter"
              data-tour-id="story-chapter-trigger"
            >
              <span>章节幕间</span>
              <span class="ctrl-en">CHAPTER</span>
            </button>
          </div>
        </div>

        <!-- Stage Center: Subtle Speaker Emblem Presence & Active Lore Codex Popover -->
        <div class="story-center-stage">
          <div class="speaker-stage-medallion el-border-${line.element}">
            <div class="medallion-icon">${svgElementIcon(line.element, 54)}</div>
            <div class="medallion-info">
              <span class="medallion-role">${line.role}</span>
              <strong class="medallion-name">${line.speaker}</strong>
              <span class="medallion-weapon">${svgWeaponIcon(line.weapon, 16)} ${line.weapon}</span>
            </div>
          </div>

          ${
            loreObj
              ? `
                <div class="lore-codex-popover" role="dialog" aria-label="世界观名词解释">
                  <div class="lore-pop-header">
                    <span class="lore-cat">◆ 世界观辞典 · ${loreObj.category}</span>
                    <button type="button" class="lore-close-btn" data-action="close-lore">关闭 ×</button>
                  </div>
                  <div class="lore-pop-title">
                    <strong>${loreObj.term}</strong>
                    <span>${loreObj.subtitle}</span>
                  </div>
                  <p class="lore-pop-desc">${loreObj.desc}</p>
                </div>
              `
              : ''
          }
        </div>

        <!-- Bottom Dialogue Frame -->
        <div class="dialogue-frame-wrap">
          <div class="dialogue-speaker-plate el-tag-${line.element}">
            ${svgElementIcon(line.element, 26)}
            <span class="speaker-cn">${line.speaker}</span>
            <span class="speaker-role-sub">${line.role}</span>
            <span class="dialogue-step-counter">${lineIdx + 1} / ${STORY_SCRIPT.length}</span>
          </div>

          <div class="dialogue-box" data-action="advance-dialogue" data-tour-id="story-dialogue-box">
            <div class="dialogue-text-body" id="story-typewriter-target"></div>
            <div class="dialogue-footer-hint">
              <span class="lore-tip-hint">◆ 提示：悬停或点击金色标示词条可查阅世界观辞典</span>
              <span class="next-cursor-prompt">点击或按 [Space / Enter] 继续 ▾</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Wire events
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.back();
      this.app.goBack();
    });
    this.root.querySelector('[data-action="toggle-auto"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.select();
      this.app.state.storyAuto = !this.app.state.storyAuto;
      this.mountedKey = '';
      this.render(this.app.state, this.app.sceneTime);
    });
    this.root.querySelector('[data-action="toggle-fast"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.select();
      this.app.state.storyFast = !this.app.state.storyFast;
      this.mountedKey = '';
      this.render(this.app.state, this.app.sceneTime);
    });
    this.root.querySelector('[data-action="show-chapter"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.confirm();
      this.app.openChapterCard();
    });
    this.root.querySelector('[data-action="close-lore"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.back();
      this.app.setLoreTerm(null);
    });
    this.root.querySelector('[data-action="advance-dialogue"]')?.addEventListener('click', (e) => {
      if (e.target.closest('.lore-term')) return;
      sfx.select();
      this.app.handleStoryClick();
    });
  }

  updateTypewriter(line, revealedChars, totalChars, activeLoreTerm) {
    const target = this.root.querySelector('#story-typewriter-target');
    if (!target) return;
    const cacheSig = `${line.id}|${revealedChars}|${activeLoreTerm || ''}`;
    if (target.dataset.sig === cacheSig) return;
    target.dataset.sig = cacheSig;

    const tokens = tokenizeLoreText(line.text);
    let budget = revealedChars;
    let html = '';

    for (const tk of tokens) {
      if (budget <= 0) break;
      const slice = tk.text.slice(0, budget);
      budget -= slice.length;
      if (tk.type === 'lore') {
        const isAct = activeLoreTerm === tk.text;
        html += `<button type="button" class="lore-term ${isAct ? 'is-active' : ''}" data-lore="${tk.text}" data-tour-id="lore-${tk.text}">${slice}</button>`;
      } else {
        html += `<span>${slice}</span>`;
      }
    }

    if (revealedChars < totalChars) {
      html += `<span class="typewriter-caret">▍</span>`;
    }

    target.innerHTML = html;

    target.querySelectorAll('.lore-term').forEach((el) => {
      const term = el.dataset.lore;
      el.addEventListener('mouseenter', () => {
        if (!this.app.exportMode && this.app.state.activeLoreTerm !== term) {
          sfx.hover();
          this.app.setLoreTerm(term);
        }
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.select();
        this.app.setLoreTerm(this.app.state.activeLoreTerm === term ? null : term);
      });
    });
  }
}
