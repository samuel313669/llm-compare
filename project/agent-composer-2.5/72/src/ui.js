import { MAPS, TOWER_TYPES, ENEMY_TYPES, ITEMS } from "./data.js";

export class UI {
  constructor(root) {
    this.root = root;
    this.screens = {};
    this.dragType = null;
    this.onAction = null;
  }

  action(fn) {
    this.onAction = fn;
  }

  showMenu() {
    this.clear();
    const el = document.createElement("div");
    el.className = "screen interactive";
    el.innerHTML = `
      <h1>网络安全攻防战</h1>
      <p class="subtitle-line">汐域守护进程 · 动态路由塔防</p>
      <div class="map-grid"></div>
      <div class="menu-actions">
        <button type="button" id="btn-codex">设备手册 / 威胁档案</button>
        <button type="button" id="btn-settings">音量</button>
      </div>
      <motion class="demo-row menu-actions">
        <span style="color:var(--muted);font-size:0.85rem">实战演示：</span>
        <button type="button" data-demo="demo-1">分段取舍</button>
        <button type="button" data-demo="demo-2">旁路直通</button>
        <button type="button" data-demo="demo-3">蛰影现身</button>
      </motion>
    `;
    const grid = el.querySelector(".map-grid");
    for (const m of Object.values(MAPS)) {
      const card = document.createElement("div");
      card.className = "map-card glass interactive";
      card.innerHTML = `<h2>${m.name}</h2><p>${m.entries.map((e) => e.label).join("、")} → ${m.exits.map((e) => e.label).join(" / ")}<br/>共 ${m.waves} 波</p>`;
      card.addEventListener("click", () => this.onAction?.({ type: "startMap", mapId: m.id }));
      grid.appendChild(card);
    }
    el.querySelector("#btn-codex").onclick = () => this.showCodex();
    el.querySelector("#btn-settings").onclick = () => this.onAction?.({ type: "toggleMute" });
    el.querySelectorAll("[data-demo]").forEach((b) =>
      b.addEventListener("click", () => this.onAction?.({ type: "playDemo", demo: b.dataset.demo }))
    );
    this.root.appendChild(el);
    this.screens.menu = el;
  }

  showCodex() {
    this.clear();
    const el = document.createElement("div");
    el.className = "screen interactive";
    el.innerHTML = `<h1>图鉴</h1><motion class="codex-layout glass">
      <motion class="codex-nav interactive" id="nav"></motion>
      <motion class="codex-body interactive" id="body"></motion>
    </motion>
    <button type="button" style="margin-top:1rem">返回</button>`;
    const nav = el.querySelector("#nav");
    const body = el.querySelector("#body");
    const tabs = [
      { id: "towers", label: "设备手册", data: TOWER_TYPES },
      { id: "enemies", label: "威胁档案", data: ENEMY_TYPES },
      { id: "items", label: "道具", data: ITEMS },
    ];
    let active = tabs[0];
    const render = () => {
      body.innerHTML = Object.values(active.data)
        .map(
          (d) => `<div class="item-row"><strong>${d.name || d.id}</strong><p>${d.desc || ""}</p></div>`
        )
        .join("");
    };
    tabs.forEach((t) => {
      const b = document.createElement("button");
      b.textContent = t.label;
      b.onclick = () => {
        active = t;
        render();
      };
      nav.appendChild(b);
    });
    render();
    el.querySelector("button").onclick = () => this.showMenu();
    this.root.appendChild(el);
  }

  showBattle(game) {
    this.clear();
    const hud = document.createElement("div");
    hud.className = "hud-top";
    hud.innerHTML = `
      <div class="stat-bar glass interactive" id="stats"></div>
      <div class="hud-controls glass interactive">
        <button type="button" data-spd="0">⏸</button>
        <button type="button" data-spd="1">1×</button>
        <button type="button" data-spd="2">2×</button>
        <button type="button" id="cam-reset">视角</button>
        <button type="button" id="menu-back">菜单</button>
      </div>`;
    hud.querySelectorAll("[data-spd]").forEach((b) =>
      b.addEventListener("click", () => this.onAction?.({ type: "speed", value: Number(b.dataset.spd) }))
    );
    hud.querySelector("#cam-reset").onclick = () => this.onAction?.({ type: "resetCam" });
    hud.querySelector("#menu-back").onclick = () => this.onAction?.({ type: "toMenu" });

    const deploy = document.createElement("div");
    deploy.className = "deploy-bar glass interactive";
    deploy.id = "deploy";
    for (const t of Object.values(TOWER_TYPES)) {
      const card = document.createElement("div");
      card.className = "tower-card glass";
      card.draggable = true;
      card.dataset.type = t.id;
      card.innerHTML = `<div class="icon">${t.icon}</div><div class="name">${t.name}</div><div class="cost">${t.cost} 算力</div>`;
      card.addEventListener("dragstart", (e) => {
        this.dragType = t.id;
        card.classList.add("dragging");
        e.dataTransfer.setData("text/plain", t.id);
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
        this.dragType = null;
      });
      deploy.appendChild(card);
    }

    const panel = document.createElement("div");
    panel.className = "side-panel glass interactive hidden";
    panel.id = "side";

    this.root.appendChild(hud);
    this.root.appendChild(deploy);
    this.root.appendChild(panel);
    this.screens.battle = { hud, deploy, panel };
    this.updateHud(game);
  }

  updateHud(game) {
    const bar = this.root.querySelector("#stats");
    if (!bar) return;
    const wave = Math.min(game.waveIndex + 1, game.waves.length);
    bar.innerHTML = `
      <span class="stat"><span class="label">算力</span><span class="value">${Math.floor(game.compute)}</span></span>
      <span class="stat"><span class="label">情报</span><span class="value">${Math.floor(game.intel)}</span></span>
      <span class="stat"><span class="label">中枢</span><span class="value">${game.integrity}</span></span>
      <span class="stat"><span class="label">波次</span><span class="value">${wave}/${game.waves.length}</span></span>
      <span class="stat"><span class="label">速度</span><span class="value">${game.paused ? "暂停" : game.speed + "×"}</span></span>`;
  }

  showInspect(obj, game) {
    const panel = this.root.querySelector("#side");
    if (!panel) return;
    panel.classList.remove("hidden");
    if (obj?.tower) {
      const t = obj.tower;
      const def = TOWER_TYPES[t.typeId];
      panel.innerHTML = `<h3>${def.name} Lv.${t.level}</h3>
        <p>生命 ${Math.ceil(t.hp)} / ${t.maxHp}</p>
        <p>${def.desc}</p>
        <motion class="actions">
          <button type="button" id="up">升级</button>
          <button type="button" id="sk">技能</button>
          <button type="button" id="rm">撤下</button>
          <button type="button" id="bak">备份还原</button>
        </motion>`;
      panel.querySelector("#up").onclick = () => this.onAction?.({ type: "upgrade", tower: t });
      panel.querySelector("#sk").onclick = () => this.onAction?.({ type: "skill", tower: t });
      panel.querySelector("#rm").onclick = () => this.onAction?.({ type: "remove", tower: t });
      panel.querySelector("#bak").onclick = () => this.onAction?.({ type: "item", item: "restore", tower: t });
    } else if (obj?.vertex) {
      const v = obj.vertex;
      panel.innerHTML = `<h3>${v.label || v.kind}</h3>
        <p>${game.blockedNodes.has(v.id) ? "已隔离" : "直通"}</p>
        <motion class="actions">
          <button type="button" id="iso">应急隔离</button>
        </motion>`;
      panel.querySelector("#iso").onclick = () => this.onAction?.({ type: "item", item: "isolator", nodeId: v.id });
    } else if (obj?.enemy) {
      const e = obj.enemy;
      const def = ENEMY_TYPES[e.typeId];
      panel.innerHTML = `<h3>${def?.name || e.typeId}</h3><p>HP ${Math.ceil(e.hp)}</p><p>${def?.desc || ""}</p>`;
    } else {
      panel.classList.add("hidden");
    }
  }

  showEnd(won, stats) {
    const el = document.createElement("div");
    el.className = "screen interactive";
    el.innerHTML = `
      <h1>${won ? "事件报告 · 守备成功" : "事件报告 · 中枢失守"}</h1>
      <div class="report-stats glass" style="padding:1rem;margin-top:1rem">
        <span>击破 ${stats.kills}</span><span>泄漏 ${stats.leaks}</span>
        <span>部署 ${stats.built}</span><span>剩余完整度 ${stats.integrity}</span>
      </div>
      <div class="menu-actions">
        <button class="primary" type="button" id="retry">重开本图</button>
        <button type="button" id="back">关卡选择</button>
      </div>`;
    el.querySelector("#retry").onclick = () => this.onAction?.({ type: "retry" });
    el.querySelector("#back").onclick = () => this.onAction?.({ type: "toMenu" });
    this.root.appendChild(el);
  }

  clear() {
    this.root.innerHTML = "";
    this.screens = {};
  }

  toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2800);
  }

  setSubtitle(text, visible) {
    const s = document.getElementById("subtitle");
    if (!s) return;
    if (visible) {
      s.textContent = text;
      s.classList.remove("hidden");
    } else s.classList.add("hidden");
  }
}