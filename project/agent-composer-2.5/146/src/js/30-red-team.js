/* Red team commands and AI blue responses */
(function (global) {
  "use strict";

  function terminalLog(line) {
    CRCore.emit("terminal", line);
  }

  function fail(msg) {
    terminalLog("[-] " + msg);
    return { ok: false, msg };
  }

  function ok(msg, meta) {
    terminalLog("[+] " + msg);
    return { ok: true, msg, meta: meta || {} };
  }

  function currentReachable(state) {
    const starts = state.playerAt === "internet" ? ["internet", "waf-01"] : [state.playerAt];
    if (state.compromised.has(state.playerAt)) starts.push(state.playerAt);
    const fromComp = [...state.compromised];
    fromComp.forEach((id) => {
      const n = CRNetwork.reachableFrom(state, [id]);
      n.forEach((x) => starts.push(x));
    });
    return new Set(starts);
  }

  function cmdHelp() {
    terminalLog("可用指令: scan | exploit | dump | pivot <host> | privesc | exfil | help");
    return ok("help");
  }

  function cmdScan(state) {
    markMitreRed("T1046");
    CRCore.addTraffic("internet", "waf-01", "probe");
    const reach = currentReachable(state);
    const found = [];
    state.topo.hosts.forEach((h) => {
      if (reach.has(h.id) || [...state.compromised].some((c) => CRNetwork.canTraverse(state, c, h.id))) {
        found.push(h);
        CRCore.pushPacket("TCP", state.playerAt === "internet" ? "203.0.113.7" : state.playerAt, h.ip, "SYN scan → " + h.ports.map((p) => p.p).join(","));
      }
    });
    CRCore.pushAlert("Medium", "异常端口扫描", "检测到对 DMZ/内网主机的 SYN 扫描特征。", "waf-01", "T1046");
    aiBlueRespond(state, "scan");
    return ok("发现 " + found.length + " 台可达主机", { hosts: found.map((h) => h.id) });
  }

  function markMitreRed(tech) {
    CRCore.markMitre(tech, "red");
  }

  function wafBlocks(action) {
    const state = CRCore.getState();
    const roll = (action.length + state.tick) % 100;
    return roll < state.wafLevel;
  }

  function edrBlocks(action) {
    const state = CRCore.getState();
    const roll = (action.charCodeAt(0) + state.edrLevel) % 100;
    return roll < state.edrLevel * 0.85;
  }

  function cmdExploit(state) {
    markMitreRed("T1190");
    const target = state.playerAt === "internet" ? "web-01" : state.playerAt;
    const host = CRNetwork.hostById(state.topo, target);
    if (!host || target === "internet") {
      return fail("需要先接近 web-01 或已控主机");
    }
    if (wafBlocks("exploit") && target === "web-01") {
      CRCore.addTraffic("waf-01", "web-01", "block");
      CRCore.pushAlert("High", "WAF 阻断利用尝试", "RCE 载荷特征被拦截。", "waf-01", "T1190");
      CRCore.markMitre("T1190", "blue");
      return fail("WAF 拦截了 Web 漏洞利用");
    }
    const vuln = host.vulns.find((v) => v.kind !== "honeypot");
    if (!vuln && !state.compromised.has(host.id)) return fail("未发现可利用弱点");
    if (host.id === "honeypot-01") return tripHoneypot(state);
    state.compromised.add(host.id);
    state.playerAt = host.id;
    CRCore.addTraffic(state.playerAt, host.id, "attack");
    CRCore.pushPacket("HTTP", "203.0.113.7", host.ip, "POST /upload shell.jsp — 漏洞 " + (vuln ? vuln.id : "chain"));
    CRCore.pushAlert("Critical", "Web Shell 落地", host.name + " 出现可疑执行链。", host.id, "T1190");
    CRCore.recomputeSla();
    CRCore.recomputeScores();
    markMitreRed("T1059");
    aiBlueRespond(state, "exploit");
    return ok("已在 " + host.name + " 建立立足点");
  }

  function tripHoneypot(state) {
    state.flags.honeypotTripped = true;
    state.compromised.add("honeypot-01");
    CRCore.addTraffic("dev-01", "honeypot-01", "honeypot");
    CRCore.pushAlert("Critical", "蜜罐触警", "攻击者接入欺骗节点 honeypot-01，源址标记为恶意。", "honeypot-01", "T1190");
    markMitreRed("T1190");
    aiBlueRespond(state, "honeypot");
    CRCore.recomputeSla();
    return fail("触雷！蜜罐曝光，蓝队加速封禁");
  }

  function cmdDump(state) {
    markMitreRed("T1003");
    if (!state.compromised.has(state.playerAt) && state.playerAt !== "internet") return fail("当前主机未控");
    const host = CRNetwork.hostById(state.topo, state.playerAt);
    if (!host) return fail("未知主机");
    if (host.id === "honeypot-01") return tripHoneypot(state);
    if (edrBlocks("dump")) {
      CRCore.pushAlert("High", "EDR 阻断凭据转储", "内存抓取行为被行为规则拦截。", host.id, "T1003");
      CRCore.markMitre("T1003", "blue");
      return fail("EDR 阻止了 dump");
    }
    host.creds.forEach((c) => CRCore.ingestCred(host, c));
    CRCore.pushPacket("TCP", host.ip, host.ip, "LSASS/ssh-agent read — " + host.creds.length + " entries");
    CRCore.pushAlert("High", "凭据转储", host.name + " 本地凭据泄露。", host.id, "T1003");
    aiBlueRespond(state, "dump");
    return ok("转储 " + host.creds.length + " 条凭据至钥匙串");
  }

  function cmdPivot(state, targetId) {
    markMitreRed("T1021");
    if (!targetId) return fail("用法: pivot <hostId>，如 pivot bastion-01");
    const from = state.playerAt;
    if (!state.compromised.has(from)) return fail("需要先控制当前节点");
    if (!CRNetwork.canTraverse(state, from, targetId)) return fail("ACL/隔离阻止横向至 " + targetId);
    const target = CRNetwork.hostById(state.topo, targetId);
    if (!target) return fail("未知主机 " + targetId);
    if (targetId === "honeypot-01" && !state.flags.honeypotTripped) {
      CRCore.addTraffic(from, targetId, "honeypot");
    } else CRCore.addTraffic(from, targetId, "attack");
    if (targetId === "honeypot-01") return tripHoneypot(state);
    state.compromised.add(targetId);
    state.playerAt = targetId;
    CRCore.pushPacket("SSH", from, target.ip, "凭据复用登录");
    CRCore.pushAlert("Critical", "横向移动", "自 " + from + " 登录 " + target.name, targetId, "T1021");
    aiBlueRespond(state, "pivot");
    CRCore.recomputeSla();
    CRCore.recomputeScores();
    return ok("横向进入 " + target.name);
  }

  function cmdPrivesc(state) {
    markMitreRed("T1068");
    const host = CRNetwork.hostById(state.topo, state.playerAt);
    if (!host || !state.compromised.has(host.id)) return fail("需要在已控主机上提权");
    if (host.id === "dc-01" || host.priv === "system" || host.priv === "domain-admin") {
      state.flags.domainAdmin = true;
      host.priv = "domain-admin";
      CRCore.pushAlert("Critical", "域管权限获取", "CORP 域管理员权限疑似失陷。", "dc-01", "T1068");
    } else if (host.vulns.length && !host.patched) {
      host.priv = "admin";
    } else {
      host.priv = "admin";
    }
    if (state.playerAt === "dc-01" || state.flags.domainAdmin) state.flags.domainAdmin = true;
    CRCore.recomputeScores();
    aiBlueRespond(state, "privesc");
    return ok("提权完成，当前权限：" + host.priv);
  }

  function cmdExfil(state) {
    markMitreRed("T1041");
    markMitreRed("T1005");
    if (!state.compromised.has("db-core")) return fail("需要先控制 db-core");
    if (!state.flags.domainAdmin) return fail("外传核心库通常需要域管或 DB 特权");
    const db = CRNetwork.hostById(state.topo, "db-core");
    if (edrBlocks("exfil") && wafBlocks("exfil")) {
      CRCore.pushAlert("High", "出口 DLP 阻断", "分片外传被出口策略拦截。", "db-core", "T1041");
      CRCore.markMitre("T1041", "blue");
      CRCore.mttrMs = state.simTimeMs;
      return fail("蓝队出口监控阻断外传");
    }
    state.flags.exfilDone = true;
    state.gameOver = { winner: "red", reason: "核心库数据已完成分片外传" };
    CRCore.addTraffic("db-core", "internet", "attack");
    CRCore.pushAlert("Critical", "数据外传", "核心数据库大体积出站流量。", "db-core", "T1041");
    CRCore.recomputeScores();
    CRCore.emit("gameover", state.gameOver);
    return ok("核心库 2.4GB 分片外传完成 — 红队胜利");
  }

  function aiBlueRespond(state, trigger) {
    state.ai.blueCooldown -= 1;
    if (state.ai.blueCooldown > 0) return;
    state.ai.blueCooldown = trigger === "honeypot" ? 1 : 3;
    if (trigger === "honeypot") {
      state.isolated.add(state.playerAt);
      CRCore.pushAlert("Critical", "自动隔离", "蜜罐策略已将攻击源主机隔离。", state.playerAt, null);
      CRCore.markMitre("T1021", "blue");
      checkBlueWin(state);
    } else if (trigger === "exploit" && state.wafLevel > 55) {
      CRCore.pushAlert("Info", "阻断规则生效", "AI 蓝队提升 WAF 灵敏度。", "waf-01", null);
      state.wafLevel = Math.min(95, state.wafLevel + 8);
    } else if (trigger === "pivot" && state.edrLevel > 50) {
      const ids = [...state.compromised];
      const pick = ids[ids.length - 1];
      if (pick && pick !== "honeypot-01" && Math.random() > 0.4) {
        state.isolated.add(pick);
        CRCore.pushAlert("High", "EDR 网络隔离", "AI 蓝队隔离失陷主机 " + pick, pick, "T1021");
        CRCore.markMitre("T1021", "blue");
        checkBlueWin(state);
      }
    }
    CRCore.recomputeSla();
    CRCore.recomputeScores();
  }

  function checkBlueWin(state) {
    if (state.compromised.size === 0 && state.flags.honeypotTripped) {
      state.flags.blueWin = true;
      state.gameOver = { winner: "blue", reason: "威胁已隔离，蜜罐诱捕成功" };
      CRCore.emit("gameover", state.gameOver);
    }
  }

  function runCommand(line) {
    const state = CRCore.getState();
    if (state.gameOver) return fail("演练已结束，请重开");
    const parts = (line || "").trim().split(/\s+/);
    const cmd = (parts[0] || "").toLowerCase();
    state.tick += 1;
    CRCore.addTimeline("cmd", line, { side: "red" });
    switch (cmd) {
      case "help":
        return cmdHelp();
      case "scan":
        return cmdScan(state);
      case "exploit":
        return cmdExploit(state);
      case "dump":
        return cmdDump(state);
      case "pivot":
        return cmdPivot(state, parts[1]);
      case "privesc":
        return cmdPrivesc(state);
      case "exfil":
        return cmdExfil(state);
      default:
        return fail("未知指令，输入 help");
    }
  }

  global.CRRed = { runCommand };
})(typeof window !== "undefined" ? window : globalThis);