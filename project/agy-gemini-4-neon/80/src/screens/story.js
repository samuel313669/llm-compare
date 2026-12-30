/* ==========================================================================
   Screen 2: Story Dialogue, Interactive Lore Glossary & Chapter Title Card
   ========================================================================== */

import { STORY_SCRIPT, LORE_GLOSSARY, CHAPTER_CARD, ELEMENTS } from '../data.js';
import { elementIcon, weaponIcon } from '../icons.js';
import { audio } from '../audio.js';

function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

/** Parse dialogue text with 【词条】 markers into plain segments & clickable lore spans */
function parseSegments(raw) {
  const regex = /【([^】]+)】/g;
  const segments = [];
  let last = 0;
  let match;
  while ((match = regex.exec(raw)) !== null) {
    if (match.index > last) {
      segments.push({ type: 'text', value: raw.slice(last, match.index) });
    }
    segments.push({ type: 'lore', value: match[1] });
    last = regex.lastIndex;
  }
  if (last < raw.length) {
    segments.push({ type: 'text', value: raw.slice(last) });
  }
  const totalChars = segments.reduce((sum, s) => sum + s.value.length, 0);
  return { segments, totalChars };
}

export class StoryScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.lineIdx = 0;
    this.lineElapsed = 0;
    this.parsed = parseSegments(STORY_SCRIPT[0].text);
    this.revealedChars = 0;
    this.autoPlay = false;
    this.fastMode = false;
    this.logOpen = false;
    this.activeGlossaryTerm = null;
    this.mode = 'dialogue'; // 'dialogue' | 'chapter'
    this.chapterElapsed = 0;
    this.leftSpeakerId = 'aylin';
    this.rightSpeakerId = 'thea';
    this.lastRenderedChars = -1;
  }

  mount(container, opts = {}) {
    this.lineIdx = 0;
    this.lineElapsed = 0;
    this.autoPlay = false;
    this.fastMode = false;
    this.logOpen = false;
    this.activeGlossaryTerm = null;
    this.mode = opts.chapterCard ? 'chapter' : 'dialogue';
    this.chapterElapsed = 0;
    this.leftSpeakerId = 'aylin';
    this.rightSpeakerId = 'thea';
    this.lastRenderedChars = -1;

    const el = document.createElement('section');
    el.className = 'screen story-screen';
    el.innerHTML = `
      <div class="story-location-badge">
        <div>
          <div class="loc-main">晨星号 · 甲板瞭望台</div>
          <div class="loc-sub">AIRSHIP MORNING STAR // VOLCANIC ARCHIPELAGO RIM</div>
        </div>
      </div>

      <div class="story-controls">
        <button class="story-ctrl-btn" id="story-auto-btn">自动 AUTO</button>
        <button class="story-ctrl-btn" id="story-fast-btn">快进 FAST</button>
        <button class="story-ctrl-btn" id="story-log-btn">履历 LOG</button>
        <button class="story-ctrl-btn" id="story-skip-btn">跳过 SKIP ▶</button>
      </div>

      <div class="story-speakers-stage" id="story-speakers-stage"></div>

      <div id="story-glossary-host"></div>

      <div class="dialogue-container" id="dialogue-container">
        <div class="dialogue-speaker-tab" id="dialogue-speaker-tab"></div>
        <div class="dialogue-box" id="dialogue-box">
          <div class="dialogue-text" id="dialogue-text"></div>
          <div class="dialogue-footer">
            <span id="dialogue-progress-hint">点击高亮词条查看世界观解释 · 对话 1 / ${STORY_SCRIPT.length}</span>
            <span class="dialogue-next-indicator" id="dialogue-next-ind">
              <span>继续 [SPACE / CLICK]</span>
              <span class="dialogue-next-diamond"></span>
            </span>
          </div>
        </div>
      </div>

      <div id="story-log-host"></div>
      <div id="story-chapter-host"></div>
    `;

    container.appendChild(el);
    this.root = el;

    el.querySelector('#story-auto-btn').addEventListener('click', () => {
      this.autoPlay = !this.autoPlay;
      audio.playClick();
      this._syncControls();
    });
    el.querySelector('#story-fast-btn').addEventListener('click', () => {
      this.fastMode = !this.fastMode;
      audio.playClick();
      this._syncControls();
    });
    el.querySelector('#story-log-btn').addEventListener('click', () => {
      audio.playClick();
      this.toggleLog(!this.logOpen);
    });
    el.querySelector('#story-skip-btn').addEventListener('click', () => {
      audio.playClick();
      if (this.mode === 'dialogue') {
        this.showChapterCard();
      } else {
        this.app.navigate('quest');
      }
    });
    el.querySelector('#dialogue-box').addEventListener('click', (e) => {
      if (e.target.closest('.lore-term')) return;
      this.advance();
    });

    this._loadLine(0);
    if (this.mode === 'chapter') {
      this.showChapterCard();
    }
    this.update(0, 0);
  }

  unmount() {
    this.root = null;
  }

  _loadLine(idx) {
    this.lineIdx = idx;
    this.lineElapsed = 0;
    this.revealedChars = 0;
    this.lastRenderedChars = -1;
    this.activeGlossaryTerm = null;
    this._renderGlossary();

    const line = STORY_SCRIPT[idx];
    this.parsed = parseSegments(line.text);
    if (line.side === 'left') this.leftSpeakerId = line.speakerId;
    else this.rightSpeakerId = line.speakerId;

    this._renderSpeakers();
    this._renderSpeakerTab();
    this._syncControls();
    this._renderDialogueText(0);
  }

  _renderSpeakers() {
    const host = this.root?.querySelector('#story-speakers-stage');
    if (!host) return;
    const current = STORY_SCRIPT[this.lineIdx];
    const renderCard = (charId, side) => {
      const c = this.app.state.roster[charId];
      const elDef = ELEMENTS[c.element];
      const active = current.speakerId === charId;
      return `
        <div class="speaker-medallion ${active ? 'active' : ''}" data-side="${side}" style="border-color:${active ? elDef.light : 'rgba(242,204,114,0.3)'}">
          <div class="speaker-crest-ring" style="border-color:${elDef.color}; color:${elDef.light};">
            ${weaponIcon(c.weaponIcon, 46)}
          </div>
          <div class="speaker-medallion-name">${c.name}</div>
          <div class="speaker-medallion-role">${c.title}</div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="el-badge el-${c.element}">${elementIcon(c.element, 14)}${elDef.cn}属性</span>
            <span class="weapon-type-pill">${c.weaponType}</span>
          </div>
          <div class="speaker-voice-bars" data-voice-active="${active ? '1' : '0'}">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
      `;
    };
    host.innerHTML = renderCard(this.leftSpeakerId, 'left') + renderCard(this.rightSpeakerId, 'right');
  }

  _renderSpeakerTab() {
    const tab = this.root?.querySelector('#dialogue-speaker-tab');
    if (!tab) return;
    const line = STORY_SCRIPT[this.lineIdx];
    const c = this.app.state.roster[line.speakerId];
    const elDef = ELEMENTS[c.element];
    tab.innerHTML = `
      <span class="el-badge el-${c.element}">${elementIcon(c.element, 15)}${elDef.cn}</span>
      <span class="dialogue-speaker-name">${c.name}</span>
      <span class="dialogue-speaker-sub">${c.enName} · ${c.weaponType}</span>
    `;
    const hint = this.root?.querySelector('#dialogue-progress-hint');
    if (hint) {
      hint.textContent = `点击或悬停高亮词条查看世界观解释 · 对话 ${this.lineIdx + 1} / ${STORY_SCRIPT.length}`;
    }
  }

  _renderDialogueText(charCount) {
    const box = this.root?.querySelector('#dialogue-text');
    if (!box) return;
    let remaining = charCount;
    let html = '';
    for (const seg of this.parsed.segments) {
      if (remaining <= 0) break;
      const slice = seg.value.slice(0, remaining);
      remaining -= slice.length;
      if (seg.type === 'lore') {
        const isActive = this.activeGlossaryTerm === seg.value;
        html += `<span class="lore-term ${isActive ? 'active' : ''}" data-lore="${seg.value}">${slice}</span>`;
      } else {
        html += slice;
      }
    }
    box.innerHTML = html;

    box.querySelectorAll('.lore-term').forEach((span) => {
      const term = span.dataset.lore;
      span.addEventListener('mouseenter', () => {
        if (this.app.isExportMode()) return;
        this.openGlossary(term, false);
      });
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.playClick();
        if (this.activeGlossaryTerm === term) {
          this.closeGlossary();
        } else {
          this.openGlossary(term, true);
        }
      });
    });
  }

  openGlossary(term, playSound = true) {
    if (!LORE_GLOSSARY[term]) return;
    this.activeGlossaryTerm = term;
    if (playSound) audio.playHover();
    this._renderGlossary();
    this._renderDialogueText(this.revealedChars);
  }

  closeGlossary() {
    this.activeGlossaryTerm = null;
    this._renderGlossary();
    this._renderDialogueText(this.revealedChars);
  }

  _renderGlossary() {
    const host = this.root?.querySelector('#story-glossary-host');
    if (!host) return;
    if (!this.activeGlossaryTerm || !LORE_GLOSSARY[this.activeGlossaryTerm]) {
      host.innerHTML = '';
      return;
    }
    const g = LORE_GLOSSARY[this.activeGlossaryTerm];
    host.innerHTML = `
      <div class="glossary-popover" id="glossary-popover">
        <div class="glossary-header">
          <div>
            <div class="glossary-tag">世界观词典 · ${g.category}</div>
            <div class="glossary-title">${g.term} <span style="font-size:14px;color:var(--gold-700);letter-spacing:0.18em;margin-left:8px;">${g.en}</span></div>
          </div>
          <button class="glossary-close" id="glossary-close-btn">关闭 ✕</button>
        </div>
        <div class="glossary-body">${g.body}</div>
        <div class="glossary-meta">${g.meta}</div>
      </div>
    `;
    host.querySelector('#glossary-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      audio.playBack();
      this.closeGlossary();
    });
  }

  toggleLog(open) {
    this.logOpen = open;
    const host = this.root?.querySelector('#story-log-host');
    if (!host) return;
    if (!open) {
      host.innerHTML = '';
      return;
    }
    const entries = STORY_SCRIPT.slice(0, this.lineIdx + 1)
      .map((l) => {
        const c = this.app.state.roster[l.speakerId];
        return `<div class="story-log-entry"><strong>${c.name}</strong><span>${l.text.replace(/[【】]/g, '')}</span></div>`;
      })
      .join('');
    host.innerHTML = `
      <div class="story-log-modal">
        <div class="settings-header">
          <h2>剧情履历 · DIALOGUE LOG</h2>
          <button class="btn-back" id="story-log-close"><span class="keycap">ESC</span>关闭</button>
        </div>
        <div class="story-log-list">${entries}</div>
      </div>
    `;
    host.querySelector('#story-log-close').addEventListener('click', () => {
      audio.playBack();
      this.toggleLog(false);
    });
  }

  _syncControls() {
    if (!this.root) return;
    this.root.querySelector('#story-auto-btn')?.classList.toggle('active', this.autoPlay);
    this.root.querySelector('#story-fast-btn')?.classList.toggle('active', this.fastMode);
  }

  advance() {
    if (this.logOpen) return;
    if (this.mode === 'chapter') {
      audio.playClick();
      this.app.navigate('quest');
      return;
    }
    if (this.activeGlossaryTerm) {
      this.closeGlossary();
      return;
    }
    if (this.revealedChars < this.parsed.totalChars) {
      this.revealedChars = this.parsed.totalChars;
      this.lastRenderedChars = this.revealedChars;
      this._renderDialogueText(this.revealedChars);
      audio.playHover();
      return;
    }
    audio.playClick();
    if (this.lineIdx + 1 < STORY_SCRIPT.length) {
      this._loadLine(this.lineIdx + 1);
    } else {
      this.showChapterCard();
    }
  }

  showChapterCard() {
    this.mode = 'chapter';
    this.chapterElapsed = 0;
    this.activeGlossaryTerm = null;
    this._renderGlossary();
    audio.playTransition();
    const host = this.root?.querySelector('#story-chapter-host');
    if (!host) return;
    host.innerHTML = `
      <div class="chapter-card-overlay" id="chapter-card-overlay" style="cursor:pointer;">
        <svg class="chapter-astrolabe" id="chapter-astrolabe" viewBox="0 0 400 400" aria-hidden="true">
          <circle cx="200" cy="200" r="180" fill="none" stroke="#f2cc72" stroke-width="1.5" stroke-dasharray="10 6"/>
          <circle cx="200" cy="200" r="136" fill="none" stroke="#99d4ff" stroke-width="1"/>
          <polygon points="200,24 218,182 376,200 218,218 200,376 182,218 24,200 182,182" fill="none" stroke="#f2cc72" stroke-width="1.2"/>
        </svg>
        <div class="chapter-num-label" id="ch-num">${CHAPTER_CARD.number}</div>
        <div class="chapter-rule" id="ch-rule"></div>
        <div class="chapter-main-title" id="ch-title">${CHAPTER_CARD.title}</div>
        <div class="chapter-sub-title" id="ch-sub">${CHAPTER_CARD.subtitle}</div>
      </div>
    `;
    host.querySelector('#chapter-card-overlay').addEventListener('click', () => {
      audio.playClick();
      this.app.navigate('quest');
    });
  }

  onKeyDown(e) {
    if (e.key === 'Escape') {
      if (this.logOpen) {
        audio.playBack();
        this.toggleLog(false);
        return;
      }
      if (this.activeGlossaryTerm) {
        audio.playBack();
        this.closeGlossary();
        return;
      }
      audio.playBack();
      this.app.navigate('title', { openMenu: true });
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      this.advance();
    } else if (e.key === 'a' || e.key === 'A') {
      this.autoPlay = !this.autoPlay;
      audio.playClick();
      this._syncControls();
    } else if (e.key === 'f' || e.key === 'F') {
      this.fastMode = !this.fastMode;
      audio.playClick();
      this._syncControls();
    }
  }

  update(dt, simTime, skipDom = false) {
    if (!this.root) return;

    if (this.mode === 'chapter') {
      this.chapterElapsed += dt;
      if (skipDom) return;
      const overlay = this.root.querySelector('#chapter-card-overlay');
      if (overlay) {
        const p1 = easeOutCubic(this.chapterElapsed / 0.65);
        const p2 = easeOutCubic((this.chapterElapsed - 0.25) / 0.75);
        const p3 = easeOutCubic((this.chapterElapsed - 0.55) / 0.75);
        overlay.style.opacity = Math.min(1, p1 * 1.15).toFixed(3);
        const num = this.root.querySelector('#ch-num');
        const rule = this.root.querySelector('#ch-rule');
        const title = this.root.querySelector('#ch-title');
        const sub = this.root.querySelector('#ch-sub');
        const astro = this.root.querySelector('#chapter-astrolabe');
        if (num) num.style.opacity = p1.toFixed(3);
        if (rule) rule.style.transform = `scaleX(${p2.toFixed(3)})`;
        if (title) {
          title.style.opacity = p2.toFixed(3);
          title.style.transform = `translateY(${((1 - p2) * 22).toFixed(1)}px)`;
        }
        if (sub) sub.style.opacity = p3.toFixed(3);
        if (astro) astro.style.transform = `rotate(${(this.chapterElapsed * 14).toFixed(1)}deg)`;

        // In normal interactive mode, smoothly enter Quest Counter after chapter card finishes
        if (!this.app.isTourPlaying() && this.chapterElapsed > 3.6) {
          this.app.navigate('quest');
        }
      }
      return;
    }

    this.lineElapsed += dt;
    const speedSetting = this.app.state.settings.textSpeed === 'fast' ? 42 : 28;
    const cps = this.fastMode ? 120 : speedSetting;
    const targetChars = Math.min(this.parsed.totalChars, Math.floor(this.lineElapsed * cps));
    if (targetChars > this.revealedChars) {
      this.revealedChars = targetChars;
    }
    if (skipDom) return;
    if (this.revealedChars !== this.lastRenderedChars) {
      this.lastRenderedChars = this.revealedChars;
      this._renderDialogueText(this.revealedChars);
    }

    // Voice visualizer bars on active speaker medallion
    this.root.querySelectorAll('.speaker-voice-bars').forEach((wrap) => {
      const active = wrap.dataset.voiceActive === '1' && this.revealedChars < this.parsed.totalChars;
      wrap.querySelectorAll('span').forEach((bar, idx) => {
        const h = active ? 4 + Math.abs(Math.sin(simTime * 11 + idx * 1.4)) * 12 : 3;
        bar.style.height = `${h.toFixed(1)}px`;
      });
    });

    // Next indicator pulse
    const nextInd = this.root.querySelector('#dialogue-next-ind');
    if (nextInd) {
      const done = this.revealedChars >= this.parsed.totalChars;
      nextInd.style.opacity = done ? (0.65 + 0.35 * Math.sin(simTime * 5)).toFixed(2) : '0.25';
    }

    // Auto / Fast progression when not paused by glossary or tour script
    if (!this.app.isTourPlaying() && !this.activeGlossaryTerm && !this.logOpen) {
      const doneTime = this.parsed.totalChars / cps;
      if (this.fastMode && this.lineElapsed > doneTime + 0.55) {
        this.advance();
      } else if (this.autoPlay && this.lineElapsed > doneTime + 1.8) {
        this.advance();
      }
    }
  }
}
