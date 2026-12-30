/**
 * Left Project & Creation Panel:
 * - Compositions switcher & New Comp creation
 * - Live Demo Character swapper (regenerates stroke reveal, 3D extruded solid, deformation & sparks!)
 * - Quick Layer creation buttons for all 11 layer types
 * - Bundled Font Range & coverage info
 */

import { FONT_CATALOG, isCharSupported } from '../core/fontLoader.js';
import { createComp, createLayer } from '../core/project.js';

export class ProjectPanelController {
  constructor(app, rootEl) {
    this.app = app;
    this.rootEl = rootEl;
  }

  render() {
    const project = this.app.project;
    const activeComp = this.app.getActiveComp();
    if (!project || !activeComp) return;

    const heroSourceLayer = activeComp.layers.find((l) => l.id === 'lyr_source_text' && l.type === 'text');
    const curHeroChar = heroSourceLayer?.text?.content ?? project.heroCharacter ?? '锻';

    const compsHtml = project.comps.map((c) => `
      <button type="button" class="proj-comp-item ${c.id === activeComp.id ? 'active' : ''}" data-comp-id="${c.id}">
        <span class="proj-comp-name">${esc(c.name)}</span>
        <span class="proj-comp-meta">${c.width}×${c.height} · ${c.duration}s</span>
      </button>`).join('');

    const layerCreators = [
      ['shape', '+ 形状'],
      ['text', '+ 文字'],
      ['mesh3d', '+ 3D实体'],
      ['particle', '+ 粒子'],
      ['field', '+ 空间场'],
      ['light', '+ 灯光'],
      ['camera', '+ 摄像机'],
      ['null', '+ 空对象'],
      ['adjustment', '+ 调整层'],
      ['audio', '+ 音色'],
    ];

    this.rootEl.innerHTML = `
      <div class="proj-sec">
        <div class="proj-hdr">
          <span>工程合成 (${project.comps.length})</span>
          <button type="button" class="btn-xs" data-pact="new-comp">+ 新合成</button>
        </div>
        <div class="proj-comp-list">${compsHtml}</div>
      </div>

      ${heroSourceLayer ? `
        <div class="proj-sec proj-hero-box">
          <div class="proj-hdr"><span>锻字源字形切换</span></div>
          <div class="proj-char-row">
            <input type="text" class="proj-char-input" data-el="hero-char" maxlength="4" value="${esc(curHeroChar)}" aria-label="输入要锻造的汉字">
            <div class="proj-char-presets">
              ${['锻', '铸', '鼎', '钢', '龙', '炎'].map((ch) => `<button type="button" class="btn-xs ${curHeroChar === ch ? 'active' : ''}" data-preset-char="${ch}">${ch}</button>`).join('')}
            </div>
          </div>
          <p class="muted small">更改文字后，笔画书写、三维挤出块、锻打变形与迸溅火星全部即时重新生成。</p>
        </div>` : ''}

      <div class="proj-sec">
        <div class="proj-hdr"><span>创建图层</span></div>
        <div class="proj-add-grid">
          ${layerCreators.map(([t, label]) => `<button type="button" class="btn-add-lyr" data-add-layer="${t}">${label}</button>`).join('')}
        </div>
      </div>

      <div class="proj-sec">
        <div class="proj-hdr"><span>内置字库与范围</span></div>
        <div class="proj-fonts">
          ${FONT_CATALOG.map((f) => `
            <div class="proj-font-item">
              <div class="proj-font-name">${esc(f.name)}</div>
              <div class="muted small">${esc(f.coverage)}</div>
            </div>`).join('')}
        </div>
      </div>
    `;

    this.rootEl.querySelectorAll('[data-comp-id]').forEach((b) => {
      b.onclick = () => this.app.switchComp(b.dataset.compId);
    });

    this.rootEl.querySelector('[data-pact="new-comp"]')?.addEventListener('click', () => {
      this.app.history.pushSnapshot(this.app.project, '新建合成');
      const nc = createComp({ name: `合成 ${this.app.project.comps.length + 1}`, width: 1920, height: 1080, fps: 60, duration: 15 });
      this.app.project.comps.push(nc);
      this.app.switchComp(nc.id);
    });

    const heroInp = this.rootEl.querySelector('[data-el="hero-char"]');
    if (heroInp && heroSourceLayer) {
      const applyChar = (val) => {
        const clean = val.trim() || '锻';
        this.app.history.pushSnapshot(this.app.project, `更换锻造字为「${clean}」`);
        heroSourceLayer.text.content = clean;
        this.app.project.heroCharacter = clean;
        const nText = activeComp.nodeGraph?.nodes?.find((n) => n.id === 'nd_text');
        if (nText) nText.params.fallbackText = clean;
        if (!isCharSupported(heroSourceLayer.text.fontId, clean[0])) {
          this.app.showToast(`提示：字符 "${clean[0]}" 超出内置字库，将使用回退轮廓`);
        }
        this.app.requestRender();
        this.app.updateUI();
      };
      heroInp.onchange = () => applyChar(heroInp.value);
      this.rootEl.querySelectorAll('[data-preset-char]').forEach((btn) => {
        btn.onclick = () => applyChar(btn.dataset.presetChar);
      });
    }

    this.rootEl.querySelectorAll('[data-add-layer]').forEach((b) => {
      b.onclick = () => {
        const type = b.dataset.addLayer;
        this.app.history.pushSnapshot(this.app.project, `新建${type}图层`);
        const layer = createLayer(type, activeComp);
        activeComp.layers.unshift(layer);
        this.app.project.selectedLayerIds = [layer.id];
        this.app.requestRender();
        this.app.updateUI();
      };
    });
  }
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
