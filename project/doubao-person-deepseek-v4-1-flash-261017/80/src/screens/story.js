import {
  STORY, GLOSSARY, ELEMENTS, CHAR_BY_ID,
} from '../data.js';
import { icon } from '../icons.js';
import {
  q, qa, esc, clamp, charEmblem, elementStyle, elChip, astrolabeSVG, starField, smoothstep,
} from '../ui.js';

// Timeline used by the deterministic tour video for this screen (local seconds).
export const STORY_TOUR = {
  total: 14.3,
  chapterStart: 11.72,
  lines: [
    { start: 0.00, end: 2.30, cps: 40, gloss: null },
    { start: 2.30, end: 4.60, cps: 40, gloss: null },
    { start: 4.60, end: 7.95, cps: 40, gloss: { term: '天渊兽', start: 5.72, end: 7.42 } },
    { start: 7.95, end: 9.80, cps: 40, gloss: null },
    { start: 9.80, end: 11.68, cps: 40, gloss: null },
  ],
};

function charSpans(text) {
  return Array.from(text).map(ch => `<span class="dlg-char">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
}

export function buildDialogueMarkup(text) {
  const terms = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  while (i < text.length) {
    const term = terms.find(t => text.startsWith(t, i));
    if (term) {
      out += `<button class="glossary-term" type="button" data-term="${esc(term)}" aria-label="查看名词解释：${esc(term)}">${charSpans(term)}<span class="term-mark">?</span></button>`;
      i += term.length;
    } else {
      const ch = text[i];
      out += `<span class="dlg-char">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`;
      i += 1;
    }
  }
  return out;
}

function storyBackdrop() {
  return `
  <div class="story-bg" aria-hidden="true">
    <div class="story-sky"></div>
    ${starField(48, 41)}
    <div class="story-sun">
      <div class="story-sun-core"></div>
      <div class="story-sun-halo"></div>
      <div class="story-sun-ring"></div>
    </div>
    <div class="story-astro">${astrolabeSVG('story-astro-svg')}</div>
    <svg class="story-clouds" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sc1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff0cf" stop-opacity=".34"/><stop offset="1" stop-color="#16364e" stop-opacity=".76"/>
        </linearGradient>
        <linearGradient id="sc2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#d6e5dd" stop-opacity=".28"/><stop offset="1" stop-color="#0c2238" stop-opacity=".9"/>
        </linearGradient>
        <linearGradient id="sc3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#132c42"/><stop offset="1" stop-color="#071422"/>
        </linearGradient>
        <linearGradient id="scGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#ffe19a" stop-opacity="0"/><stop offset=".5" stop-color="#ffe19a" stop-opacity=".7"/><stop offset="1" stop-color="#ffe19a" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <g opacity=".85">
        <path d="M-80 610 C70 548 220 574 332 614 C430 648 530 600 628 580 C730 558 820 590 922 622 C1010 650 1104 600 1210 584 C1330 566 1460 596 1680 648 L1680 920 -80 920 Z" fill="url(#sc1)"/>
        <path d="M-60 668 C112 612 244 644 372 674 C486 700 590 654 716 650 C842 646 950 688 1088 682 C1240 676 1388 624 1538 646 L1680 676 1680 920 -60 920 Z" fill="url(#sc2)"/>
        <path d="M-40 748 C132 702 280 740 446 752 C612 764 760 720 932 736 C1090 750 1216 786 1382 768 C1498 756 1590 734 1670 748 L1670 920 -40 920 Z" fill="url(#sc3)"/>
        <path d="M0 622 C130 578 248 600 362 628 M690 596 C786 574 878 594 972 626 M1220 606 C1328 582 1436 584 1552 622" fill="none" stroke="url(#scGold)" stroke-width="1.5" opacity=".65"/>
      </g>
      <!-- distant tiny airship silhouette -->
      <g transform="translate(1130 322)" opacity=".65">
        <path d="M-90 18 C-52 12 -26 8 -2 5" stroke="#ffe19a" stroke-width="1" fill="none" stroke-dasharray="2 6" opacity=".65"/>
        <path d="M0 5 C10 -10 30 -14 46 -9 C56 -5 63 1 62 7 C48 14 22 16 2 12 Z" fill="#10283c" stroke="#e8b75d" stroke-width="1.1"/>
        <path d="M18 15 L27 25 L40 22 L35 14" fill="#0b1c2d" stroke="#e8b75d" stroke-width=".9"/>
        <path d="M54 13 C54 24 53 30 52 36" stroke="#ffe19a" stroke-width=".8" fill="none" opacity=".6"/>
      </g>
    </svg>
    <div class="story-horizon"></div>
    <div class="story-vignette"></div>
    <div class="story-grain"></div>
  </div>`;
}

export function createStoryScreen(ctx) {
  let root = null;
  let el = {};
  let screen = null;
  let chapterCard = false;
  let lineIndex = 0;
  let lastLineKey = '';
  let typed = false;
  let lineT = 0;
  let autoWait = 0;
  let chapterT = 0;
  let leaving = false;
  let activeTerm = null;
  let pinned = false;
  let tourGlossary = null;
  let tourLine = -1;
  let tourMode = null;
  let timerHandle = null;

  const lines = STORY.lines;

  function textSpeed() {
    const base = { slow: 20, normal: 30, fast: 44 }[ctx.state.settings.textSpeed] || 30;
    return base;
  }

  function currentSpeaker() {
    return STORY.speakers[lines[lineIndex].speaker] || STORY.speakers.narrator;
  }

  function renderLine() {
    const line = lines[lineIndex];
    const speaker = currentSpeaker();
    const char = speaker.charId ? CHAR_BY_ID[speaker.charId] : null;
    const accent = char ? ELEMENTS[char.element] : ELEMENTS.light;

    if (el.dialogueWrap) {
      el.dialogueWrap.style.setProperty('--sp-el', accent.color);
      el.dialogueWrap.style.setProperty('--sp-soft', accent.soft);
      el.dialogueWrap.style.setProperty('--sp-line', accent.line);
    }

    if (el.speakerSlot) {
      el.speakerSlot.innerHTML = `
        ${char ? charEmblem(char, 96) : `<span class="narrator-emblem">${icon('compass')}</span>`}
        <div class="speaker-meta">
          <div class="speaker-name-row">
            <span class="speaker-name">${esc(speaker.name)}</span>
            ${char ? elChip(char.element, { only: true }) : ''}
          </div>
          <span class="speaker-en">${esc(speaker.en)}</span>
          <span class="speaker-role">${esc(speaker.role)}</span>
        </div>`;
      el.speakerSlot.classList.remove('switch-in');
      void el.speakerSlot.offsetWidth;
      el.speakerSlot.classList.add('switch-in');
    }
    if (el.dialogueText) {
      el.dialogueText.innerHTML = buildDialogueMarkup(line.text);
      el.dialogueText.dataset.line = String(lineIndex);
    }
    if (el.lineCounter) {
      el.lineCounter.innerHTML = `${String(lineIndex + 1).padStart(2, '0')}<i>/</i>${String(lines.length).padStart(2, '0')}`;
    }
    if (el.progressPips) {
      qa('.pip', el.progressPips).forEach((p, i) => p.classList.toggle('done', i <= lineIndex));
    }
    lineT = 0;
    typed = false;
    autoWait = 0;
    hideGlossary(true);
    applyVisible(0);
    screen.dataset.line = String(lineIndex);
    screen.dataset.typed = 'false';
  }

  function applyVisible(count) {
    if (!el.dialogueText) return;
    const chars = qa('.dlg-char', el.dialogueText);
    const n = Math.max(0, Math.min(count, chars.length));
    for (let i = 0; i < chars.length; i++) chars[i].classList.toggle('on', i < n);
    qa('.glossary-term', el.dialogueText).forEach(btn => {
      const all = qa('.dlg-char', btn);
      btn.classList.toggle('fully-visible', all.every(c => c.classList.contains('on')));
    });
    const total = chars.length;
    const isTyped = n >= total;
    if (isTyped !== typed) {
      typed = isTyped;
      if (screen) screen.dataset.typed = String(typed);
      if (el.typingCaret) el.typingCaret.classList.toggle('idle', typed);
      if (el.nextHint) el.nextHint.classList.toggle('ready', typed);
    }
  }

  function totalChars() {
    return qa('.dlg-char', el.dialogueText).length;
  }

  function revealAll() {
    const total = totalChars();
    lineT = total / Math.max(1, textSpeed());
    applyVisible(total);
    typed = true;
  }

  function advance() {
    if (chapterCard || leaving) return;
    hideGlossary(true);
    if (lineIndex < lines.length - 1) {
      lineIndex += 1;
      ctx.state.story.line = lineIndex;
      renderLine();
    } else {
      showChapterCard();
    }
  }

  function showChapterCard() {
    if (chapterCard) return;
    chapterCard = true;
    chapterT = 0;
    ctx.state.story.chapterCard = true;
    ctx.state.story.screenMode = 'chapter';
    screen.dataset.mode = 'chapter';
    hideGlossary(true);
    el.chapterCard?.classList.add('active');
    el.chapterCard?.setAttribute('aria-hidden', 'false');
    // reset chapter animations in interactive mode
    qa('.cc-anim', el.chapterCard).forEach(n => { n.style.opacity = ''; n.style.transform = ''; });
    if (tourMode) applyTourChapter(0);
  }

  function hideChapterCard() {
    chapterCard = false;
    chapterT = 0;
    ctx.state.story.chapterCard = false;
    ctx.state.story.screenMode = 'dialogue';
    screen.dataset.mode = 'dialogue';
    el.chapterCard?.classList.remove('active');
    el.chapterCard?.setAttribute('aria-hidden', 'true');
  }

  async function proceedToQuest() {
    if (leaving) return;
    leaving = true;
    ctx.state.story.chapterCard = false;
    ctx.state.story.screenMode = 'dialogue';
    await ctx.navigate('quest', { push: true });
  }

  function positionGlossary(termEl) {
    if (!el.glossaryPop || !el.screen || !termEl) return;
    const scale = Number(ctx.stage?.dataset.scale || 1) || 1;
    const sRect = el.screen.getBoundingClientRect();
    const tRect = termEl.getBoundingClientRect();
    const cx = (tRect.left + tRect.right) / 2 - sRect.left;
    const top = (tRect.top - sRect.top) / scale;
    const bottom = (tRect.bottom - sRect.top) / scale;
    const popW = 430;
    const popH = el.glossaryPop.offsetHeight || 180;
    let left = clamp(cx / scale - popW / 2, 26, 1600 - popW - 26);
    let y = top - popH - 18;
    let below = false;
    if (y < 96) { y = bottom + 18; below = true; }
    el.glossaryPop.style.left = `${left.toFixed(1)}px`;
    el.glossaryPop.style.top = `${y.toFixed(1)}px`;
    el.glossaryPop.style.setProperty('--arrow-x', `${clamp(cx / scale - left, 26, popW - 26).toFixed(1)}px`);
    el.glossaryPop.classList.toggle('below', below);
  }

  function showGlossary(term, isPinned = false) {
    const data = GLOSSARY[term];
    if (!data || !el.glossaryPop) return;
    const termEl = qa('.glossary-term', el.dialogueText).find(b => b.dataset.term === term);
    if (!termEl) return;
    activeTerm = term;
    pinned = isPinned;
    ctx.state.story.glossary = term;
    qa('.glossary-term', el.dialogueText).forEach(b => b.classList.toggle('active', b.dataset.term === term));
    el.glossaryPop.innerHTML = `
      <div class="gloss-head">
        <span class="gloss-kicker">${icon('book')} 世界观名词 · GLOSSARY</span>
        <span class="gloss-en">${esc(data.en)}</span>
      </div>
      <div class="gloss-title-row">
        <h3>${esc(term)}</h3>
        <span class="gloss-reading">${esc(data.reading)}</span>
      </div>
      <div class="gloss-rule"><i></i><span></span><i></i></div>
      <p>${esc(data.text)}</p>
      <span class="gloss-arrow"></span>`;
    el.glossaryPop.classList.add('show');
    positionGlossary(termEl);
    if (screen) screen.dataset.glossary = term;
  }

  function hideGlossary(force = false) {
    if (pinned && !force) return;
    activeTerm = null;
    pinned = false;
    if (el.glossaryPop) el.glossaryPop.classList.remove('show');
    qa('.glossary-term', el.dialogueText || document).forEach(b => b.classList.remove('active'));
    ctx.state.story.glossary = null;
    if (screen) delete screen.dataset.glossary;
  }

  function toggleAuto() {
    ctx.state.story.auto = !ctx.state.story.auto;
    if (ctx.state.story.auto) ctx.state.story.fast = false;
    autoWait = 0;
    syncModeButtons();
  }

  function toggleFast() {
    ctx.state.story.fast = !ctx.state.story.fast;
    if (ctx.state.story.fast) ctx.state.story.auto = false;
    autoWait = 0;
    syncModeButtons();
  }

  function syncModeButtons() {
    el.autoBtn?.classList.toggle('active', Boolean(ctx.state.story.auto));
    el.autoBtn?.setAttribute('aria-pressed', String(Boolean(ctx.state.story.auto)));
    el.fastBtn?.classList.toggle('active', Boolean(ctx.state.story.fast));
    el.fastBtn?.setAttribute('aria-pressed', String(Boolean(ctx.state.story.fast)));
  }

  function handleDialogueClick(e) {
    if (chapterCard) {
      if (chapterT > 0.22) proceedToQuest();
      return;
    }
    if (e.target.closest('.glossary-term') || e.target.closest('.glossary-pop') ||
        e.target.closest('.story-ctrl') || e.target.closest('.back-btn') || e.target.closest('.story-side')) {
      return;
    }
    if (activeTerm && pinned) { hideGlossary(true); return; }
    if (!typed) { revealAll(); return; }
    advance();
  }

  function handleGlossaryOver(e) {
    const termEl = e.target.closest('.glossary-term');
    if (!termEl || !termEl.classList.contains('fully-visible')) return;
    if (termEl.contains(e.relatedTarget)) return;
    if (tourMode) return;
    if (!activeTerm || !pinned) showGlossary(termEl.dataset.term, false);
  }
  function handleGlossaryOut(e) {
    const termEl = e.target.closest('.glossary-term');
    if (!termEl) return;
    if (termEl.contains(e.relatedTarget)) return;
    if (e.relatedTarget?.closest?.('.glossary-pop')) return;
    if (!pinned && !tourMode) hideGlossary(true);
  }
  function handleGlossaryClick(e) {
    const termEl = e.target.closest('.glossary-term');
    if (!termEl) return;
    // Until the typewriter has revealed the whole term, clicking it should simply reveal text.
    if (!termEl.classList.contains('fully-visible')) return;
    e.stopPropagation();
    const term = termEl.dataset.term;
    if (pinned && activeTerm === term) hideGlossary(true);
    else showGlossary(term, true);
  }

  function bind() {
    el.screen = q('.screen-story', root);
    screen = el.screen;
    el.dialogueWrap = q('.dialogue-wrap', root);
    el.speakerSlot = q('.dialogue-speaker', root);
    el.dialogueText = q('.dialogue-text', root);
    el.glossaryPop = q('.glossary-pop', root);
    el.chapterCard = q('.chapter-card', root);
    el.autoBtn = q('.story-ctrl[data-ctrl="auto"]', root);
    el.fastBtn = q('.story-ctrl[data-ctrl="fast"]', root);
    el.lineCounter = q('.line-counter', root);
    el.progressPips = q('.dialogue-pips', root);
    el.typingCaret = q('.typing-caret', root);
    el.nextHint = q('.next-hint', root);

    el.screen.addEventListener('click', handleDialogueClick);
    q('.back-btn', root)?.addEventListener('click', e => { e.stopPropagation(); ctx.back(); });
    el.autoBtn?.addEventListener('click', e => { e.stopPropagation(); toggleAuto(); });
    el.fastBtn?.addEventListener('click', e => { e.stopPropagation(); toggleFast(); });
    el.dialogueText?.addEventListener('mouseover', handleGlossaryOver);
    el.dialogueText?.addEventListener('mouseout', handleGlossaryOut);
    el.dialogueText?.addEventListener('click', handleGlossaryClick);
    el.glossaryPop?.addEventListener('click', e => { e.stopPropagation(); hideGlossary(true); });
    el.chapterCard?.addEventListener('click', e => {
      e.stopPropagation();
      if (chapterT > 0.22) proceedToQuest();
    });
    q('.story-skip-card', root)?.addEventListener('click', e => { e.stopPropagation(); proceedToQuest(); });
  }

  function onKey(e) {
    if (e.repeat) return;
    if (e.key === 'Escape') { e.preventDefault(); ctx.back(); return; }
    if (e.key === 'Tab') return;
    if (chapterCard) {
      if (['Enter', ' ', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        if (chapterT > 0.22) proceedToQuest();
      }
      return;
    }
    const active = document.activeElement;
    if (active?.classList?.contains('glossary-term')) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const term = active.dataset.term;
        if (pinned && activeTerm === term) hideGlossary(true); else showGlossary(term, true);
        return;
      }
    }
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (activeTerm && pinned) { hideGlossary(true); return; }
      if (!typed) revealAll(); else advance();
    } else if (e.key.toLowerCase() === 'a') {
      e.preventDefault(); toggleAuto();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault(); toggleFast();
    }
  }

  function tick(dt) {
    if (tourMode) return;
    if (chapterCard) {
      chapterT += dt;
      if (chapterT >= 3.65 && !leaving) proceedToQuest();
      return;
    }
    if (!el.dialogueText) return;
    const total = totalChars();
    const cps = textSpeed() * (ctx.state.story.fast ? 6 : 1);
    if (!typed) {
      lineT += dt;
      const n = Math.min(total, Math.floor(lineT * cps));
      applyVisible(n);
    } else if (ctx.state.story.auto || ctx.state.story.fast) {
      autoWait += dt;
      const wait = ctx.state.story.fast ? 0.42 : 1.9;
      if (autoWait >= wait) {
        autoWait = 0;
        advance();
      }
    }
  }

  function chapterMarkup() {
    const c = STORY.chapter;
    return `
    <div class="chapter-card" aria-hidden="true">
      <div class="cc-backdrop" aria-hidden="true">
        <div class="cc-stars">${starField(54, 67)}</div>
        <div class="cc-astro">${astrolabeSVG('cc-astro-svg')}</div>
        <div class="cc-glow"></div>
        <div class="cc-bands"></div>
      </div>
      <div class="cc-inner">
        <div class="cc-rule-top cc-anim"><i></i><span></span><i></i></div>
        <div class="cc-no cc-anim"><span class="cc-no-cn">${esc(c.no)}</span><span class="cc-no-en">${esc(c.noEn)}</span></div>
        <h2 class="cc-title cc-anim">${Array.from(c.title).map(ch => `<span>${esc(ch)}</span>`).join('')}</h2>
        <div class="cc-rule-mid cc-anim"><i></i><span>${icon('compass')}</span><i></i></div>
        <div class="cc-en cc-anim">${esc(c.en)}</div>
        <div class="cc-meta cc-anim"><span>浮空历 812 年</span><i></i><span>火山岛 · 熔炉之巅</span><i></i><span>空行者小队「晨星」</span></div>
      </div>
      <div class="cc-seal cc-anim"><span>风</span><span>起</span></div>
      <div class="cc-side-left cc-anim">LEGEND OF THE FLOATING ISLES · CHAPTER I</div>
      <button class="cc-hint story-skip-card" type="button">按任意键继续 <span>PRESS ANY KEY</span></button>
    </div>`;
  }

  function applyTourChapter(ct) {
    if (!el.chapterCard) return;
    ct = Math.max(0, ct);
    const astro = q('.cc-astro', el.chapterCard);
    if (astro) astro.style.transform = `rotate(${(ct * 2.2 - 8).toFixed(2)}deg)`;
    const topRule = q('.cc-rule-top', el.chapterCard);
    if (topRule) {
      const p = smoothstep(0.05, 0.75, ct);
      topRule.style.opacity = String(p);
      qa('i', topRule).forEach(i => i.style.transform = `scaleX(${p.toFixed(3)})`);
    }
    const no = q('.cc-no', el.chapterCard);
    if (no) {
      const p = smoothstep(0.16, 0.72, ct);
      no.style.opacity = String(p);
      no.style.transform = `translate3d(${((1 - p) * -34).toFixed(2)}px,0,0)`;
    }
    const title = q('.cc-title', el.chapterCard);
    if (title) {
      const p = smoothstep(0.32, 1.12, ct);
      title.style.opacity = '1';
      title.style.clipPath = `inset(-10% ${((1 - p) * 100).toFixed(2)}% -10% 0)`;
      title.style.transform = `translate3d(${((1 - p) * 26).toFixed(2)}px,0,0)`;
    }
    const mid = q('.cc-rule-mid', el.chapterCard);
    if (mid) {
      const p = smoothstep(0.78, 1.25, ct);
      mid.style.opacity = String(p);
      qa('i', mid).forEach(i => i.style.transform = `scaleX(${p.toFixed(3)})`);
    }
    const en = q('.cc-en', el.chapterCard);
    if (en) {
      const p = smoothstep(0.92, 1.35, ct);
      en.style.opacity = String(p);
      en.style.transform = `translateY(${((1 - p) * 10).toFixed(2)}px)`;
    }
    const meta = q('.cc-meta', el.chapterCard);
    if (meta) {
      const p = smoothstep(1.05, 1.5, ct);
      meta.style.opacity = String(p);
    }
    const seal = q('.cc-seal', el.chapterCard);
    if (seal) {
      const p = smoothstep(1.15, 1.55, ct);
      seal.style.opacity = String(p);
      seal.style.transform = `rotate(-6deg) scale(${(1.55 - 0.55 * p).toFixed(3)})`;
    }
    const side = q('.cc-side-left', el.chapterCard);
    if (side) side.style.opacity = String(smoothstep(0.2, 0.9, ct) * 0.75);
    const hint = q('.cc-hint', el.chapterCard);
    if (hint) hint.style.opacity = String(smoothstep(1.35, 1.85, ct) * 0.9);
  }

  function mount(rootEl) {
    root = rootEl;
    chapterCard = false; lineIndex = 0; typed = false; lineT = 0; autoWait = 0; chapterT = 0;
    leaving = false; activeTerm = null; pinned = false; tourGlossary = null; tourLine = -1; tourMode = null;
    ctx.state.story.line = 0;
    ctx.state.story.chapterCard = false;
    ctx.state.story.glossary = null;
    ctx.state.story.screenMode = 'dialogue';

    const pro = STORY.prologue;
    root.innerHTML = `
    <section class="screen screen-story" data-mode="dialogue">
      ${storyBackdrop()}
      <header class="story-top">
        <div class="story-chapter-tag">
          <div class="sct-kicker"><span class="code-diamond"></span>${esc(pro.en)}</div>
          <div class="sct-title"><b>${esc(pro.label)}</b><i></i><span>${esc(pro.name)}</span></div>
        </div>
        <div class="story-side-tag">
          <span>主线剧情</span><i></i><span>晨星号 · 甲板</span>
        </div>
      </header>
      <button class="back-btn story-back" type="button">${icon('arrowLeft')}<span>返回标题</span></button>

      <div class="story-act-mark act-1" aria-hidden="true">序</div>
      <div class="story-caption" aria-hidden="true">
        <span class="cap-line"></span>
        <span>SKYWARD CHRONICLE · PROLOGUE</span>
      </div>

      <div class="dialogue-wrap" aria-live="polite">
        <div class="dialogue-frame" aria-hidden="true">
          <span class="df-corner tl"></span><span class="df-corner tr"></span>
          <span class="df-corner bl"></span><span class="df-corner br"></span>
        </div>
        <div class="dialogue-speaker"></div>
        <div class="dialogue-main">
          <div class="dialogue-head">
            <div class="dialogue-pips"><span class="pip"></span><span class="pip"></span><span class="pip"></span><span class="pip"></span><span class="pip"></span></div>
            <span class="dialogue-en">DIALOGUE</span>
            <div class="line-counter">01<i>/</i>05</div>
          </div>
          <div class="dialogue-text"></div>
          <span class="typing-caret" aria-hidden="true"></span>
        </div>
        <div class="dialogue-controls">
          <button class="story-ctrl" type="button" data-ctrl="auto" aria-pressed="false">${icon('auto')}<span>自动</span><em>A</em></button>
          <button class="story-ctrl" type="button" data-ctrl="fast" aria-pressed="false">${icon('fast')}<span>快进</span><em>F</em></button>
        </div>
        <div class="next-hint"><span class="keycap">Space</span><span>点击继续</span><i class="hint-chevron">${icon('chevronRight')}</i></div>
      </div>

      <div class="glossary-pop" role="tooltip"></div>
      ${chapterMarkup()}
    </section>`;
    bind();
    renderLine();
    syncModeButtons();
  }

  function applyTour(t) {
    if (!el.screen) return;
    tourMode = true;
    const chapterStart = STORY_TOUR.chapterStart;
    if (t >= chapterStart) {
      if (!chapterCard) {
        chapterCard = true;
        ctx.state.story.chapterCard = true;
        screen.dataset.mode = 'chapter';
        el.chapterCard?.classList.add('active');
        el.chapterCard?.setAttribute('aria-hidden', 'false');
        // reset animations so inline values rule in export
        qa('.cc-anim', el.chapterCard).forEach(n => { n.style.opacity = ''; n.style.transform = ''; });
        // clear inline clip-path from previous runs
        const title = q('.cc-title', el.chapterCard);
        if (title) { title.style.clipPath = ''; title.style.opacity = ''; title.style.transform = ''; }
      }
      ctx.state.story.screenMode = 'chapter';
      applyTourChapter(t - chapterStart);
      return;
    }
    if (chapterCard) {
      chapterCard = false;
      ctx.state.story.chapterCard = false;
      screen.dataset.mode = 'dialogue';
      el.chapterCard?.classList.remove('active');
      el.chapterCard?.setAttribute('aria-hidden', 'true');
    }
    const idx = STORY_TOUR.lines.findIndex(l => t >= l.start && t < l.end);
    const li = idx < 0 ? 0 : idx;
    if (li !== tourLine) {
      tourLine = li;
      lineIndex = li;
      ctx.state.story.line = li;
      screen.dataset.line = String(li);
      hideGlossary(true);
      renderLine();
    }
    const sched = STORY_TOUR.lines[li];
    const lt = Math.max(0, t - sched.start);
    const total = totalChars();
    const n = Math.min(total, Math.floor(lt * sched.cps));
    applyVisible(n);
    typed = n >= total;
    screen.dataset.typed = String(typed);

    // glossary popup in line 3
    const g = sched.gloss;
    if (g && t >= g.start && t <= g.end) {
      if (!(activeTerm === g.term && el.glossaryPop.classList.contains('show'))) {
        showGlossary(g.term, true);
        activeTerm = g.term; pinned = false; // tour-managed
      } else {
        positionGlossary(qa('.glossary-term', el.dialogueText).find(b => b.dataset.term === g.term));
      }
      tourGlossary = g.term;
    } else if (tourGlossary) {
      tourGlossary = null;
      activeTerm = null; pinned = false;
      el.glossaryPop?.classList.remove('show');
      qa('.glossary-term', el.dialogueText).forEach(b => b.classList.remove('active'));
      delete screen.dataset.glossary;
    }
    // controls light up automatically while in auto playback
    el.autoBtn?.classList.toggle('active', true);
    el.autoBtn?.setAttribute('aria-pressed', 'true');
    el.fastBtn?.classList.remove('active');
  }

  function destroy() {
    if (timerHandle) clearTimeout(timerHandle);
    root = null; el = {}; screen = null; tourMode = null;
  }

  return { name: 'story', mount, destroy, onKey, tick, applyTour, advance, revealAll };
}