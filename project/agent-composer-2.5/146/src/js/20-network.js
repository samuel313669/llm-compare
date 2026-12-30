/* Network model: hosts, edges, ACL, scenarios */
(function (global) {
  "use strict";

  function baseTopology() {
    return {
      zones: [
        { id: "dmz", label: "边界 DMZ", color: "#1e3a5f" },
        { id: "corp", label: "办公运维", color: "#1a3348" },
        { id: "core", label: "核心内网", color: "#152238" },
        { id: "deception", label: "欺骗防御", color: "#2a2840" },
      ],
      hosts: [
        {
          id: "waf-01",
          name: "WAF 网关",
          ip: "10.10.1.1",
          zone: "dmz",
          x: 120,
          y: 180,
          slaWeight: 0.35,
          ports: [{ p: 443, svc: "nginx-waf", ver: "1.24" }],
          vulns: [],
          patched: true,
          priv: "system",
          creds: [],
          dataValue: 0,
          health: 100,
        },
        {
          id: "web-01",
          name: "Web 业务",
          ip: "10.10.1.10",
          zone: "dmz",
          x: 280,
          y: 120,
          slaWeight: 0.45,
          ports: [
            { p: 80, svc: "apache", ver: "2.4.52" },
            { p: 443, svc: "tomcat", ver: "9.0.65" },
          ],
          vulns: [{ id: "CVE-2024-WEB", kind: "rce", vector: "http", severity: "critical" }],
          patched: false,
          priv: "www-data",
          creds: [{ user: "deploy", secret: "Deploy!2024", type: "ssh" }],
          dataValue: 2,
          health: 100,
        },
        {
          id: "dev-01",
          name: "开发终端",
          ip: "10.10.2.35",
          zone: "corp",
          x: 420,
          y: 280,
          slaWeight: 0.15,
          ports: [{ p: 3389, svc: "rdp", ver: "10.0" }],
          vulns: [{ id: "weak-rdp", kind: "brute", vector: "rdp", severity: "high" }],
          patched: false,
          priv: "user",
          creds: [
            { user: "dev.jin", secret: "Winter#Desk", type: "password" },
            { user: "ssh-dev", secret: "RSA-KEY-DEV-01", type: "ssh-key" },
          ],
          dataValue: 3,
          health: 100,
        },
        {
          id: "bastion-01",
          name: "运维堡垒机",
          ip: "10.10.2.20",
          zone: "corp",
          x: 560,
          y: 200,
          slaWeight: 0.2,
          ports: [
            { p: 22, svc: "openssh", ver: "8.9" },
            { p: 443, svc: "jump", ver: "3.1" },
          ],
          vulns: [],
          patched: true,
          priv: "operator",
          creds: [{ user: "ops", secret: "Bastion#Vault", type: "password" }],
          dataValue: 4,
          health: 100,
        },
        {
          id: "honeypot-01",
          name: "蜜罐诱饵",
          ip: "10.10.2.99",
          zone: "deception",
          x: 420,
          y: 400,
          slaWeight: 0,
          disguise: "backup-db",
          ports: [{ p: 3306, svc: "mysql-fake", ver: "5.7" }],
          vulns: [{ id: "trap", kind: "honeypot", vector: "any", severity: "trap" }],
          patched: false,
          priv: "honeypot",
          creds: [{ user: "backup_svc", secret: "HONEY-TRAP", type: "decoy" }],
          dataValue: 0,
          health: 100,
        },
        {
          id: "dc-01",
          name: "AD 域控",
          ip: "10.10.10.5",
          zone: "core",
          x: 720,
          y: 160,
          slaWeight: 0.5,
          ports: [
            { p: 88, svc: "kerberos", ver: "Win2022" },
            { p: 389, svc: "ldap", ver: "AD" },
          ],
          vulns: [{ id: "kerberoast", kind: "ad", vector: "ldap", severity: "medium" }],
          patched: true,
          priv: "system",
          creds: [{ user: "CORP\\Administrator", secret: "NTLM-DC-HASH", type: "hash" }],
          dataValue: 9,
          health: 100,
        },
        {
          id: "db-core",
          name: "核心数据库",
          ip: "10.10.10.88",
          zone: "core",
          x: 880,
          y: 280,
          slaWeight: 0.55,
          ports: [{ p: 5432, svc: "postgresql", ver: "15.2" }],
          vulns: [],
          patched: true,
          priv: "dbadmin",
          creds: [{ user: "db_core", secret: "Pg#CoreVault", type: "password" }],
          dataValue: 10,
          health: 100,
        },
      ],
      edges: [
        { id: "e-internet-waf", from: "internet", to: "waf-01", acl: "dmz-in" },
        { id: "e-waf-web", from: "waf-01", to: "web-01", acl: "dmz-web" },
        { id: "e-web-bastion", from: "web-01", to: "bastion-01", acl: "web-ops" },
        { id: "e-web-dev", from: "web-01", to: "dev-01", acl: "web-dev" },
        { id: "e-dev-honey", from: "dev-01", to: "honeypot-01", acl: "corp-all" },
        { id: "e-bastion-dc", from: "bastion-01", to: "dc-01", acl: "ops-core" },
        { id: "e-dc-db", from: "dc-01", to: "db-core", acl: "core-db" },
        { id: "e-bastion-db", from: "bastion-01", to: "db-core", acl: "ops-db" },
      ],
      acl: {
        "dmz-in": { zones: ["internet", "dmz"], redCanTraverse: true },
        "dmz-web": { zones: ["dmz", "dmz"], redCanTraverse: true },
        "web-ops": { zones: ["dmz", "corp"], redCanTraverse: true, needsFoothold: "web-01" },
        "web-dev": { zones: ["dmz", "corp"], redCanTraverse: true, needsFoothold: "web-01" },
        "corp-all": { zones: ["corp", "deception"], redCanTraverse: true },
        "ops-core": { zones: ["corp", "core"], redCanTraverse: true, needsFoothold: "bastion-01" },
        "core-db": { zones: ["core", "core"], redCanTraverse: true, needsPriv: "domain-admin" },
        "ops-db": { zones: ["corp", "core"], redCanTraverse: true, needsFoothold: "bastion-01" },
      },
    };
  }

  const SCENARIOS = {
    web: {
      id: "web",
      title: "Web 边界突防",
      brief:
        "外网攻击面从 DMZ Web 服务器 `web-01` 发起；WAF 规则偏宽松，优先锁定 RCE 与 Webshell 特征。红队目标：横向至 `db-core` 并完成分片外传。",
      redStart: "internet",
      devCompromised: false,
      honeypotBoost: false,
    },
    credential: {
      id: "credential",
      title: "内部凭证泄露",
      brief:
        "开发终端 `dev-01` 已被钓鱼植入轻量后门，内网横向起点在内网区。蓝队需快速轮换终端凭据并收紧 EDR。",
      redStart: "dev-01",
      devCompromised: true,
      honeypotBoost: false,
    },
    honeypot: {
      id: "honeypot",
      title: "蜜罐诱捕反制",
      brief:
        "欺骗防御区蜜罐强化伪装为旧管理后台；蓝队可主动诱捕，红队触蜜将触发 Critical 告警与快速封禁。",
      redStart: "internet",
      devCompromised: false,
      honeypotBoost: true,
    },
  };

  const MITRE_TECHNIQUES = [
    { id: "TA0043", tactic: "侦察", tech: "T1046", name: "网络服务探测", desc: "对可达主机执行端口与服务枚举，识别攻击面。" },
    { id: "TA0001", tactic: "初始访问", tech: "T1190", name: "面向公众应用漏洞利用", desc: "利用 Web 应用漏洞获取初始立足点。" },
    { id: "TA0002", tactic: "执行", tech: "T1059", name: "命令与脚本解释器", desc: "在失陷主机上执行命令载荷。" },
    { id: "TA0004", tactic: "权限提升", tech: "T1068", name: "利用本地漏洞提权", desc: "由低权限提升至管理员或 SYSTEM。" },
    { id: "TA0006", tactic: "凭据访问", tech: "T1003", name: "操作系统凭据转储", desc: "转储内存或磁盘中的凭据与密钥。" },
    { id: "TA0008", tactic: "横向移动", tech: "T1021", name: "远程服务", desc: "利用远程桌面、SSH 等在域内横向。" },
    { id: "TA0009", tactic: "收集", tech: "T1005", name: "本地系统数据", desc: "收集核心业务与配置数据。" },
    { id: "TA0010", tactic: "数据外传", tech: "T1041", name: "C2 信道外传", desc: "通过管控出口将数据分片传出。" },
    { id: "TA0040", tactic: "影响", tech: "T1486", name: "数据加密影响", desc: "模拟勒索/破坏影响（演练扣分项）。" },
  ];

  function cloneTopology() {
    return JSON.parse(JSON.stringify(baseTopology()));
  }

  function hostById(topo, id) {
    return topo.hosts.find((h) => h.id === id);
  }

  function neighbors(topo, hostId) {
    const out = [];
    topo.edges.forEach((e) => {
      if (e.from === hostId) out.push(e.to);
      if (e.to === hostId) out.push(e.from);
    });
    return out.filter((n) => n !== "internet");
  }

  function canTraverse(state, fromId, toId) {
    const edge = state.topo.edges.find(
      (e) => (e.from === fromId && e.to === toId) || (e.from === toId && e.to === fromId)
    );
    if (!edge) return false;
    if (state.isolated.has(fromId) || state.isolated.has(toId)) return false;
    const rule = state.topo.acl[edge.acl];
    if (!rule || !rule.redCanTraverse) return false;
    if (rule.needsFoothold && !state.compromised.has(rule.needsFoothold)) return false;
    if (rule.needsPriv === "domain-admin" && !state.flags.domainAdmin) return false;
    return true;
  }

  function reachableFrom(state, startIds) {
    const seen = new Set();
    const q = [...startIds];
    while (q.length) {
      const cur = q.shift();
      if (seen.has(cur)) continue;
      seen.add(cur);
      neighbors(state.topo, cur).forEach((n) => {
        if (canTraverse(state, cur, n)) q.push(n);
      });
    }
    return seen;
  }

  global.CRNetwork = {
    SCENARIOS,
    MITRE_TECHNIQUES,
    cloneTopology,
    hostById,
    neighbors,
    canTraverse,
    reachableFrom,
  };
})(typeof window !== "undefined" ? window : globalThis);