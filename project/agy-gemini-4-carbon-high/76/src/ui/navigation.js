/**
 * Chapter Typography Synchronizer & Accessible Vertical Reticle Navigation Rail.
 * Obeys §3.1 (only title + 1-2 poetic lines per chapter, zero charts/panels),
 * §2.7 (silent pure-visual resting end frame), and §3.4/§3.5 (keyboard accessible nav + progress).
 */

import { CHAPTERS } from '../core/timeline.js';
import { clamp, smoothstep, bellCurve } from '../core/math.js';

export class ChapterNavigationUI {
  constructor(state, soundscape) {
    this.state = state;
    this.soundscape = soundscape;
    this.navListEl = document.getElementById('chapter-nav-list');
    this.progressFillEl = document.getElementById('nav-progress-fill');
    this.stageChaptersEl = document.getElementById('chapter-typography-stage');
    this.hintEl = document.getElementById('gesture-whisper');

    this.navButtons = [];
    this.chapterPanels = [];

    this.buildDOM();
  }

  buildDOM() {
    // 1. Build 8 Floating Chapter Poster Typography Panels inside <main>
    this.stageChaptersEl.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      const article = document.createElement('section');
      article.className = `chapter-poster align-${ch.align}`;
      article.id = `poster-${ch.id}`;
      article.dataset.index = String(idx);

      const stamp = document.createElement('div');
      stamp.className = 'chapter-stamp';
      stamp.innerHTML = `<span class="chapter-roman">${ch.roman}</span><span class="stamp-sep" aria-hidden="true"></span><span lang="en">${ch.stamp}</span>`;
      article.appendChild(stamp);

      // Single <h1> on opening chapter, <h2> on subsequent chapters (Modern Web Guidance accessibility rule)
      const heading = document.createElement(idx === 0 ? 'h1' : 'h2');
      heading.className = 'chapter-title';
      heading.textContent = ch.title;
      article.appendChild(heading);

      if (ch.lines.length > 0) {
        const prose = document.createElement('p');
        prose.className = 'chapter-prose';
        prose.innerHTML = ch.lines.join('<br>');
        article.appendChild(prose);
      }

      this.stageChaptersEl.appendChild(article);
      this.chapterPanels.push(article);
    });

    // 2. Build Accessible Vertical Reticle Navigation Rail (<nav aria-label="篇章导航">)
    this.navListEl.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      const li = document.createElement('li');
      li.className = 'nav-stop-item';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-stop-btn';
      btn.id = `nav-btn-${idx + 1}`;
      btn.setAttribute('aria-label', `${ch.roman} ${ch.title}`);
      btn.innerHTML = `
        <span class="nav-stop-label">${ch.title}</span>
        <span class="nav-stop-roman" aria-hidden="true">${ch.roman}</span>
        <span class="nav-stop-reticle" aria-hidden="true"></span>
      `;

      btn.addEventListener('click', () => {
        this.state.startNavGlide(ch.anchor);
        if (this.soundscape) {
          this.soundscape.triggerChime(440 + idx * 45, 0.05);
        }
      });

      li.appendChild(btn);
      this.navListEl.appendChild(li);
      this.navButtons.push(btn);
    });
  }

  update(sceneFrame) {
    const p = sceneFrame.progress;
    const activeIdx = sceneFrame.chapterIndex;
    this.state.activeChapter = activeIdx;

    // Compositor-only transform on progress indicator
    if (this.progressFillEl) {
      this.progressFillEl.style.transform = `scaleY(${clamp(p, 0, 1).toFixed(4)})`;
    }

    // Update active state & aria-current on chapter buttons
    for (let i = 0; i < this.navButtons.length; i++) {
      const isCurrent = i === activeIdx;
      const btn = this.navButtons[i];
      btn.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    }

    // Animate chapter poster typography smoothly with scroll (stops motionless when scroll stops!)
    for (let i = 0; i < CHAPTERS.length; i++) {
      const ch = CHAPTERS[i];
      const panel = this.chapterPanels[i];
      let vis = 0;
      let shiftY = 0;

      if (i === 0) {
        // Opening poster is 100% present & arresting on Screen 1 (p = 0), then glides away gently
        vis = 1 - smoothstep(0.088, 0.128, p);
        shiftY = -smoothstep(0.085, 0.130, p) * 26;
      } else if (i === CHAPTERS.length - 1) {
        // §2.7: Ending chapter briefly whispers 'VIII · 归于方寸' during return flight (0.915..0.965),
        // then fades completely to 0 before p = 1.000 so the work ends purely on the silent visual image!
        vis = bellCurve(p, 0.914, 0.928, 0.954, 0.974);
        shiftY = (1 - vis) * 14;
      } else {
        const span = ch.end - ch.start;
        vis = bellCurve(p, ch.start + span * 0.04, ch.start + span * 0.18, ch.end - span * 0.18, ch.end - span * 0.03);
        const enterShift = (1 - smoothstep(ch.start + span * 0.04, ch.start + span * 0.20, p)) * 22;
        const exitShift = -smoothstep(ch.end - span * 0.20, ch.end - span * 0.03, p) * 22;
        shiftY = enterShift + exitShift;
      }

      if (vis <= 0.004) {
        panel.style.opacity = '0';
        panel.style.pointerEvents = 'none';
        panel.style.visibility = 'hidden';
      } else {
        panel.style.visibility = 'visible';
        panel.style.opacity = vis.toFixed(3);
        panel.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
        panel.style.pointerEvents = 'none';
      }
    }

    // Update subtle contextual gesture whisper (fades away cleanly on final frame §2.7)
    if (this.hintEl) {
      const endFade = 1 - smoothstep(0.95, 0.985, p);
      const whispers = [
        '拖拽旋转或剖切封装 · 点击拆解层叠',
        '移动光标照亮硅城街区 · 点击拆解与复位',
        '拖拽环视微缩峡谷 · 点击切换显存潮流',
        '点击画面开启或截断显存洪流 · 观察待哺与满载',
        '移动光标推动局部微缩透镜 · 唤醒四阶色深细节',
        '点击拨动张量经纬 · 切换推理凝结意象',
        '拖拽环视整机柜铜脊与冷液管路',
        ''
      ];
      const txt = whispers[activeIdx] || '';
      this.hintEl.textContent = txt;
      this.hintEl.style.opacity = (txt ? 0.72 * endFade : 0).toFixed(3);
    }
  }
}
