# -*- coding: utf-8 -*-
"""鹈鹕骑自行车 · 动画自动化测试入口
运行：python test_animation.py
通过 html 技能 shot.py（系统 Chrome CDP）注入 test_animation.js 做页内断言，
同时检查语法 / 标签闭合 / 控制台报错 / 裂图。
"""
import sys, os, json, subprocess

SHOT = r"C:\Users\Administrator\AppData\Local\doubao_cli\agent_mode\57628498342221\workspace\.skills\html\scripts\shot.py"
HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "鹈鹕骑自行车.html")
JS = os.path.join(HERE, "test_animation.js")

def main():
    cmd = [sys.executable, SHOT, HTML, "--eval-file", JS, "--only", "desktop", "--json"]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.stderr.strip():
        print(r.stderr.strip()[:500])
    rep = json.loads(r.stdout)

    ok = rep.get("ok") is True and not rep.get("consoleErrors") and not rep.get("evalErrors")
    ev = (rep.get("views", {}).get("desktop") or {}).get("eval") or {}
    if "error" in ev:
        print("EVAL ERROR:", ev["error"]); ok = False
    res = ev.get("result") or {}
    for c in res.get("checks", []):
        print(("PASS" if c["pass"] else "FAIL"), c["name"], c.get("detail", ""))
        ok &= c["pass"]
    ok &= bool(res.get("checks"))
    print("\nRESULT:", "ALL PASS" if ok else "HAS FAILURES")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()