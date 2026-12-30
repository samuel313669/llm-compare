// Left Panel: Project Compositions, Comp Settings, Pre-Comp Reuse & Quick Hero Character Control

import { createComp, createLayer } from '../core/project.js';
import { getBuiltinCharInfo } from '../core/fonts.js';

export class ProjectPanel {
  constructor(containerEl, tabsEl, app) {
    this.container = containerEl;
    this.tabsEl = tabsEl;
    this.app = app;
  }

  render() {
    const project = this.app.project;
    const comp = this.app.getActiveComp();
    if (!project || !comp) return;

    // 1. Render Composition Tabs above Viewport
    this.tabsEl.innerHTML = '';
    for (const c of project.comps) {
      const btn = document.createElement('button');
      btn.className = 'comp-tab' + (c.id === comp.id ? ' active' : '');
      btn.textContent = `${c.name} (${c.duration}s)`;
      btn.addEventListener('click', () => this.app.setActiveComp(c.id));
      this.tabsEl.appendChild(btn);
    }

    // 2. Render Left Project Explorer Body
    const html = [];

    // Composition list card
    html.push(`<div class="sec-card"><div class="sec-title"><span>合成列表 (${project.comps.length})</span></div><div class="sec-body">`);
    for (const c of project.comps) {
      const active = c.id === comp.id ? 'active' : '';
      html.push(`
        <div class="comp-list-item ${active}" data-comp-id="${c.id}">
          <span style="overflow:clip;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(c.name)}</span>
          <span style="display:flex;gap:3px;align-items:center">
            <small style="color:var(--text-dim)">${c.layers.length}层</small>
            ${c.id !== comp.id ? `<button class="mini-btn" data-insert-comp="${c.id}" title="作为预合成图层引用到当前合成">+引用</button>` : ''}
          </span>
        </div>
      `);
    }
    html.push(`</div></div>`);

    // Quick Hero Text Swap (if current comp has a text layer, let user test regenerating everything with 1 click!)
    const heroText = comp.layers.find(l => l.type === 'text');
    if (heroText) {
      const fInfo = getBuiltinCharInfo(heroText.text.font);
      html.push(`
        <div class="sec-card">
          <div class="sec-title"><span>主字形源（实时联动）</span><span style="color:var(--accent)">${escapeHtml(heroText.text.content)}</span></div>
          <div class="sec-body">
            <div class="prop-row-simple">
              <span class="prop-label">当前文字</span>
              <input id="quick-hero-text" class="txt-input" value="${escapeHtml(heroText.text.content)}" />
            </div>
            <div class="chip-row">
              ${['锻', '铸', '锋', '铁', '铭', '器', '火', '龙'].map(ch =>
                `<button class="char-chip" data-quick-char="${ch}">${ch}</button>`
              ).join('')}
            </div>
            <div style="font-size:10.5px;color:var(--text-muted)">
              修改字形后，笔画、三维挤出块、锤击变形、阴影与火星均实时重建。<br/>
              内置矢量字库: ${fInfo.count} 字 + 任意汉字实时矢量化。
            </div>
          </div>
        </div>
      `);
    }

    // Active Composition Settings
    html.push(`
      <div class="sec-card">
        <div class="sec-title"><span>当前合成设置</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">名称</span>
            <input class="txt-input" data-comp-field="name" value="${escapeHtml(comp.name)}" />
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">尺寸 (px)</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" min="320" max="3840" step="10" data-comp-field="width" value="${comp.width}" />
              <input class="num-input" type="number" min="240" max="2160" step="10" data-comp-field="height" value="${comp.height}" />
            </div>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">帧率 / 时长</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" min="12" max="120" step="1" data-comp-field="fps" value="${comp.fps}" title="FPS" />
              <input class="num-input" type="number" min="1" max="120" step="0.5" data-comp-field="duration" value="${comp.duration}" title="时长(秒)" />
            </div>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">工作区 (s)</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" min="0" max="${comp.duration}" step="0.1" data-comp-field="workStart" value="${comp.workStart.toFixed(2)}" />
              <input class="num-input" type="number" min="0.1" max="${comp.duration}" step="0.1" data-comp-field="workEnd" value="${comp.workEnd.toFixed(2)}" />
            </div>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">快门角/相位</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" min="0" max="360" step="10" data-comp-field="shutterAngle" value="${comp.shutterAngle}" title="快门角度" />
              <input class="num-input" type="number" min="-180" max="180" step="10" data-comp-field="shutterPhase" value="${comp.shutterPhase}" title="快门相位" />
            </div>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">背景颜色</span>
            <div style="display:flex;align-items:center;gap:6px">
              <input class="color-input" type="color" data-comp-field="bgColor" value="${comp.bgColor === 'transparent' ? '#090b0f' : comp.bgColor}" />
              <label style="display:flex;align-items:center;gap:3px;font-size:10.5px;color:var(--text-muted)">
                <input type="checkbox" data-comp-transparent ${comp.bgColor === 'transparent' ? 'checked' : ''} /> 透明
              </label>
            </div>
          </div>
        </div>
      </div>
    `);

    // Shortcuts Reference Card
    html.push(`
      <div class="sec-card">
        <div class="sec-title"><span>快捷键速览</span></div>
        <div class="sec-body" style="font-size:10.5px;color:var(--text-muted);gap:3px">
          <div><b style="color:var(--text-main)">Space</b> 播放 / 暂停 · <b style="color:var(--text-main)">←/→</b> 逐帧</div>
          <div><b style="color:var(--text-main)">J / K</b> 上下关键帧 · <b style="color:var(--text-main)">F9</b> 缓入缓出</div>
          <div><b style="color:var(--text-main)">V / W / Y</b> 选择 / 旋转 / 锚点移位</div>
          <div><b style="color:var(--text-main)">Ctrl+Shift+C</b> 原位预合成</div>
          <div><b style="color:var(--text-main)">Ctrl+Z / Y</b> 撤销 / 重做 · <b style="color:var(--text-main)">Ctrl+D</b> 复制</div>
        </div>
      </div>
    `);

    this.container.innerHTML = html.join('');
    this._bind(comp, heroText);
  }

  _bind(comp, heroText) {
    this.container.querySelectorAll('[data-comp-id]').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-insert-comp]')) return;
        this.app.setActiveComp(el.dataset.compId);
      });
    });

    this.container.querySelectorAll('[data-insert-comp]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const refId = btn.dataset.insertComp;
        const targetComp = this.app.project.comps.find(c => c.id === refId);
        if (!targetComp) return;
        const pre = createLayer('precomp', comp, {
          name: `${targetComp.name} 引用`,
          compId: refId,
          startTime: this.app.currentTime,
          x: comp.width * 0.5,
          y: comp.height * 0.5,
        });
        pre.transform.anchor.value = [comp.width * 0.5, comp.height * 0.5, 0];
        comp.layers.unshift(pre);
        this.app.selectedLayerIds = new Set([pre.id]);
        this.app.commitMutation('引用预合成');
      });
    });

    const quickInput = this.container.querySelector('#quick-hero-text');
    if (quickInput && heroText) {
      quickInput.addEventListener('change', () => {
        const val = quickInput.value.trim() || '锻';
        heroText.text.content = val;
        heroText.name = `源文字：${val.slice(0, 4)}`;
        const textNode = comp.nodeGraph?.nodes?.find(n => n.type === 'TextSource' && n.params.layerId === heroText.id);
        if (textNode) textNode.title = `源文字：${val.slice(0, 4)}`;
        this.app.commitMutation(`更换主文字为「${val}」`);
      });
    }

    this.container.querySelectorAll('[data-quick-char]').forEach(chip => {
      chip.addEventListener('click', () => {
        if (!heroText) return;
        const ch = chip.dataset.quickChar;
        heroText.text.content = ch;
        heroText.name = `源文字：${ch}`;
        const textNode = comp.nodeGraph?.nodes?.find(n => n.type === 'TextSource' && n.params.layerId === heroText.id);
        if (textNode) textNode.title = `源文字：${ch}`;
        this.app.commitMutation(`切换锻造文字为「${ch}」`);
      });
    });

    this.container.querySelectorAll('[data-comp-field]').forEach(inp => {
      inp.addEventListener('change', () => {
        const f = inp.dataset.compField;
        if (f === 'name' || f === 'bgColor') comp[f] = inp.value;
        else comp[f] = Number(inp.value) || comp[f];
        comp.workStart = Math.max(0, Math.min(comp.workStart, comp.duration));
        comp.workEnd = Math.max(comp.workStart + 0.1, Math.min(comp.workEnd, comp.duration));
        this.app.commitMutation('修改合成设置');
      });
    });

    const trCb = this.container.querySelector('[data-comp-transparent]');
    if (trCb) {
      trCb.addEventListener('change', () => {
        comp.bgColor = trCb.checked ? 'transparent' : '#090b0f';
        this.app.commitMutation('切换透明背景');
      });
    }
  }
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
