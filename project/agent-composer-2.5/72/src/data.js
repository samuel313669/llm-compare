/** @typedef {{ id: string, x: number, z: number, kind: string, label?: string, entryKey?: string, exitKey?: string }} Vertex */
/** @typedef {{ id: string, a: string, b: string, kind?: string, old?: boolean, platform?: boolean }} Edge */

export const TOWER_TYPES = {
  firewall: {
    id: "firewall",
    name: "防火墙",
    icon: "🛡",
    roles: ["block"],
    on: ["link", "node"],
    cost: 40,
    hp: 120,
    blockCap: 3,
    dmg: 8,
    desc: "链路上阻挡并还击；节点上隔离并拦截相邻链路。",
  },
  honeypot: {
    id: "honeypot",
    name: "蜜罐",
    icon: "🍯",
    roles: ["block", "lure"],
    on: ["link"],
    cost: 35,
    hp: 70,
    blockCap: 2,
    desc: "诱敌承受近战，主动技能「诱捕」困住被诱来者。",
  },
  gate: {
    id: "gate",
    name: "网闸",
    icon: "🚧",
    roles: ["isolate"],
    on: ["node"],
    cost: 25,
    hp: 160,
    desc: "低成本隔离节点，控制道路。",
  },
  interceptor: {
    id: "interceptor",
    name: "拦截器",
    icon: "🎯",
    roles: ["ranged"],
    on: ["platform"],
    cost: 50,
    hp: 90,
    range: 3.2,
    dmg: 14,
    desc: "定向远程单体，可升级贯穿或压制减速分支。",
  },
  sandbox: {
    id: "sandbox",
    name: "沙箱",
    icon: "📦",
    roles: ["aoe", "detect"],
    on: ["platform"],
    cost: 55,
    hp: 85,
    range: 2.8,
    dmg: 6,
    desc: "检测伪装并范围攻击汇聚流量。",
  },
  repair: {
    id: "repair",
    name: "修复进程",
    icon: "💚",
    roles: ["heal"],
    on: ["platform"],
    cost: 45,
    hp: 80,
    range: 3,
    heal: 12,
    desc: "治疗友塔；技能「冗余切换」护盾并解除加密。",
  },
};

export const ENEMY_TYPES = {
  worm: { id: "worm", name: "蠕虫", hp: 28, speed: 1.1, melee: 10, flying: false, desc: "被挡时攻塔；首过节点可复制一次。" },
  flood: { id: "flood", name: "洪泛团", hp: 55, speed: 0.85, blockWeight: 2, melee: 18, nodeStrike: true, flying: false },
  trojan: { id: "trojan", name: "木马", hp: 22, speed: 1.2, stealth: true, payload: 25, flying: false },
  ransom: { id: "ransom", name: "勒索者", hp: 38, speed: 0.95, ranged: 12, encrypt: true, flying: false },
  hotspot: { id: "hotspot", name: "伪热点", hp: 30, speed: 1.4, flying: true },
  packer: { id: "packer", name: "加壳器", hp: 45, speed: 0.9, shieldAura: 20, flying: false },
  boss_wankui: { id: "boss_wankui", name: "万傀", hp: 800, speed: 0.55, boss: true, flying: false },
  boss_shenlou: { id: "boss_shenlou", name: "蜃楼", hp: 900, speed: 0.5, boss: true, flying: false },
  boss_zheyin: { id: "boss_zheyin", name: "蛰影", hp: 1000, speed: 0.48, boss: true, stealth: true, flying: false },
};

export const MAPS = {
  segment: {
    id: "segment",
    name: "分段内网",
    waves: 14,
    integrity: 20,
    entries: [
      { key: "A", label: "门户网站", vertex: "ent_a" },
      { key: "B", label: "邮件网关", vertex: "ent_b" },
    ],
    exits: [{ key: "core", label: "核心数据库", vertex: "exit_core" }],
    vertices: [
      { id: "ent_a", x: -6, z: 5, kind: "entry", entryKey: "A", label: "门户网站" },
      { id: "ent_b", x: 2, z: 5, kind: "entry", entryKey: "B", label: "邮件网关" },
      { id: "exit_core", x: 1, z: -5.5, kind: "exit", exitKey: "core", label: "核心数据库" },
      { id: "n_portal", x: -4, z: 3, kind: "node", label: "DMZ 北" },
      { id: "n_mail", x: 0, z: 3, kind: "node", label: "邮件区" },
      { id: "n_west_bound", x: -4, z: 0.5, kind: "node", label: "西边界交换" },
      { id: "n_dmz_hub", x: -1, z: 1, kind: "node", label: "DMZ 互联" },
      { id: "n_office", x: -6, z: -1, kind: "node", label: "办公网段" },
      { id: "n_old", x: -3, z: -2, kind: "node", label: "旧链路" },
      { id: "n_core_pre", x: 0, z: -3, kind: "node", label: "核心前交换" },
      { id: "n_east_ring", x: 4, z: -1, kind: "node", label: "东外环" },
      { id: "n_west_ring", x: -6, z: -3.5, kind: "node", label: "西外环" },
      { id: "plat_a1", x: -5, z: 1.5, kind: "platform" },
      { id: "plat_b1", x: 1, z: 0, kind: "platform" },
      { id: "plat_c1", x: 3, z: -2.5, kind: "platform" },
      { id: "obs1", x: 5, z: 3, kind: "obstacle" },
      { id: "obs2", x: -7, z: 2, kind: "obstacle" },
    ],
    edges: [
      { id: "e_a_p", a: "ent_a", b: "n_portal" },
      { id: "e_b_m", a: "ent_b", b: "n_mail" },
      { id: "e_p_w", a: "n_portal", b: "n_west_bound" },
      { id: "e_p_dmz", a: "n_portal", b: "n_dmz_hub" },
      { id: "e_m_dmz", a: "n_mail", b: "n_dmz_hub" },
      { id: "e_w_hub", a: "n_west_bound", b: "n_dmz_hub" },
      { id: "e_w_core", a: "n_west_bound", b: "n_core_pre" },
      { id: "e_hub_core", a: "n_dmz_hub", b: "n_core_pre" },
      { id: "e_off_old", a: "n_office", b: "n_old", old: true },
      { id: "e_a_off", a: "ent_a", b: "n_office" },
      { id: "e_old_core", a: "n_old", b: "n_core_pre", old: true },
      { id: "e_core_x", a: "n_core_pre", b: "exit_core" },
      { id: "e_core_e", a: "n_core_pre", b: "n_east_ring" },
      { id: "e_ring_x", a: "n_east_ring", b: "exit_core" },
      { id: "e_w_ring", a: "n_west_ring", b: "n_old", old: true },
      { id: "e_off_wr", a: "n_office", b: "n_west_ring" },
    ],
    highlightNodes: ["n_west_bound", "n_core_pre"],
  },
  backbone: {
    id: "backbone",
    name: "骨干流域",
    waves: 15,
    integrity: 22,
    entries: [
      { key: "A", label: "互联网", vertex: "ent_a" },
      { key: "B", label: "云端互联", vertex: "ent_b" },
      { key: "C", label: "分支专线", vertex: "ent_c" },
    ],
    exits: [
      { key: "X", label: "数据中心 X", vertex: "exit_x" },
      { key: "Y", label: "数据中心 Y", vertex: "exit_y" },
    ],
    vertices: [
      { id: "ent_a", x: -7, z: 4, kind: "entry", entryKey: "A" },
      { id: "ent_b", x: 5, z: 5, kind: "entry", entryKey: "B" },
      { id: "ent_c", x: 6, z: -4, kind: "entry", entryKey: "C" },
      { id: "exit_x", x: -2, z: -5, kind: "exit", exitKey: "X" },
      { id: "exit_y", x: 4, z: -5, kind: "exit", exitKey: "Y" },
      { id: "n_pub", x: -4, z: 1, kind: "obstacle", label: "公网流" },
      { id: "n_agg", x: 2, z: 1, kind: "node", label: "汇聚交换" },
      { id: "n_old_tun", x: 3, z: -1, kind: "node", label: "旧专线" },
      { id: "n_a_mid", x: -5, z: 0, kind: "node" },
      { id: "n_b_mid", x: 3, z: 3, kind: "node" },
      { id: "n_c_mid", x: 4, z: -1, kind: "node" },
      { id: "n_x_pre", x: -1, z: -3, kind: "node" },
      { id: "n_y_pre", x: 3, z: -3, kind: "node" },
      { id: "plat1", x: -3, z: -1, kind: "platform" },
      { id: "plat2", x: 1, z: 2, kind: "platform" },
      { id: "plat3", x: 5, z: 0, kind: "platform" },
    ],
    edges: [
      { id: "e_aa", a: "ent_a", b: "n_a_mid" },
      { id: "e_ax", a: "n_a_mid", b: "n_x_pre" },
      { id: "e_xx", a: "n_x_pre", b: "exit_x" },
      { id: "e_bb", a: "ent_b", b: "n_b_mid" },
      { id: "e_ba", a: "n_b_mid", b: "n_agg" },
      { id: "e_cc", a: "ent_c", b: "n_c_mid" },
      { id: "e_ca", a: "n_c_mid", b: "n_agg" },
      { id: "e_agg_old", a: "n_agg", b: "n_old_tun", old: true },
      { id: "e_old_y", a: "n_old_tun", b: "n_y_pre", old: true },
      { id: "e_yy", a: "n_y_pre", b: "exit_y" },
      { id: "e_agg_x", a: "n_agg", b: "n_x_pre" },
      { id: "e_by", a: "n_b_mid", b: "n_y_pre" },
    ],
    highlightNodes: ["n_agg"],
  },
  airgap: {
    id: "airgap",
    name: "气隙深层",
    waves: 16,
    integrity: 24,
    entries: [
      { key: "A", label: "运维跳板机", vertex: "ent_a" },
      { key: "B", label: "办公网下行", vertex: "ent_b" },
      { key: "C", label: "供应商远程维护", vertex: "ent_c" },
    ],
    exits: [
      { key: "X", label: "过程控制核心", vertex: "exit_x" },
      { key: "Y", label: "安全联锁核心", vertex: "exit_y" },
    ],
    vertices: [
      { id: "ent_a", x: -5, z: 4, kind: "entry", entryKey: "A" },
      { id: "ent_b", x: 0, z: 5, kind: "entry", entryKey: "B" },
      { id: "ent_c", x: 5, z: 4, kind: "entry", entryKey: "C" },
      { id: "exit_x", x: -3, z: -5, kind: "exit", exitKey: "X" },
      { id: "exit_y", x: 3, z: -5, kind: "exit", exitKey: "Y" },
      { id: "n_gap", x: 0, z: 0, kind: "obstacle", label: "气隙" },
      { id: "n_ops_n", x: -2, z: 2, kind: "node", label: "运维环北" },
      { id: "n_ops_s", x: -2, z: -2, kind: "node", label: "运维环南" },
      { id: "n_ops_e", x: 2, z: 0, kind: "node", label: "运维环绕" },
      { id: "n_old_bus", x: 4, z: -1, kind: "node", label: "老工控总线", old: true },
      { id: "n_b_mid", x: 0, z: 2.5, kind: "node" },
      { id: "n_c_mid", x: 4, z: 2, kind: "node" },
      { id: "plat1", x: -4, z: 0, kind: "platform" },
      { id: "plat2", x: 2, z: -2, kind: "platform" },
      { id: "plat3", x: 1, z: 3, kind: "platform" },
    ],
    edges: [
      { id: "e_a_n", a: "ent_a", b: "n_ops_n" },
      { id: "e_n_s", a: "n_ops_n", b: "n_ops_s" },
      { id: "e_s_x", a: "n_ops_s", b: "exit_x" },
      { id: "e_n_e", a: "n_ops_n", b: "n_ops_e" },
      { id: "e_e_y", a: "n_ops_e", b: "exit_y" },
      { id: "e_b_m", a: "ent_b", b: "n_b_mid" },
      { id: "e_b_e", a: "n_b_mid", b: "n_ops_e" },
      { id: "e_c_m", a: "ent_c", b: "n_c_mid" },
      { id: "e_c_old", a: "n_c_mid", b: "n_old_bus", old: true },
      { id: "e_old_e", a: "n_old_bus", b: "n_ops_e", old: true },
      { id: "e_c_e", a: "n_c_mid", b: "n_ops_e" },
    ],
    highlightNodes: ["n_ops_n", "n_ops_s", "n_ops_e"],
  },
};

export function buildWaves(mapId) {
  const map = MAPS[mapId];
  const waves = [];
  const pool = ["worm", "trojan", "ransom", "flood", "hotspot", "packer"];
  for (let w = 1; w <= map.waves; w++) {
    const types = [];
    if (w <= 2) types.push("worm");
    else if (w === 3) types.push("trojan", "worm");
    else if (w === 4) types.push("ransom");
    else if (w === 5) types.push("flood", "worm");
    else if (w === 6) types.push("hotspot");
    else if (w === 7) types.push("packer", "worm");
    else types.push(pool[(w + map.waves) % pool.length], pool[w % pool.length]);

    const entries = map.entries.map((e) => e.key);
    const spawns = [];
    const count = 4 + Math.floor(w * 1.2);
    for (let i = 0; i < count; i++) {
      const entry = entries[i % entries.length];
      let type = types[i % types.length];
      if (w === map.waves) {
        if (mapId === "segment") type = "boss_wankui";
        else if (mapId === "backbone") type = "boss_shenlou";
        else type = "boss_zheyin";
      }
      spawns.push({ entry, type, delay: i * 0.55 });
    }
    if ((mapId === "backbone" || mapId === "airgap") && w === Math.floor(map.waves * 0.6)) {
      for (const e of entries) {
        for (let k = 0; k < 3; k++) spawns.push({ entry: e, type: "worm", delay: k * 0.3 });
      }
    }
    waves.push({ index: w, spawns });
  }
  return waves;
}

export const ITEMS = {
  isolator: { id: "isolator", name: "应急隔离器", costIntel: 2, cd: 18, desc: "临时隔离直通节点" },
  degrade: { id: "degrade", name: "协议降级", costIntel: 2, cd: 22, desc: "片区链路暂时旧协议化" },
  restore: { id: "restore", name: "备份还原", costCompute: 35, cd: 14, desc: "恢复塔生命并解除加密" },
};