/* Blue team controls and AI red opponent */
(function (global) {
  "use strict";

  function setWafLevel(n) {
    const state = CRCore.getState();
    state.wafLevel = Math.max(0, Math.min(100, Math.round(n)));
    CRCore.pushAlert("Info", "WAF 调参", "拦截强度设为 " + state.wafLevel + "%（误报↑ / 性能↓）", "waf-01", null);
    CRCore.emit("blue-ctrl", { waf: state.wafLevel });
    return state.wafLevel;
  }

  function setEdrLevel(n) {
    const state = CRCore.getState();
    state.edrLevel = Math.max(0, Math.min(100, Math.round(n)));
    CRCore.pushAlert("Info", "EDR 调参", "行为检测灵敏度 " + state.edrLevel + "%", "bastion-01", null);
    CRCore.emit("blue-ctrl", { edr: state.edrLevel });
    return state.edrLevel;
  }

  function isolateHost(hostId) {
    const state = CRCore.getState();
    const h = CRNetwork.hostById(state.topo, hostId);
    if (!h) return false;
    state.isolated.add(hostId);
    CRCore.addTraffic(hostId, "waf-01", "block");
    CRCore.pushAlert("High", "一键网络隔离", h.name + " 已从交换矩阵隔离。", hostId, "T1021");
    CRCore.markMitre("T1021", "blue");
    CRCore.recomputeSla();
    CRCore.recomputeScores();
    if (hostId === "web-01") {
      CRCore.pushAlert("Medium", "SLA 告警", "对外 Web 可用性下降。", "web-01", null);
    }
    CRCore.emit("blue-ctrl", { isolate: hostId });
    maybeBlueVictory(state);
    return true;
  }

  function rotateCredentials() {
    const state = CRCore.getState();
    state.credRotatedGen += 1;
    if (state.stolenCredGen < state.credRotatedGen) {
      CRCore.pushAlert("High", "凭据轮换", "全域服务账户与 SSH 密钥已强制轮换。", "dc-01", "T1003");
    } else {
      CRCore.pushAlert("Info", "凭据轮换", "预防性轮换完成。", "dc-01", null);
    }
    CRCore.markMitre("T1003", "blue");
    CRCore.emit("blue-ctrl", { rotate: true });
    return state.credRotatedGen;
  }

  function setHoneypotDisguise(kind) {
    const state = CRCore.getState();
    const hp = CRNetwork.hostById(state.topo, "honeypot-01");
    if (!hp) return null;
    const map = { "backup-db": "MySQL 备份库", "legacy-admin": "旧管理后台", "dev-share": "开发文件共享" };
    hp.disguise = kind in map ? kind : "backup-db";
    state.honeypotDisguise = hp.disguise;
    hp.ports[0].svc = kind === "legacy-admin" ? "http-admin" : "mysql-fake";
    CRCore.pushAlert("Info", "蜜罐伪装", "蜜罐服务画像切换为：" + (map[hp.disguise] || hp.disguise), "honeypot-01", null);
    CRCore.emit("blue-ctrl", { honeypot: hp.disguise });
    return hp.disguise;
  }

  function banPacket(packetId) {
    const state = CRCore.getState();
    const pkt = state.packets.find((p) => p.id === packetId);
    if (!pkt) return false;
    CRCore.pushAlert("Info", "阻断封禁", "已将 " + pkt.src + " 加入临时封禁表。", null, null);
    CRCore.addTraffic(pkt.src, pkt.dst, "block");
    if (state.compromised.size > 0) {
      const last = [...state.compromised].pop();
      if (last) state.compromised.delete(last);
    }
    CRCore.recomputeScores();
    CRCore.emit("blue-ctrl", { ban: packetId });
    maybeBlueVictory(state);
    return true;
  }

  function maybeBlueVictory(state) {
    if (state.compromised.size === 0 && state.flags.honeypotTripped) {
      state.flags.blueWin = true;
      state.gameOver = { winner: "blue", reason: "威胁清除，欺骗防御奏效" };
      CRCore.emit("gameover", state.gameOver);
    }
    if (state.isolated.size >= 3 && state.compromised.size === 0 && state.simTimeMs > 60000) {
      state.flags.blueWin = true;
      state.gameOver = { winner: "blue", reason: "攻击链被彻底阻断" };
      CRCore.emit("gameover", state.gameOver);
    }
  }

  const AI_STAGES = [
    () => aiScan(),
    () => aiExploitWeb(),
    () => aiDump(),
    () => aiPivotBastion(),
    () => aiPrivesc(),
    () => aiExfilAttempt(),
  ];

  function aiScan() {
    CRCore.addTraffic("internet", "waf-01", "probe");
    CRCore.pushAlert("Medium", "AI 红队侦察", "外网对 WAF 端口探测。", "waf-01", "T1046");
    CRCore.markMitre("T1046", "red");
  }

  function aiExploitWeb() {
    const state = CRCore.getState();
    if (state.wafLevel > 70) {
      CRCore.pushAlert("Info", "WAF 阻断 AI 红队", "初始访问尝试被拦截。", "waf-01", "T1190");
      CRCore.markMitre("T1190", "blue");
      return;
    }
    state.compromised.add("web-01");
    CRCore.addTraffic("internet", "web-01", "attack");
    CRCore.pushAlert("Critical", "AI 红队突破 Web", "web-01 出现可疑 Webshell。", "web-01", "T1190");
    CRCore.markMitre("T1190", "red");
    CRCore.recomputeSla();
  }

  function aiDump() {
    const state = CRCore.getState();
    if (!state.compromised.has("web-01")) return;
    if (state.edrLevel > 65) {
      CRCore.pushAlert("High", "EDR 阻断 AI 红队", "凭据抓取被拦截。", "web-01", "T1003");
      CRCore.markMitre("T1003", "blue");
      return;
    }
    const host = CRNetwork.hostById(state.topo, "web-01");
    if (host) host.creds.forEach((c) => CRCore.ingestCred(host, c));
    CRCore.pushAlert("High", "AI 红队凭据访问", "web 部署凭据泄露。", "web-01", "T1003");
    CRCore.markMitre("T1003", "red");
  }

  function aiPivotBastion() {
    const state = CRCore.getState();
    if (!state.compromised.has("web-01")) return;
    if (state.isolated.has("bastion-01")) return;
    state.compromised.add("bastion-01");
    CRCore.addTraffic("web-01", "bastion-01", "attack");
    CRCore.pushAlert("Critical", "AI 红队横向", "bastion 凭据复用登录。", "bastion-01", "T1021");
    CRCore.markMitre("T1021", "red");
    CRCore.recomputeSla();
  }

  function aiPrivesc() {
    const state = CRCore.getState();
    if (!state.compromised.has("bastion-01")) return;
    state.compromised.add("dc-01");
    state.flags.domainAdmin = true;
    CRCore.pushAlert("Critical", "AI 红队提权", "域控 ADMIN 组疑似新增成员。", "dc-01", "T1068");
    CRCore.markMitre("T1068", "red");
  }

  function aiExfilAttempt() {
    const state = CRCore.getState();
    if (!state.flags.domainAdmin) return;
    state.compromised.add("db-core");
    if (state.edrLevel > 55 || state.wafLevel > 60) {
      CRCore.pushAlert("High", "蓝队阻断外传", "AI 红队外传企图被切断。", "db-core", "T1041");
      CRCore.markMitre("T1041", "blue");
      state.flags.blueWin = true;
      state.gameOver = { winner: "blue", reason: "成功阻断 AI 红队数据外传" };
      CRCore.emit("gameover", state.gameOver);
      return;
    }
    state.flags.exfilDone = true;
    state.gameOver = { winner: "red", reason: "AI 红队完成核心数据外传" };
    CRCore.pushAlert("Critical", "AI 红队数据外传", "核心库数据流出。", "db-core", "T1041");
    CRCore.markMitre("T1041", "red");
    CRCore.emit("gameover", state.gameOver);
  }

  function tickAiRed() {
    const state = CRCore.getState();
    if (state.side !== "blue" || state.paused || state.gameOver) return;
    state.ai.redCooldown -= 1 * state.speed;
    if (state.ai.redCooldown > 0) return;
    state.ai.redCooldown = 6 / state.speed;
    const stage = AI_STAGES[state.ai.redStage];
    if (stage) stage();
    state.ai.redStage = Math.min(AI_STAGES.length - 1, state.ai.redStage + 1);
    CRCore.recomputeScores();
    CRCore.recomputeSla();
  }

  function startAiRedLoop() {
    CRCore.regInterval(setInterval(tickAiRed, 1200));
  }

  global.CRBlue = {
    setWafLevel,
    setEdrLevel,
    isolateHost,
    rotateCredentials,
    setHoneypotDisguise,
    banPacket,
    startAiRedLoop,
    tickAiRed,
  };
})(typeof window !== "undefined" ? window : globalThis);