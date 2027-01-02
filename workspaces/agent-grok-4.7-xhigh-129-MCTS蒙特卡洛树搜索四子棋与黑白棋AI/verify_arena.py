# -*- coding: utf-8 -*-
"""Headless verification for MCTS Arena. Not part of the deliverable UI."""
import json
import sys
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8129/index.html"
OUT = r"D:\source\test-md\workspaces\agent-grok-4.7-xhigh-129-MCTS蒙特卡洛树搜索四子棋与黑白棋AI"


def main():
    results = {"ok": True, "checks": []}

    def check(name, cond, detail=None):
        results["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
        if not cond:
            results["ok"] = False

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 980})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "favicon" not in m.text else None)
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_timeout(900)

        boot = page.evaluate(
            """() => {
              const A = window.__MCTS_ARENA__;
              const ui = A.ui;
              return {
                title: document.title,
                mode: ui.mode,
                game: ui.game,
                thinking: ui.thinking,
                rootN: ui.root ? ui.root.N : 0,
                heat: document.querySelectorAll('.heat').length,
                tree: document.getElementById('treeSvg').textContent,
                phase: document.getElementById('pillPhase').textContent
              };
            }"""
        )
        check("page loads MCTS Arena", "MCTS Arena" in boot["title"], boot)
        check("defaults to AI vs AI", boot["mode"] == "aivai" and "AI 互搏" in boot["phase"], boot)
        check("search starts automatically", boot["thinking"] or boot["rootN"] > 0, boot)
        check("heatmap visible on load", boot["heat"] >= 1, boot)
        check("decision tree growing", "根" in boot["tree"], boot)

        rules = page.evaluate(
            """() => {
              const { ConnectFour, Othello } = window.__MCTS_ARENA__;
              const out = {};
              const g = new ConnectFour();
              [0,1,0,1,0,1,0].forEach(c => g.apply(c));
              out.c4VerticalWin = g.winner === 1 && g.isTerminal();
              const h = new ConnectFour();
              [0,0,1,1,2,2,3].forEach(c => h.apply(c));
              out.c4HorizontalWin = h.winner === 1;
              const d = new ConnectFour();
              // diagonal: red (3,0)(4,1)(5,2)(2? wait) build a known diag
              // col0 red; col1 yel, red; col2 yel,yel,red; col3 yel,yel,yel,red
              const seq = [0,1,1,2,2,3,2,3,3,6,3];
              seq.forEach(c => d.apply(c));
              out.c4DiagWin = d.winner === 1;
              const f = new ConnectFour();
              const fills = [];
              // fill without four: repeating pattern
              for (let r = 0; r < 6; r++) {
                const order = r % 2 === 0 ? [0,1,2,3,4,5,6] : [0,1,2,3,4,5,6];
                for (const c of order) fills.push(c);
              }
              // This naive fill WILL create fours. Use a known draw fill order instead.
              const draw = [0,1,0,1,0,1,1,0,1,0,1,0,2,3,2,3,2,3,3,2,3,2,3,2,4,5,4,5,4,5,5,4,5,4,5,4,6,6,6,6,6,6];
              const dr = new ConnectFour();
              draw.forEach(c => { if (!dr.isTerminal()) dr.apply(c); });
              out.c4Draw = dr.isTerminal() && dr.winner === 0 && dr.ply === 42;
              out.c4WouldWin = (() => {
                const w = new ConnectFour();
                w.apply(0); w.apply(1); w.apply(0); w.apply(1); w.apply(0); w.apply(1);
                return w.wouldWin(0, 1) === true && w.player === 1;
              })();

              const o = new Othello();
              out.othelloStartLegal = o.legalMoves().sort((a,b)=>a-b);
              const before = o.board[3*8+4];
              o.apply(2*8+3); // D3, should flip E4? Standard: black D3 flips D4? 
              // Start: D4 white, E4 black, D5 black, E5 white. Black plays.
              // D3 = row2 col3. Down: D4 white, D5 black => flip D4.
              out.othelloFlip = o.board[3*8+3] === 1 && o.board[2*8+3] === 1;
              out.othelloFlippedCount = o.lastFlips.length;

              // Pass scenario: craft a tiny custom board
              const p = new Othello();
              p.board.fill(1);
              p.board[0] = 0;
              p.board[1] = 2;
              p.player = 2; // white to move, cannot place anywhere useful? 
              // white can play 0 if sandwiched: 0 empty, 1 black, rest black - no white anchor beyond.
              p.board[2] = 2;
              // idx0 empty, idx1 black, idx2 white => white cannot play 0; black could.
              p.player = 2;
              const wm = p.legalMoves();
              p.player = 1;
              const bm = p.legalMoves();
              out.passOrTerminal = { white: wm, black: bm, termWhite: (p.player=2, p.isTerminal()), };

              // both stuck
              const z = new Othello();
              z.board.fill(1);
              z.board[0] = 2;
              z.player = 1;
              out.bothStuck = z.legalMoves().length === 0 && z.isTerminal();
              out.blackCountWin = z.outcome(1) === 1;
              return out;
            }"""
        )
        check("C4 vertical win", rules["c4VerticalWin"], rules)
        check("C4 horizontal win", rules["c4HorizontalWin"], rules)
        check("C4 diagonal win", rules["c4DiagWin"], rules)
        check("C4 draw detection", rules["c4Draw"], rules)
        check("C4 wouldWin places hypothetical piece", rules["c4WouldWin"], rules)
        check("Othello opening flips", rules["othelloFlip"] and rules["othelloFlippedCount"] >= 1, rules)
        check("Othello both stuck terminal", rules["bothStuck"] and rules["blackCountWin"], rules)

        mcts = page.evaluate(
            """() => {
              const A = window.__MCTS_ARENA__;
              const g = new A.ConnectFour();
              // red to move and can win immediately at col 0
              g.apply(0); g.apply(1); g.apply(0); g.apply(1); g.apply(0); g.apply(1);
              const root = new A.MCTSNode(g.clone(), null, null, null);
              for (let i = 0; i < 400; i++) A.iterate(root, 1.414);
              const best = A.bestRootChild(root);
              const child0 = root.children.find(c => c.move === 0);
              const others = root.children.filter(c => c.move !== 0);
              const avgOther = others.reduce((s,c)=>s + A.wrFromWN(c.W,c.N), 0) / Math.max(1, others.length);
              // perspective: after red wins by playing 0, child0.playerJustMoved is 1, W/N should be high
              return {
                bestMove: best && best.move,
                wr0: child0 ? A.wrFromWN(child0.W, child0.N) : null,
                avgOther: avgOther,
                n0: child0 ? child0.N : 0,
                rootN: root.N,
                children: root.children.map(c => ({m:c.move, N:c.N, wr:A.wrFromWN(c.W,c.N), pjm:c.playerJustMoved}))
              };
            }"""
        )
        check("MCTS takes immediate Connect Four win", mcts["bestMove"] == 0, mcts)
        check("winning child winrate high (perspective)", mcts["wr0"] is not None and mcts["wr0"] > 0.85, mcts)
        check("non-winning children not preferred", mcts["wr0"] > mcts["avgOther"] + 0.2, mcts)

        # wait for a few live plies
        page.wait_for_timeout(7000)
        live = page.evaluate(
            """() => {
              const ui = window.__MCTS_ARENA__.ui;
              return {
                history: ui.history.length,
                ply: ui.state.ply,
                chart: ui.chart.length,
                histRows: document.querySelectorAll('#histBody tr').length,
                discs: document.querySelectorAll('.c4-grid .disc:not(.ghost):not(.fall)').length,
                thinking: ui.thinking,
                paused: ui.paused
              };
            }"""
        )
        check("AI vs AI places pieces without clicks", live["history"] >= 1 and live["discs"] >= 1, live)
        check("history and chart update", live["histRows"] >= 1 and live["chart"] >= 2, live)

        page.screenshot(path=OUT + r"\\verify-c4.png", full_page=True)

        page.click("#gameSeg button[data-game='othello']")
        page.wait_for_timeout(1800)
        ot = page.evaluate(
            """() => {
              const ui = window.__MCTS_ARENA__.ui;
              return {
                game: ui.game,
                pieces: document.querySelectorAll('.piece3d').length,
                legal: document.querySelectorAll('.legal-breathe').length,
                heat: document.querySelectorAll('.heat').length,
                thinking: ui.thinking,
                names: document.getElementById('nameP1').textContent
              };
            }"""
        )
        check("switch to Othello", ot["game"] == "othello" and ot["pieces"] >= 4, ot)
        check("Othello legal breathe + heat", ot["legal"] >= 1 and ot["heat"] >= 1, ot)
        page.wait_for_timeout(2800)
        otplay = page.evaluate("""() => {
          const ui = window.__MCTS_ARENA__.ui;
          return { game: ui.game, hist: ui.history.length, ply: ui.state.ply, pieces: document.querySelectorAll('.piece3d').length };
        }""")
        check("Othello AI auto-plays", otplay["game"] == "othello" and otplay["hist"] >= 1 and otplay["pieces"] >= 5, otplay)
        page.screenshot(path=OUT + r"\\verify-othello.png", full_page=True)

        page.click("#modeSeg button[data-mode='human']")
        page.wait_for_timeout(300)
        human = page.evaluate("() => window.__MCTS_ARENA__.ui.mode")
        check("human mode switch", human == "human", human)

        page.click("#gameSeg button[data-game='c4']")
        page.wait_for_timeout(250)
        page.click("#modeSeg button[data-mode='human']")
        page.wait_for_timeout(250)
        before_human = page.evaluate("() => ({ply: window.__MCTS_ARENA__.ui.state.ply, player: window.__MCTS_ARENA__.ui.state.player, mode: window.__MCTS_ARENA__.ui.mode})")
        box = page.locator(".c4-colhit").nth(3)
        box.click(force=True)
        page.wait_for_timeout(900)
        after_human = page.evaluate("() => ({ply: window.__MCTS_ARENA__.ui.state.ply, hist: window.__MCTS_ARENA__.ui.history.length, last: window.__MCTS_ARENA__.ui.history[0] && window.__MCTS_ARENA__.ui.history[0].move})")
        check("human can drop a disc", before_human["ply"] == 0 and after_human["ply"] >= 1 and after_human["last"] == 3, {"before": before_human, "after": after_human})

        page.click("#btnPause")
        paused = page.evaluate("() => window.__MCTS_ARENA__.ui.paused")
        check("pause works", paused is True, paused)

        page.click("text=悔棋一步")
        undone = page.evaluate("() => window.__MCTS_ARENA__.ui.history.length")
        check("undo works", undone < after_human["hist"] or after_human["hist"] == 0, {"undone": undone, "before": after_human})

        check("no page errors", len(errors) == 0, errors)
        browser.close()

    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0 if results["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
