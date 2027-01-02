"""Headless verification for PipeOps CI."""
from __future__ import annotations

import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
URL = "http://127.0.0.1:8870/index.html"
OUT = ROOT / "verify-report.json"


def statuses(page):
    return page.evaluate(
        """() => {
          const cards = [...document.querySelectorAll('.job-card')].map(c => ({
            id: c.querySelector('h3')?.textContent,
            status: c.querySelector('.badge')?.textContent,
            timer: c.querySelector('.timer')?.textContent
          }));
          return {
            pipe: document.getElementById('pipe-name').textContent,
            run: document.getElementById('run-status').textContent,
            err: document.getElementById('yaml-error').classList.contains('show')
              ? document.getElementById('yaml-error').textContent : '',
            yaml: document.getElementById('yaml').value,
            cards,
            edges: document.querySelectorAll('#dag-svg path').length,
            approveDisabled: document.getElementById('btn-approve').disabled,
            retryDisabled: document.getElementById('btn-retry').disabled,
            hist: document.getElementById('hist-list').innerText,
            logs: document.getElementById('log-view').innerText,
            rollback: document.getElementById('rollback-banner').classList.contains('show'),
            highlight: document.getElementById('highlight').innerHTML.includes('tok-key')
          };
        }"""
    )


def card_map(s):
    return {c["id"]: c["status"] for c in s["cards"]}


def main() -> int:
    report = {"ok": True, "steps": []}

    def record(name, **kwargs):
        report["steps"].append({"name": name, **kwargs})
        print(name, json.dumps(kwargs, ensure_ascii=False)[:500])

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 960})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_timeout(250)
        s = statuses(page)
        record("initial", cards=len(s["cards"]), edges=s["edges"], pipe=s["pipe"], highlight=s["highlight"], ids=[c["id"] for c in s["cards"]])
        assert len(s["cards"]) == 9, s["cards"]
        assert s["edges"] >= 8
        assert s["highlight"]
        page.screenshot(path=str(ROOT / "verify-initial.png"))

        page.evaluate(
            """() => {
              const ta = document.getElementById('yaml');
              ta.value = ta.value.replace('  checkout:\\n    stage: checkout\\n    timeout: 40', '  checkout:\\n    stage: checkout\\n    needs: [prod_verify]\\n    timeout: 40');
              ta.dispatchEvent(new Event('input'));
            }"""
        )
        page.wait_for_timeout(120)
        s = statuses(page)
        record("cycle", err=s["err"])
        assert "循环依赖" in s["err"]
        page.reload()
        page.wait_for_timeout(200)

        before = statuses(page)["edges"]
        page.evaluate(
            """() => {
              const ta = document.getElementById('yaml');
              ta.value = ta.value.replace('needs: [eslint, unit_tests, security_scan]', 'needs: [eslint]');
              ta.dispatchEvent(new Event('input'));
            }"""
        )
        page.wait_for_timeout(120)
        after = statuses(page)["edges"]
        record("yaml-edit-needs", before=before, after=after)
        assert after < before
        page.reload()
        page.wait_for_timeout(200)

        page.locator(".job-card", has_text="unit_tests").click()
        page.locator("#btn-retry-plus").click()
        page.wait_for_timeout(80)
        yaml = statuses(page)["yaml"]
        record("canvas-retry-sync", snippet=yaml[yaml.find("unit_tests:"): yaml.find("unit_tests:") + 80])
        assert "retry: 3" in yaml.split("unit_tests:")[1].split("security_scan:")[0]
        page.reload()
        page.wait_for_timeout(200)

        page.locator("#btn-run").click()
        page.wait_for_timeout(2200)
        s = statuses(page)
        running = [c["id"] for c in s["cards"] if c["status"] in ("RUNNING", "RETRYING")]
        record("parallel", run=s["run"], running=running, cards=card_map(s))
        assert len(running) >= 2, running

        page.wait_for_function(
            """() => {
              const approve = [...document.querySelectorAll('.job-card')].find(c => c.querySelector('h3')?.textContent === 'approve_prod');
              return approve && approve.querySelector('.badge')?.textContent === 'WAITING_MANUAL';
            }""",
            timeout=30000,
        )
        s = statuses(page)
        record("manual-gate", run=s["run"], approveDisabled=s["approveDisabled"], cards=card_map(s))
        assert s["approveDisabled"] is False
        page.locator(".job-card", has_text="unit_tests").click()
        page.wait_for_timeout(80)
        s = statuses(page)
        record("ansi-logs", logs=s["logs"][:400])
        assert "PASS" in s["logs"] or "STEP" in s["logs"]
        page.locator("#log-search").fill("PASS")
        page.wait_for_timeout(50)
        filtered = statuses(page)["logs"]
        record("log-filter", filtered=filtered[:200])
        page.locator("#btn-approve").click()
        page.wait_for_function("() => document.getElementById('run-status').textContent.startsWith('SUCCESS')", timeout=25000)
        s = statuses(page)
        record("happy-done", run=s["run"], cards=card_map(s), hist=s["hist"][:300])
        assert all(v == "SUCCESS" for v in card_map(s).values())
        page.screenshot(path=str(ROOT / "verify-happy.png"))

        page.locator("button[data-fault='unit_fail']").click()
        page.locator("#btn-run").click()
        page.wait_for_function("() => document.getElementById('run-status').textContent.startsWith('FAILED')", timeout=40000)
        s = statuses(page)
        cmap = card_map(s)
        record("unit-fail", run=s["run"], cards=cmap, retryDisabled=s["retryDisabled"])
        assert cmap["unit_tests"] == "FAILED"
        assert cmap["checkout"] == "SUCCESS"
        assert cmap["build_docker"] == "SKIPPED"
        assert cmap["prod_verify"] == "SKIPPED"
        page.screenshot(path=str(ROOT / "verify-unit-fail.png"))

        page.locator("#btn-retry").click()
        page.wait_for_function(
            """() => {
              const approve = [...document.querySelectorAll('.job-card')].find(c => c.querySelector('h3')?.textContent === 'approve_prod');
              return approve && approve.querySelector('.badge')?.textContent === 'WAITING_MANUAL';
            }""",
            timeout=30000,
        )
        s = statuses(page)
        record("retry-to-gate", cards=card_map(s), checkout=next(c for c in s["cards"] if c["id"]=="checkout"))
        assert card_map(s)["checkout"] == "SUCCESS"
        assert card_map(s)["eslint"] == "SUCCESS"
        checkout_logs = page.evaluate("() => window.PipeOps && document.getElementById('yaml') && true")
        page.locator("#log-search").fill("")
        logs = page.evaluate("""() => {
          const cards = [...document.querySelectorAll('.job-card')];
          const checkout = cards.find(c => c.querySelector('h3').textContent === 'checkout');
          checkout.click();
          return document.getElementById('log-view').innerText;
        }""")
        record("retry-cache-logs", checkoutLogs=logs[:300], retries=logs.count("JOB checkout"))
        assert logs.count("JOB checkout") == 1
        assert "Retry Failed" not in logs
        page.locator("#btn-approve").click()
        page.wait_for_function("() => document.getElementById('run-status').textContent.startsWith('SUCCESS')", timeout=25000)
        s = statuses(page)
        record("retry-success", run=s["run"], cards=card_map(s), hist=s["hist"][:400])
        assert all(v == "SUCCESS" for v in card_map(s).values())

        page.locator("button[data-fault='canary_fail']").click()
        page.locator("#btn-run").click()
        page.wait_for_function(
            """() => {
              const approve = [...document.querySelectorAll('.job-card')].find(c => c.querySelector('h3')?.textContent === 'approve_prod');
              return approve && approve.querySelector('.badge')?.textContent === 'WAITING_MANUAL';
            }""",
            timeout=30000,
        )
        page.locator("#btn-approve").click()
        page.wait_for_function("() => document.getElementById('run-status').textContent.startsWith('FAILED')", timeout=25000)
        s = statuses(page)
        cmap = card_map(s)
        record("canary-fail", run=s["run"], cards=cmap, rollback=s["rollback"])
        assert cmap["canary_rollout"] == "FAILED"
        assert cmap["prod_verify"] == "SKIPPED"
        assert s["rollback"] is True
        page.screenshot(path=str(ROOT / "verify-canary-fail.png"))

        page.locator("#btn-add-job").click()
        page.fill("#f-id", "notify_ops")
        page.select_option("#f-stage", "verify")
        page.locator("#f-needs input[value='prod_verify']").check()
        page.fill("#f-script", 'echo "notify ops"')
        page.locator("#modal-save").click()
        page.wait_for_timeout(120)
        s = statuses(page)
        record("add-job", ids=[c["id"] for c in s["cards"]], yamlHasNotify="notify_ops:" in s["yaml"])
        assert any(c["id"] == "notify_ops" for c in s["cards"])
        assert "notify_ops:" in s["yaml"]
        page.screenshot(path=str(ROOT / "verify-add-job.png"))

        if errors:
            record("pageerrors", errors=errors)
            raise AssertionError(errors)
        browser.close()

    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print("VERIFY FAILED:", exc)
        raise
