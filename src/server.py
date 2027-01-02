#!/usr/bin/env python3
"""
大模型“做东西”提示词统一评测展示台本地服务（纯 Python 3 标准库，零外部依赖）

自动发现两类结果来源并统一展示、同屏横向对比：
  1. workspaces/ 下的 Agent 批跑项目目录：<模型名>-<题号>-<题目名>/（自动探测 index.html / *.html / *.svg 及静态资源）
  2. results/<模型名>/<题号>.(html|svg)（展示台粘贴保存或 src/run_benchmark.py API 批跑产出）

启动方式:
  python src/server.py
  python src/server.py --port 8765 --no-browser
"""

import argparse
import concurrent.futures
import html as html_lib
import json
import mimetypes
import os
import re
import threading
import urllib.parse
import webbrowser
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import artificialanalysis as aa
import auto_judge as aj
import cursorbench as cb
import run_benchmark as rb

from paths import (
    ARTIFICIAL_ANALYSIS_PATH,
    CURSORBENCH_PATH,
    PRESETS_DIR,
    PROMPTS_DIR,
    RESULTS_DIR,
    ROOT_DIR,
    SCORES_PATH,
    WEB_DIR,
    WORKSPACES_DIR,
)

os.makedirs(RESULTS_DIR, exist_ok=True)
SCORES_LOCK = threading.Lock()

# 常见的静态构建/输出子目录搜索优先级
PROJECT_SUBDIRS = ("output", "dist", "build", "public", "out", "examples", "web", "app", "src")
SKIP_DIRS = {"results", "web", "dsh-patches", "__pycache__", ".git", ".vscode", ".idea", "node_modules"}


def find_readme_path() -> str | None:
    """兼容 README.md 与 READMEtxt（优先查 prompts/，回退仓库根）。"""
    for base in (PROMPTS_DIR, ROOT_DIR):
        for name in ("README.md", "READMEtxt", "README.txt"):
            p = os.path.join(base, name)
            if os.path.isfile(p):
                return p
    return None


def _run_dynamic_dispatcher(manager, worker_fn, on_done, finish_summary_fn):
    """共享动态泳道调度器：支持运行中随时追加新任务/新泳道、单泳道停止与全局取消。"""
    def _run_one(lane_name: str, entry: dict):
        res = None
        exc = None
        try:
            res = worker_fn(lane_name, entry)
        except Exception as e:
            exc = e
        finally:
            try:
                on_done(lane_name, entry, res, exc)
            finally:
                with manager._cond:
                    cur = manager.lane_active_workers.get(lane_name, 0)
                    if cur <= 1:
                        manager.lane_active_workers.pop(lane_name, None)
                    else:
                        manager.lane_active_workers[lane_name] = cur - 1
                    manager.active_keys.discard(entry["key"])
                    manager._cond.notify_all()

    while True:
        to_launch: list[tuple[str, dict]] = []
        with manager._cond:
            if manager.cancel_flag:
                for ln, q in list(manager.lane_queues.items()):
                    if not q:
                        continue
                    cnt = len(q)
                    q.clear()
                    manager.done += cnt
                    manager.skipped += cnt
                    lane = manager.lanes.get(ln)
                    if lane:
                        lane["done"] += cnt
                    manager._log_locked("info", f"{ln} 已取消剩余 {cnt} 项待执行任务")
            else:
                per_conc = max(1, min(4, int(manager.per_model_concurrency or 1)))
                max_lanes = (
                    1
                    if not manager.parallel_models
                    else (int(manager.max_parallel_models) if manager.max_parallel_models and manager.max_parallel_models > 0 else 999)
                )
                active_lanes = sum(1 for c in manager.lane_active_workers.values() if c > 0)
                for ln in list(manager.lane_queues.keys()):
                    q = manager.lane_queues.get(ln)
                    if not q:
                        continue
                    while q:
                        cur_w = manager.lane_active_workers.get(ln, 0)
                        if cur_w >= per_conc:
                            break
                        if cur_w == 0 and active_lanes >= max_lanes:
                            break
                        entry = q.pop(0)
                        entry["_gen"] = manager.lane_gen.get(ln, 0)
                        if cur_w == 0:
                            active_lanes += 1
                        manager.lane_active_workers[ln] = cur_w + 1
                        manager.active_jobs.append(entry["tag"])
                        manager.active_keys.add(entry["key"])
                        lane = manager.lanes.get(ln)
                        if lane:
                            lane["current"].append(entry["cur_label"])
                        to_launch.append((ln, entry))

            if not to_launch:
                total_active = sum(manager.lane_active_workers.values())
                total_pending = sum(len(q) for q in manager.lane_queues.values())
                if total_active == 0 and total_pending == 0:
                    manager.running = False
                    manager.cancel_flag = False
                    manager.active_jobs = []
                    manager.active_keys.clear()
                    manager.lane_active_workers.clear()
                    manager.lane_gen.clear()
                    manager.lane_procs.clear()
                    manager.active_procs.clear()
                    manager.lane_queues.clear()
                    for lane in manager.lanes.values():
                        lane["current"] = []
                    manager.finished_at = datetime.now().strftime("%H:%M:%S")
                    manager._log_locked("info", finish_summary_fn())
                    return
                manager._cond.wait(timeout=1.0)
                continue

        for ln, entry in to_launch:
            threading.Thread(target=_run_one, args=(ln, entry), daemon=True).start()


class RunManager:
    """管理展示台内发起的异步批跑任务状态（支持本机 CLI 与云端 API 双模式，以及实时待执行队列管理）。"""

    def __init__(self):
        self.lock = threading.Lock()
        self._cond = threading.Condition(self.lock)
        self.running = False
        self.mode = "cli"
        self.cancel_flag = False
        self.total = 0
        self.done = 0
        self.ok = 0
        self.fail = 0
        self.skipped = 0
        self.started_at = ""
        self.finished_at = ""
        self.active_jobs: list[str] = []
        self.active_keys: set[str] = set()
        self.lanes: dict[str, dict] = {}
        self.lane_queues: dict[str, list[dict]] = {}
        self.lane_active_workers: dict[str, int] = {}
        self.lane_gen: dict[str, int] = {}
        self.lane_procs: dict[str, dict] = {}
        self.parallel_models = True
        self.max_parallel_models = 0
        self.per_model_concurrency = 1
        self.active_procs: set = set()
        self.logs: list[dict] = []

    def snapshot(self) -> dict:
        with self.lock:
            pending_out = []
            lanes_out = []
            for lane_name, v in self.lanes.items():
                q = self.lane_queues.get(lane_name) or []
                cur_gen = self.lane_gen.get(lane_name, 0)
                lp = self.lane_procs.get(lane_name) or {}
                lanes_out.append(
                    {
                        **v,
                        "current": list(v["current"]),
                        "running_count": self.lane_active_workers.get(lane_name, 0),
                        "stopping": any(gen < cur_gen for gen in lp.values()),
                        "pending_count": len(q),
                        "next_label": q[0]["label"] if q else "",
                    }
                )
                for idx, item in enumerate(q, start=1):
                    pending_out.append(
                        {
                            "key": item["key"],
                            "lane": lane_name,
                            "prompt_id": item["prompt_id"],
                            "title": item["title"],
                            "label": item["label"],
                            "reason": item["reason"],
                            "lane_index": idx,
                        }
                    )
            return {
                "running": self.running,
                "mode": self.mode,
                "cancel_requested": self.cancel_flag,
                "total": self.total,
                "done": self.done,
                "ok": self.ok,
                "fail": self.fail,
                "skipped": self.skipped,
                "started_at": self.started_at,
                "finished_at": self.finished_at,
                "active_jobs": list(self.active_jobs),
                "active_keys": list(self.active_keys),
                "lanes": lanes_out,
                "pending_count": len(pending_out),
                "pending": pending_out,
                "logs": list(self.logs[-120:]),
            }

    def _log_locked(self, level: str, message: str):
        self.logs.append(
            {
                "time": datetime.now().strftime("%H:%M:%S"),
                "level": level,
                "message": message[:400],
            }
        )
        if len(self.logs) > 300:
            self.logs = self.logs[-200:]

    def _log(self, level: str, message: str):
        with self.lock:
            self._log_locked(level, message)

    def remove_pending(self, key: str) -> tuple[bool, str]:
        key = (key or "").strip()
        if not key:
            return False, "缺少任务标识 key"
        removed_desc = ""
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的批跑队列"
            for lane_name, q in self.lane_queues.items():
                for idx, item in enumerate(q):
                    if item["key"] == key:
                        q.pop(idx)
                        self.total = max(self.done, self.total - 1)
                        self.skipped += 1
                        lane = self.lanes.get(lane_name)
                        if lane:
                            lane["total"] = max(lane["done"], lane["total"] - 1)
                        removed_desc = f"{lane_name} {item['label']}"
                        self._log_locked("info", f"已从待执行列表移除：{removed_desc}")
                        self._cond.notify_all()
                        break
                if removed_desc:
                    break
        if not removed_desc:
            return False, "该任务已开始执行或不在待执行列表中"
        return True, f"已移除 {removed_desc}"

    def prioritize_pending(self, key: str) -> tuple[bool, str]:
        key = (key or "").strip()
        if not key:
            return False, "缺少任务标识 key"
        moved_desc = ""
        already_first = False
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的批跑队列"
            for lane_name, q in self.lane_queues.items():
                for idx, item in enumerate(q):
                    if item["key"] == key:
                        if idx == 0:
                            already_first = True
                        else:
                            q.insert(0, q.pop(idx))
                            self._log_locked("info", f"已置顶至下一项执行：{lane_name} {item['label']}")
                            self._cond.notify_all()
                        moved_desc = f"{lane_name} {item['label']}"
                        break
                if moved_desc:
                    break
        if not moved_desc:
            return False, "该任务已开始执行或不在待执行列表中"
        if already_first:
            return True, f"{moved_desc} 已位于该模型下一项"
        return True, f"已将 {moved_desc} 调至下一项"

    def clear_pending(self, lane_name: str = "") -> tuple[bool, str]:
        lane_filter = (lane_name or "").strip()
        removed = 0
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的批跑队列"
            targets = [lane_filter] if lane_filter else list(self.lane_queues.keys())
            for ln in targets:
                q = self.lane_queues.get(ln)
                if not q:
                    continue
                cnt = len(q)
                q.clear()
                removed += cnt
                self.total = max(self.done, self.total - cnt)
                self.skipped += cnt
                lane = self.lanes.get(ln)
                if lane:
                    lane["total"] = max(lane["done"], lane["total"] - cnt)
            if removed:
                scope_label = f"泳道 {lane_filter} 的 " if lane_filter else ""
                self._log_locked("info", f"已清空{scope_label}待执行列表（移除 {removed} 项，运行中的任务将继续完成）")
                self._cond.notify_all()
        if not removed:
            return True, "待执行列表已为空"
        return True, f"已清空 {removed} 项待执行任务"

    def stop_lane(self, lane_name: str) -> tuple[bool, str]:
        lane_name = (lane_name or "").strip()
        if not lane_name:
            return False, "缺少泳道名称 lane"
        procs_to_kill = []
        removed_pending = 0
        active_cnt = 0
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的批跑队列"
            if lane_name not in self.lanes:
                return False, f"未找到泳道：{lane_name}"
            new_gen = self.lane_gen.get(lane_name, 0) + 1
            self.lane_gen[lane_name] = new_gen
            q = self.lane_queues.get(lane_name)
            if q:
                removed_pending = len(q)
                q.clear()
                self.total = max(self.done, self.total - removed_pending)
                self.skipped += removed_pending
                lane = self.lanes.get(lane_name)
                if lane:
                    lane["total"] = max(lane["done"], lane["total"] - removed_pending)
            lp = self.lane_procs.get(lane_name) or {}
            procs_to_kill = [p for p, g in lp.items() if g < new_gen]
            active_cnt = self.lane_active_workers.get(lane_name, 0)
            if removed_pending > 0 or active_cnt > 0:
                self._log_locked(
                    "info",
                    f"已停止泳道 {lane_name}（终止 {len(procs_to_kill)} 个进程，清空 {removed_pending} 项待执行）",
                )
            self._cond.notify_all()
        for p in procs_to_kill:
            rb.kill_process_tree(p)
        if removed_pending == 0 and active_cnt == 0:
            return True, f"泳道 {lane_name} 当前无运行或待执行任务"
        return True, f"已停止泳道 {lane_name}（终止 {len(procs_to_kill)} 个进程，清空 {removed_pending} 项待执行）"

    def cancel(self):
        procs_to_kill = []
        was_running = False
        with self._cond:
            if self.running:
                was_running = True
                self.cancel_flag = True
                procs_to_kill = list(self.active_procs)
                if procs_to_kill:
                    self._log_locked("info", f"正在终止 {len(procs_to_kill)} 个运行中的 CLI 子进程及其残留后代...")
                else:
                    self._log_locked("info", "已请求停止批量队列...")
                self._cond.notify_all()
        if procs_to_kill:
            for p in procs_to_kill:
                rb.kill_process_tree(p)
        elif was_running:
            pass

    def start(
        self,
        model_names: list[str],
        prompt_ids: list[str],
        mode: str = "cli",
        overwrite: bool = False,
        retry_incomplete: bool = True,
        parallel_models: bool = True,
        max_parallel_models: int = 0,
        per_model_concurrency: int = 1,
        instruction: str = "",
        exclude_keys: list[str] | None = None,
        ordered_keys: list[str] | None = None,
    ) -> tuple[bool, str]:
        mode = (mode or "cli").lower().strip()
        all_prompts = rb.load_prompt_files(PROMPTS_DIR)
        wanted_pids = {str(p).strip() for p in prompt_ids if str(p).strip()}
        selected_prompts = [p for p in all_prompts if p["id"] in wanted_pids]
        if not selected_prompts:
            return False, "请至少选择 1 道题目。"

        wanted_models = {m.strip() for m in model_names if m.strip()}
        if not wanted_models:
            return False, "请至少勾选 1 个模型。"

        exclude_set = {str(k).strip() for k in (exclude_keys or []) if str(k).strip()}
        order_rank = {str(k).strip(): i for i, k in enumerate(ordered_keys or []) if str(k).strip()}

        lane_queues: dict[str, list[dict]] = {}
        total_jobs = 0
        skipped = 0
        config = None

        if mode == "cli":
            presets = rb.discover_cli_presets(PRESETS_DIR)
            selected_presets = [pr for pr in presets if pr["name"] in wanted_models]
            if not selected_presets:
                return False, "未找到所选的本机 CLI 预设。"
            for pr in selected_presets:
                m_name = pr["name"]
                lane_list = []
                for idx, p in enumerate(selected_prompts):
                    key = f"{m_name}::{p['id']}"
                    st = rb.get_cli_job_status(m_name, p, WORKSPACES_DIR)
                    if not overwrite:
                        if st == "done" or (st == "incomplete" and not retry_incomplete):
                            skipped += 1
                            continue
                    if key in exclude_set:
                        skipped += 1
                        continue
                    reason = "overwrite" if st == "done" else ("incomplete" if st == "incomplete" else "missing")
                    lane_list.append(
                        {
                            "key": key,
                            "lane": m_name,
                            "prompt_id": p["id"],
                            "title": p["short_title"],
                            "label": f"#{p['id']} {p['short_title']}",
                            "tag": f"{m_name} #{p['id']}",
                            "cur_label": f"#{p['id']} {p['short_title']}",
                            "reason": reason,
                            "exec_mode": "cli",
                            "instruction": instruction,
                            "overwrite": overwrite,
                            "job": (pr, p),
                            "_orig": idx,
                        }
                    )
                if lane_list:
                    if order_rank:
                        lane_list.sort(key=lambda x: (order_rank.get(x["key"], 10**9), x["_orig"]))
                    lane_queues[m_name] = lane_list
                    total_jobs += len(lane_list)
        else:
            config = rb.load_models_config()
            if not config.get("exists"):
                return False, "未找到 config/models.json，请先复制 config/models.example.json 为 config/models.json 并填入 API Key。"
            selected_models = [
                m for m in config["models"]
                if (m.get("provider") or "openai").lower() != "cli" and m.get("name") in wanted_models
            ]
            if not selected_models:
                return False, "请至少勾选 1 个在 config/models.json 中已配置的云端 API 模型。"
            for m in selected_models:
                m_name = m["name"]
                lane_list = []
                for idx, p in enumerate(selected_prompts):
                    key = f"{m_name}::{p['id']}"
                    exists = rb.result_exists(m_name, p["id"], RESULTS_DIR)
                    if not overwrite and exists:
                        skipped += 1
                        continue
                    if key in exclude_set:
                        skipped += 1
                        continue
                    reason = "overwrite" if exists else "missing"
                    lane_list.append(
                        {
                            "key": key,
                            "lane": m_name,
                            "prompt_id": p["id"],
                            "title": p["short_title"],
                            "label": f"#{p['id']} {p['short_title']}",
                            "tag": f"{m_name} #{p['id']}",
                            "cur_label": f"#{p['id']} {p['short_title']}",
                            "reason": reason,
                            "exec_mode": "api",
                            "config": config,
                            "overwrite": overwrite,
                            "job": (m, p),
                            "_orig": idx,
                        }
                    )
                if lane_list:
                    if order_rank:
                        lane_list.sort(key=lambda x: (order_rank.get(x["key"], 10**9), x["_orig"]))
                    lane_queues[m_name] = lane_list
                    total_jobs += len(lane_list)

        per_conc = max(1, min(4, int(per_model_concurrency or 1)))
        par_limit = min(8, int(max_parallel_models or 0)) if max_parallel_models else 0
        mode_label = "本机 CLI" if mode == "cli" else "云端 API"

        with self._cond:
            if self.running:
                if self.cancel_flag:
                    return False, "正在停止当前任务，请稍候 1~2 秒后再追加。"
                existing_keys = set(self.active_keys) | {it["key"] for q in self.lane_queues.values() for it in q}
                added = 0
                dup_count = 0
                added_lanes = []
                for ln, lst in lane_queues.items():
                    new_entries = []
                    for it in lst:
                        if it["key"] in existing_keys:
                            dup_count += 1
                            continue
                        existing_keys.add(it["key"])
                        new_entries.append(it)
                    if not new_entries:
                        continue
                    if ln not in self.lanes:
                        self.lanes[ln] = {"name": ln, "total": 0, "done": 0, "ok": 0, "fail": 0, "current": []}
                    self.lane_queues.setdefault(ln, []).extend(new_entries)
                    self.lanes[ln]["total"] += len(new_entries)
                    self.total += len(new_entries)
                    added += len(new_entries)
                    added_lanes.append(ln)
                if added == 0:
                    return False, "所选任务均已在当前队列中、正在运行或已有结果（如需重跑请勾选“强制覆盖”）"
                if self.mode != mode:
                    self.mode = "mixed"
                self.parallel_models = bool(parallel_models)
                self.max_parallel_models = par_limit
                self.per_model_concurrency = per_conc
                dup_hint = f"（忽略重复 {dup_count} 项）" if dup_count else ""
                self._log_locked("info", f"动态追加 {added} 项{mode_label}任务（涉及 {len(added_lanes)} 个泳道）{dup_hint}")
                self._cond.notify_all()
                return True, f"已动态追加 {added} 项任务到运行队列{dup_hint}"

            lanes_init = {
                m_name: {"name": m_name, "total": len(lst), "done": 0, "ok": 0, "fail": 0, "current": []}
                for m_name, lst in lane_queues.items()
            }
            self.running = True
            self.mode = mode
            self.cancel_flag = False
            self.total = total_jobs
            self.done = 0
            self.ok = 0
            self.fail = 0
            self.skipped = skipped
            self.started_at = datetime.now().strftime("%H:%M:%S")
            self.finished_at = ""
            self.active_jobs = []
            self.active_keys = set()
            self.lanes = lanes_init
            self.lane_queues = lane_queues
            self.lane_active_workers = {}
            self.lane_gen = {}
            self.lane_procs = {}
            self.parallel_models = bool(parallel_models)
            self.max_parallel_models = par_limit
            self.per_model_concurrency = per_conc
            self.active_procs = set()
            self.logs = []

            if not total_jobs:
                self.running = False
                self.finished_at = datetime.now().strftime("%H:%M:%S")
                self._log_locked(
                    "info",
                    f"选中的题目均已存在结果或已移出待执行列表（已跳过 {skipped} 项），如需重跑请勾选“覆盖已有结果”。",
                )
                return True, "全部已跳过"

            lane_names = list(lane_queues.keys())
            active_model_conc = len(lane_names) if parallel_models else 1
            if parallel_models and par_limit > 0:
                active_model_conc = min(active_model_conc, par_limit)
            par_desc = f"{active_model_conc} 个不同模型并发" if (parallel_models and active_model_conc > 1) else "逐模型顺序"
            self._log_locked("info", f"启动{mode_label}批跑（{par_desc}，单模型内并发 {per_conc}）：待运行 {total_jobs} 项，跳过 {skipped} 项")

        def _worker(lane_name, entry):
            m_obj, p_item = entry["job"]
            run_gen = entry.get("_gen", 0)
            if entry.get("exec_mode", "cli") == "cli":
                return self._run_cli_one(
                    m_obj,
                    p_item,
                    entry.get("instruction", ""),
                    entry.get("overwrite", False),
                    run_gen=run_gen,
                )
            return self._run_api_one(m_obj, p_item, entry.get("config") or {}, run_gen=run_gen)

        def _on_done(lane_name, entry, res, exc):
            m_obj, p_item = entry["job"]
            if exc is not None:
                status, detail = "err", f"{m_obj['name']} | #{p_item['id']} 异常: {exc}"
            else:
                status, detail = res
            with self.lock:
                if entry["tag"] in self.active_jobs:
                    self.active_jobs.remove(entry["tag"])
                lane = self.lanes.get(lane_name)
                if lane and entry["cur_label"] in lane["current"]:
                    lane["current"].remove(entry["cur_label"])
                self.done += 1
                if lane:
                    lane["done"] += 1
                if status == "ok":
                    self.ok += 1
                    if lane:
                        lane["ok"] += 1
                elif status == "cancelled":
                    self.skipped += 1
                else:
                    self.fail += 1
                    if lane:
                        lane["fail"] += 1
                self._log_locked("ok" if status == "ok" else ("info" if status == "cancelled" else "err"), detail)

        def _bg():
            _run_dynamic_dispatcher(
                self,
                _worker,
                on_done=_on_done,
                finish_summary_fn=lambda: f"任务结束：成功 {self.ok}，失败 {self.fail}，跳过 {self.skipped}",
            )

        threading.Thread(target=_bg, daemon=True).start()
        return True, f"已启动 {total_jobs} 项{mode_label}任务（{par_desc}）"

    def append(self, *args, **kwargs) -> tuple[bool, str]:
        return self.start(*args, **kwargs)

    def _run_api_one(self, m_cfg: dict, p_item: dict, config: dict, run_gen: int = 0) -> tuple[str, str]:
        m_name = m_cfg["name"]
        tag = f"{m_name} #{p_item['id']}"
        with self.lock:
            if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                return "cancelled", f"{tag} 已取消"
        try:
            meta = rb.run_single_job(m_cfg, p_item, config)
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已被手动终止"
            tok = (meta.get("usage") or {}).get("total_tokens") or "-"
            return "ok", f"{m_name} | #{p_item['id']} {p_item['short_title']} -> {meta['file']} ({meta.get('elapsed')}s, tokens={tok})"
        except Exception as exc:
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已被手动终止"
            return "err", f"{m_name} | #{p_item['id']} {p_item['short_title']} 失败: {exc}"

    def _run_cli_one(self, preset: dict, p_item: dict, instruction: str, overwrite: bool, run_gen: int = 0) -> tuple[str, str]:
        m_name = preset["name"]
        tag = f"{m_name} #{p_item['id']}"
        with self.lock:
            if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                return "cancelled", f"{tag} 已取消"
        self._log("info", f"开始执行 {tag} ({p_item['short_title']}) -> {preset['command_preview']}")

        holder = {"proc": None}

        def _reg(proc):
            kill_now = False
            with self.lock:
                old = holder["proc"]
                if old is not None:
                    self.active_procs.discard(old)
                    lp = self.lane_procs.get(m_name)
                    if lp:
                        lp.pop(old, None)
                holder["proc"] = proc
                if proc is not None:
                    self.active_procs.add(proc)
                    self.lane_procs.setdefault(m_name, {})[proc] = run_gen
                    if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                        kill_now = True
            if kill_now and proc is not None:
                rb.kill_process_tree(proc)

        def _on_out(line: str):
            clean = re.sub(r"\x1b\[[0-9;]*[a-zA-Z]", "", line).strip()
            if clean:
                self._log("dim", f"[{tag}] {clean[:220]}")

        try:
            meta = rb.run_cli_job(
                preset,
                p_item,
                instruction_override=instruction or None,
                overwrite=overwrite,
                on_output=_on_out,
                register_proc=_reg,
                workspaces_dir=WORKSPACES_DIR,
            )
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已被手动终止"
            return "ok", f"{m_name} | #{p_item['id']} {p_item['short_title']} -> {meta['project_dir']}/{meta['file']} ({meta['elapsed']}s)"
        except Exception as exc:
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(m_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已被手动终止"
            return "err", f"{m_name} | #{p_item['id']} {p_item['short_title']} 失败: {exc}"
        finally:
            _reg(None)


RUN_MANAGER = RunManager()


class JudgeManager:
    """管理展示台内发起的异步 AI 自动打分任务（支持本机 CLI 与云端 API 裁判，以及实时待执行队列管理）。"""

    def __init__(self):
        self.lock = threading.Lock()
        self._cond = threading.Condition(self.lock)
        self.running = False
        self.mode = "cli"
        self.judge_name = ""
        self.cancel_flag = False
        self.total = 0
        self.done = 0
        self.ok = 0
        self.fail = 0
        self.skipped = 0
        self.started_at = ""
        self.finished_at = ""
        self.active_jobs: list[str] = []
        self.active_keys: set[str] = set()
        self.lanes: dict[str, dict] = {}
        self.lane_queues: dict[str, list[dict]] = {}
        self.lane_active_workers: dict[str, int] = {}
        self.lane_gen: dict[str, int] = {}
        self.lane_procs: dict[str, dict] = {}
        self.parallel_models = True
        self.max_parallel_models = 8
        self.per_model_concurrency = 1
        self.active_procs: set = set()
        self.logs: list[dict] = []

    def snapshot(self) -> dict:
        with self.lock:
            pending_out = []
            lanes_out = []
            for j_name, v in self.lanes.items():
                q = self.lane_queues.get(j_name) or []
                cur_gen = self.lane_gen.get(j_name, 0)
                lp = self.lane_procs.get(j_name) or {}
                lanes_out.append(
                    {
                        **v,
                        "current": list(v["current"]),
                        "running_count": self.lane_active_workers.get(j_name, 0),
                        "stopping": any(gen < cur_gen for gen in lp.values()),
                        "pending_count": len(q),
                        "next_label": q[0]["label"] if q else "",
                    }
                )
                for idx, item in enumerate(q, start=1):
                    pending_out.append(
                        {
                            "key": item["key"],
                            "lane": j_name,
                            "prompt_id": item["prompt_id"],
                            "target_model": item["target_model"],
                            "title": item["title"],
                            "label": item["label"],
                            "reason": item["reason"],
                            "lane_index": idx,
                        }
                    )
            return {
                "running": self.running,
                "mode": self.mode,
                "judge_name": self.judge_name,
                "cancel_requested": self.cancel_flag,
                "total": self.total,
                "done": self.done,
                "ok": self.ok,
                "fail": self.fail,
                "skipped": self.skipped,
                "started_at": self.started_at,
                "finished_at": self.finished_at,
                "active_jobs": list(self.active_jobs),
                "active_keys": list(self.active_keys),
                "lanes": lanes_out,
                "pending_count": len(pending_out),
                "pending": pending_out,
                "logs": list(self.logs[-100:]),
            }

    def _log_locked(self, level: str, message: str):
        self.logs.append(
            {
                "time": datetime.now().strftime("%H:%M:%S"),
                "level": level,
                "message": message[:400],
            }
        )
        if len(self.logs) > 250:
            self.logs = self.logs[-180:]

    def _log(self, level: str, message: str):
        with self.lock:
            self._log_locked(level, message)

    def remove_pending(self, key: str) -> tuple[bool, str]:
        key = (key or "").strip()
        if not key:
            return False, "缺少评审项标识 key"
        removed_desc = ""
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的 AI 打分任务"
            for j_name, q in self.lane_queues.items():
                for idx, item in enumerate(q):
                    if item["key"] == key:
                        q.pop(idx)
                        self.total = max(self.done, self.total - 1)
                        self.skipped += 1
                        lane = self.lanes.get(j_name)
                        if lane:
                            lane["total"] = max(lane["done"], lane["total"] - 1)
                        removed_desc = f"{item['label']} ← {j_name}"
                        self._log_locked("info", f"已从评审待执行列表移除：{removed_desc}")
                        self._cond.notify_all()
                        break
                if removed_desc:
                    break
        if not removed_desc:
            return False, "该评审项已开始执行或不在待执行列表中"
        return True, f"已移除 {removed_desc}"

    def prioritize_pending(self, key: str) -> tuple[bool, str]:
        key = (key or "").strip()
        if not key:
            return False, "缺少评审项标识 key"
        moved_desc = ""
        already_first = False
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的 AI 打分任务"
            for j_name, q in self.lane_queues.items():
                for idx, item in enumerate(q):
                    if item["key"] == key:
                        if idx == 0:
                            already_first = True
                        else:
                            q.insert(0, q.pop(idx))
                            self._log_locked("info", f"已置顶至该裁判下一项评审：{item['label']} ← {j_name}")
                            self._cond.notify_all()
                        moved_desc = f"{item['label']} ← {j_name}"
                        break
                if moved_desc:
                    break
        if not moved_desc:
            return False, "该评审项已开始执行或不在待执行列表中"
        if already_first:
            return True, f"{moved_desc} 已位于该裁判下一项"
        return True, f"已将 {moved_desc} 调至下一项"

    def clear_pending(self, lane_name: str = "") -> tuple[bool, str]:
        lane_filter = (lane_name or "").strip()
        removed = 0
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的 AI 打分任务"
            targets = [lane_filter] if lane_filter else list(self.lane_queues.keys())
            for ln in targets:
                q = self.lane_queues.get(ln)
                if not q:
                    continue
                cnt = len(q)
                q.clear()
                removed += cnt
                self.total = max(self.done, self.total - cnt)
                self.skipped += cnt
                lane = self.lanes.get(ln)
                if lane:
                    lane["total"] = max(lane["done"], lane["total"] - cnt)
            if removed:
                scope_label = f"裁判 {lane_filter} 的 " if lane_filter else ""
                self._log_locked("info", f"已清空{scope_label}待评审列表（移除 {removed} 项，评审中的项将继续完成）")
                self._cond.notify_all()
        if not removed:
            return True, "待评审列表已为空"
        return True, f"已清空 {removed} 项待评审任务"

    def stop_lane(self, lane_name: str) -> tuple[bool, str]:
        lane_name = (lane_name or "").strip()
        if not lane_name:
            return False, "缺少裁判泳道名称 lane"
        procs_to_kill = []
        removed_pending = 0
        active_cnt = 0
        with self._cond:
            if not self.running:
                return False, "当前没有运行中的 AI 打分任务"
            if lane_name not in self.lanes:
                return False, f"未找到裁判泳道：{lane_name}"
            new_gen = self.lane_gen.get(lane_name, 0) + 1
            self.lane_gen[lane_name] = new_gen
            q = self.lane_queues.get(lane_name)
            if q:
                removed_pending = len(q)
                q.clear()
                self.total = max(self.done, self.total - removed_pending)
                self.skipped += removed_pending
                lane = self.lanes.get(lane_name)
                if lane:
                    lane["total"] = max(lane["done"], lane["total"] - removed_pending)
            lp = self.lane_procs.get(lane_name) or {}
            procs_to_kill = [p for p, g in lp.items() if g < new_gen]
            active_cnt = self.lane_active_workers.get(lane_name, 0)
            if removed_pending > 0 or active_cnt > 0:
                self._log_locked(
                    "info",
                    f"已停止裁判泳道 {lane_name}（终止 {len(procs_to_kill)} 个进程，清空 {removed_pending} 项待评审）",
                )
            self._cond.notify_all()
        for p in procs_to_kill:
            rb.kill_process_tree(p)
        if removed_pending == 0 and active_cnt == 0:
            return True, f"裁判泳道 {lane_name} 当前无运行或待评审任务"
        return True, f"已停止裁判泳道 {lane_name}（终止 {len(procs_to_kill)} 个进程，清空 {removed_pending} 项待评审）"

    def cancel(self):
        procs = []
        with self._cond:
            if self.running:
                self.cancel_flag = True
                procs = list(self.active_procs)
                if procs:
                    self._log_locked("info", f"正在终止 {len(procs)} 个运行中的裁判进程及其残留后代...")
                else:
                    self._log_locked("info", "已请求停止 AI 评审团...")
                self._cond.notify_all()
        if procs:
            for p in procs:
                rb.kill_process_tree(p)

    def start(
        self,
        judges: list[dict],
        targets: list[dict],
        overwrite: bool = False,
        skip_self: bool = False,
        parallel_judges: bool = True,
        per_judge_concurrency: int = 1,
        exclude_keys: list[str] | None = None,
        ordered_keys: list[str] | None = None,
    ) -> tuple[bool, str]:
        if not judges:
            return False, "请至少勾选 1 个裁判模型。"

        cli_presets = {pr["name"]: pr for pr in rb.discover_cli_presets(PRESETS_DIR)}
        cfg = rb.load_models_config()
        api_models = {
            m.get("name"): m
            for m in (cfg.get("models") or [])
            if (m.get("provider") or "openai").lower() != "cli"
        }

        resolved_judges: list[tuple[str, dict]] = []
        seen_j: set[tuple[str, str]] = set()
        for j in judges:
            jm = (j.get("mode") or "cli").lower().strip()
            jname = (j.get("model") or "").strip()
            if not jname or (jm, jname) in seen_j:
                continue
            seen_j.add((jm, jname))
            if jm == "cli":
                if jname not in cli_presets:
                    return False, f"未找到本机 CLI 裁判: {jname}"
                resolved_judges.append(("cli", cli_presets[jname]))
            else:
                if not cfg.get("exists") or jname not in api_models:
                    return False, f"未找到云端 API 裁判: {jname}"
                resolved_judges.append(("api", api_models[jname]))

        if not resolved_judges:
            return False, "请至少勾选 1 个有效裁判模型。"

        prompts = rb.load_prompt_files(PROMPTS_DIR)
        _, readme_meta = parse_readme_metadata()
        for p in prompts:
            p.update(readme_meta.get(p["id"]) or {})
        prompt_map = {p["id"]: p for p in prompts}

        _, results_by_prompt = scan_results(prompts)
        scores = load_scores()

        exclude_set = {str(k).strip() for k in (exclude_keys or []) if str(k).strip()}
        order_rank = {str(k).strip(): i for i, k in enumerate(ordered_keys or []) if str(k).strip()}

        lane_queues: dict[str, list[dict]] = {}
        total_jobs = 0
        skipped = 0
        seq = 0
        for t in targets:
            pid = str(t.get("prompt_id") or "").strip()
            m_name = str(t.get("model") or "").strip()
            item = (results_by_prompt.get(pid) or {}).get(m_name)
            if not item or pid not in prompt_map:
                continue
            rec = (scores.get(pid) or {}).get(m_name) or {}
            existing_map = get_ai_scores_map(rec)
            p_info = prompt_map[pid]
            p_title = p_info.get("short_title") or pid
            for j_mode, j_cfg in resolved_judges:
                j_name = j_cfg["name"]
                if skip_self and j_name.lower() == m_name.lower():
                    skipped += 1
                    continue
                already = j_name in existing_map
                if already and not overwrite:
                    skipped += 1
                    continue
                key = f"{j_name}::{pid}::{m_name}"
                if key in exclude_set:
                    skipped += 1
                    continue
                seq += 1
                lane_queues.setdefault(j_name, []).append(
                    {
                        "key": key,
                        "lane": j_name,
                        "prompt_id": pid,
                        "target_model": m_name,
                        "title": p_title,
                        "label": f"#{pid} {m_name}",
                        "tag": f"#{pid} {m_name} ← {j_name}",
                        "cur_label": f"#{pid} {m_name}",
                        "reason": "overwrite" if already else "missing",
                        "job": (pid, m_name, item, p_info, j_mode, j_cfg),
                        "_orig": seq,
                    }
                )
                total_jobs += 1

        if order_rank:
            for lst in lane_queues.values():
                lst.sort(key=lambda x: (order_rank.get(x["key"], 10**9), x["_orig"]))

        per_conc = max(1, min(4, int(per_judge_concurrency or 1)))
        judge_label = ", ".join(jc["name"] for _, jc in resolved_judges)

        with self._cond:
            if self.running:
                if self.cancel_flag:
                    return False, "正在停止当前 AI 打分任务，请稍候 1~2 秒后再追加。"
                existing_keys = set(self.active_keys) | {it["key"] for q in self.lane_queues.values() for it in q}
                added = 0
                dup_count = 0
                added_lanes = []
                for ln, lst in lane_queues.items():
                    new_entries = []
                    for it in lst:
                        if it["key"] in existing_keys:
                            dup_count += 1
                            continue
                        existing_keys.add(it["key"])
                        new_entries.append(it)
                    if not new_entries:
                        continue
                    if ln not in self.lanes:
                        self.lanes[ln] = {"name": ln, "total": 0, "done": 0, "ok": 0, "fail": 0, "current": []}
                    self.lane_queues.setdefault(ln, []).extend(new_entries)
                    self.lanes[ln]["total"] += len(new_entries)
                    self.total += len(new_entries)
                    added += len(new_entries)
                    added_lanes.append(ln)
                if added == 0:
                    return False, "所选评审项均已在队列中、正在评审或已完成（如需重评请勾选“覆盖已有评分”）"
                self.judge_name = ", ".join(self.lanes.keys())
                if len(self.lanes) > 1:
                    self.mode = "multi"
                self.parallel_models = bool(parallel_judges)
                self.per_model_concurrency = per_conc
                dup_hint = f"（忽略重复 {dup_count} 项）" if dup_count else ""
                self._log_locked("info", f"动态追加 {added} 项 AI 评审任务（涉及 {len(added_lanes)} 位裁判）{dup_hint}")
                self._cond.notify_all()
                return True, f"已动态追加 {added} 项评审任务到队列{dup_hint}"

            lanes_init = {
                j_name: {"name": j_name, "total": len(lst), "done": 0, "ok": 0, "fail": 0, "current": []}
                for j_name, lst in lane_queues.items()
            }
            self.running = True
            self.mode = "multi" if len(resolved_judges) > 1 else resolved_judges[0][0]
            self.judge_name = judge_label
            self.cancel_flag = False
            self.total = total_jobs
            self.done = 0
            self.ok = 0
            self.fail = 0
            self.skipped = skipped
            self.started_at = datetime.now().strftime("%H:%M:%S")
            self.finished_at = ""
            self.active_jobs = []
            self.active_keys = set()
            self.lanes = lanes_init
            self.lane_queues = lane_queues
            self.lane_active_workers = {}
            self.lane_gen = {}
            self.lane_procs = {}
            self.parallel_models = bool(parallel_judges)
            self.max_parallel_models = 8
            self.per_model_concurrency = per_conc
            self.active_procs = set()
            self.logs = []

            if not total_jobs:
                self.running = False
                self.finished_at = datetime.now().strftime("%H:%M:%S")
                self._log_locked(
                    "info",
                    f"选中目标与裁判组合均已评审、避嫌跳过或移出列表（跳过 {skipped} 项），如需重评请勾选“覆盖已有评分”。",
                )
                return True, "全部已跳过"

            lane_names = list(lane_queues.keys())
            par_desc = f"{len(lane_names)} 位裁判并发" if (parallel_judges and len(lane_names) > 1) else "逐裁判顺序"
            self._log_locked("info", f"启动 AI 评审团（{par_desc}，单裁判并发 {per_conc}）：待评 {total_jobs} 项，跳过 {skipped} 项")

        def _worker(_lane, entry):
            pid, m_name, item, p_info, j_mode, j_cfg = entry["job"]
            run_gen = entry.get("_gen", 0)
            return self._judge_one(pid, m_name, item, p_info, j_mode, j_cfg, run_gen=run_gen)

        def _on_done(lane_name, entry, res, exc):
            pid, m_name, _, _, _, j_cfg = entry["job"]
            if exc is not None:
                status, detail = "err", f"#{pid} {m_name} [裁判:{j_cfg['name']}] 评审异常: {exc}"
            else:
                status, detail = res
            with self.lock:
                if entry["tag"] in self.active_jobs:
                    self.active_jobs.remove(entry["tag"])
                lane = self.lanes.get(lane_name)
                if lane and entry["cur_label"] in lane["current"]:
                    lane["current"].remove(entry["cur_label"])
                self.done += 1
                if lane:
                    lane["done"] += 1
                if status == "ok":
                    self.ok += 1
                    if lane:
                        lane["ok"] += 1
                elif status == "cancelled":
                    self.skipped += 1
                else:
                    self.fail += 1
                    if lane:
                        lane["fail"] += 1
                self._log_locked("ok" if status == "ok" else ("info" if status == "cancelled" else "err"), detail)

        def _bg():
            _run_dynamic_dispatcher(
                self,
                _worker,
                on_done=_on_done,
                finish_summary_fn=lambda: f"AI 评审团打分结束：成功 {self.ok}，失败 {self.fail}，跳过 {self.skipped}",
            )

        threading.Thread(target=_bg, daemon=True).start()
        return True, f"已启动 {total_jobs} 项评审任务（{par_desc}）"

    def append(self, *args, **kwargs) -> tuple[bool, str]:
        return self.start(*args, **kwargs)

    def _judge_one(self, pid: str, m_name: str, item: dict, prompt_info: dict, judge_mode: str, judge_cfg: dict, run_gen: int = 0):
        j_name = judge_cfg["name"]
        tag = f"#{pid} {m_name} ← {j_name}"
        with self.lock:
            if self.cancel_flag or self.lane_gen.get(j_name, 0) != run_gen:
                return "cancelled", f"{tag} 已取消"
        self._log("info", f"正在评审 {tag} ({item['file']})...")

        holder = {"proc": None}

        def _reg(proc):
            kill_now = False
            with self.lock:
                old = holder["proc"]
                if old is not None:
                    self.active_procs.discard(old)
                    lp = self.lane_procs.get(j_name)
                    if lp:
                        lp.pop(old, None)
                holder["proc"] = proc
                if proc is not None:
                    self.active_procs.add(proc)
                    self.lane_procs.setdefault(j_name, {})[proc] = run_gen
                    if self.cancel_flag or self.lane_gen.get(j_name, 0) != run_gen:
                        kill_now = True
            if kill_now and proc is not None:
                rb.kill_process_tree(proc)

        try:
            art_path, proj_dir = resolve_result_disk_path(item)
            ai_res = aj.evaluate_artifact(
                prompt_info,
                m_name,
                art_path,
                proj_dir,
                judge_mode,
                judge_cfg,
                register_proc=_reg,
            )
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(j_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已终止"
            updated_rec = save_ai_score(pid, m_name, ai_res)
            agg = updated_rec.get("ai_score") or ai_res
            dims = ai_res.get("dimensions") or {}
            dim_s = f"完{dims.get('completeness','-')} 功{dims.get('functionality','-')} 美{dims.get('aesthetics','-')} 码{dims.get('code_quality','-')}"
            agg_s = f" | 团均 {agg['rating']}" if agg.get("judge_count", 1) > 1 else ""
            return "ok", f"★{ai_res['rating']} | {tag} ({dim_s}{agg_s}, {ai_res['judge_elapsed']}s) -> {ai_res['comment'][:70]}"
        except Exception as exc:
            with self.lock:
                if self.cancel_flag or self.lane_gen.get(j_name, 0) != run_gen:
                    return "cancelled", f"{tag} 已终止"
            return "err", f"{tag} 评审失败: {exc}"
        finally:
            _reg(None)


JUDGE_MANAGER = JudgeManager()


def parse_readme_metadata() -> tuple[list[str], dict]:
    """解析 README.md 或 READMEtxt 中的分类目录、难度、简介、经典原版短句、高分/翻车看点。"""
    rpath = find_readme_path()
    if not rpath:
        return [], {}

    text = open(rpath, encoding="utf-8", errors="replace").read().replace("\r\n", "\n")
    categories = []
    table_meta = {}

    current_cat = "未分类"
    for line in text.split("\n"):
        m_cat = re.match(r"^### ([零一二三四五六七八九十百千万]+、.+?)(?:（\d+\s*篇）)?\s*$", line)
        if m_cat:
            current_cat = m_cat.group(1).strip()
            if current_cat not in categories:
                categories.append(current_cat)
            continue
        m_row = re.match(r"^\| (\d+) \| (.+?) \| (.+?) \| (.+?) \| \[.+?\]\(\./(.+?)\) \|", line)
        if m_row:
            pid = m_row.group(1).strip()
            raw_name = re.sub(r"\*\*(.+?)\*\*", r"\1", m_row.group(2).strip())
            table_meta[pid] = {
                "category": current_cat,
                "display_name": raw_name,
                "core": m_row.group(3).strip(),
                "difficulty": m_row.group(4).strip(),
            }

    detail_chunks = re.split(r'(?m)^<a id="detail-(\d+)"></a>\n', text)
    for i in range(1, len(detail_chunks), 2):
        pid = detail_chunks[i]
        body = re.sub(r"\n+---\s*$", "", detail_chunks[i + 1].strip()).strip()
        info = table_meta.setdefault(pid, {"category": "未分类", "display_name": pid, "core": "", "difficulty": ""})

        m_h3 = re.match(r"^### \d+\.\s+(.+?)\s+—\s+\[", body)
        if m_h3:
            info["full_title"] = m_h3.group(1).strip()

        sub_parts = re.split(r"(?m)^#### ", body)
        meta_block = sub_parts[0]
        m_origin = re.search(r"- \*\*出处 / 起源\*\*：(.+)", meta_block)
        m_out = re.search(r"- \*\*输出形态\*\*：(.+)", meta_block)
        if m_origin:
            info["origin"] = m_origin.group(1).strip()
        if m_out:
            info["output_type"] = m_out.group(1).strip()

        for sp in sub_parts[1:]:
            nl = sp.find("\n")
            sh = sp[:nl].strip() if nl != -1 else sp.strip()
            sb = sp[nl + 1 :].strip() if nl != -1 else ""
            if sh == "背景简介":
                info["background"] = sb
            elif sh.startswith("经典原版短句"):
                m_c = re.search(r"```[a-zA-Z]*\n([\s\S]*?)\n```", sb)
                info["original_short"] = m_c.group(1).strip() if m_c else sb
            elif sh == "使用说明":
                info["usage_notes"] = sb
            elif sh.startswith("评测看点"):
                info["evaluation"] = sb
                high_m = re.search(r"\*\*高分表现\*\*\n([\s\S]*?)(?=\n\*\*常见翻车点\*\*|$)", sb)
                fail_m = re.search(r"\*\*常见翻车点\*\*\n([\s\S]*)$", sb)
                info["good_points"] = _extract_bullets(high_m.group(1)) if high_m else []
                info["fail_points"] = _extract_bullets(fail_m.group(1)) if fail_m else []
            elif sh.startswith("延伸玩法"):
                info["extensions"] = sb

    return categories, table_meta


def _extract_bullets(block: str) -> list[str]:
    return [line.strip()[2:].strip() for line in block.splitlines() if line.strip().startswith("- ")]


def _discover_project_entries(proj_dir: str) -> list[str]:
    """在一个模型项目文件夹中按优先级发现全部可预览的 HTML / SVG 入口文件（返回相对路径）。"""
    found: list[str] = []
    seen: set[str] = set()

    def add(rel: str):
        norm = rel.replace("\\", "/")
        if norm not in seen:
            seen.add(norm)
            found.append(norm)

    # 1. 根目录 HTML（index.html 最优先）
    top_files = sorted(
        f for f in os.listdir(proj_dir) if os.path.isfile(os.path.join(proj_dir, f))
    )
    for name in ("index.html", "index.htm"):
        if name in top_files:
            add(name)
    for f in top_files:
        if f.lower().endswith((".html", ".htm")):
            add(f)

    # 2. 常见静态输出子目录的 HTML
    for sub in PROJECT_SUBDIRS:
        sub_path = os.path.join(proj_dir, sub)
        if not os.path.isdir(sub_path):
            continue
        sub_files = sorted(f for f in os.listdir(sub_path) if os.path.isfile(os.path.join(sub_path, f)))
        for name in ("index.html", "index.htm"):
            if name in sub_files:
                add(f"{sub}/{name}")
        for f in sub_files:
            if f.lower().endswith((".html", ".htm")):
                add(f"{sub}/{f}")

    # 3. 根目录与子目录的 SVG 作品（如汉语新解卡片）
    for f in top_files:
        if f.lower().endswith(".svg"):
            add(f)
    for sub in PROJECT_SUBDIRS:
        sub_path = os.path.join(proj_dir, sub)
        if not os.path.isdir(sub_path):
            continue
        for f in sorted(os.listdir(sub_path)):
            if os.path.isfile(os.path.join(sub_path, f)) and f.lower().endswith(".svg"):
                add(f"{sub}/{f}")

    return found


def _build_project_url(dirname: str, rel_file: str, wrap_svg: bool = True) -> str:
    encoded_dir = urllib.parse.quote(dirname)
    encoded_rel = "/".join(urllib.parse.quote(seg) for seg in rel_file.split("/"))
    url = f"/project/{encoded_dir}/{encoded_rel}"
    if wrap_svg and rel_file.lower().endswith(".svg"):
        url += "?wrap=1"
    return url


def scan_results(prompts: list[dict]) -> tuple[list[str], dict]:
    """同时扫描 results/<model>/ 与 workspaces/<model>-<id>-<title>/ 两类结果目录。"""
    model_set: set[str] = set()
    results_by_prompt: dict[str, dict] = {}

    # 1. 扫描 workspaces/ 下的 Agent 项目目录（如 agy-gemini-4-neon-01-鹈鹕骑自行车）
    prompt_suffixes = [(p["id"], f"-{p['id']}-{p['short_title']}") for p in prompts]
    prompt_ids = {p["id"] for p in prompts}

    for entry in (sorted(os.listdir(WORKSPACES_DIR)) if os.path.isdir(WORKSPACES_DIR) else []):
        full_dir = os.path.join(WORKSPACES_DIR, entry)
        if not os.path.isdir(full_dir) or entry.startswith(".") or entry in SKIP_DIRS:
            continue

        matched_pid = None
        model_name = None
        for pid, suffix in prompt_suffixes:
            if entry.endswith(suffix) and len(entry) > len(suffix):
                matched_pid = pid
                model_name = entry[: -len(suffix)]
                break

        # 宽松兜底：匹配 <model>-<2~3位题号>-<任意名>
        if not matched_pid:
            m_loose = re.match(r"^(.+?)-(\d{2,3})-(.+)$", entry)
            if m_loose and m_loose.group(2) in prompt_ids:
                model_name = m_loose.group(1)
                matched_pid = m_loose.group(2)

        if not matched_pid or not model_name:
            continue

        entries = _discover_project_entries(full_dir)
        if not entries:
            continue

        primary = entries[0]
        primary_path = os.path.join(full_dir, *primary.split("/"))
        st = os.stat(primary_path)
        ext = "svg" if primary.lower().endswith(".svg") else "html"
        model_set.add(model_name)
        timing = rb.get_project_timing(full_dir)

        alt_files = [
            {
                "file": rel,
                "ext": "svg" if rel.lower().endswith(".svg") else "html",
                "preview_url": _build_project_url(entry, rel, wrap_svg=True),
                "raw_url": _build_project_url(entry, rel, wrap_svg=False),
            }
            for rel in entries
        ]

        results_by_prompt.setdefault(matched_pid, {})[model_name] = {
            "model": model_name,
            "prompt_id": matched_pid,
            "file": primary,
            "project_dir": entry,
            "ext": ext,
            "bytes": st.st_size,
            "updated_at": timing.get("finished_at") or datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
            "started_at": timing.get("started_at") or "",
            "finished_at": timing.get("finished_at") or "",
            "elapsed": timing.get("elapsed"),
            "elapsed_estimated": timing.get("elapsed_estimated", False),
            "usage": None,
            "model_id": None,
            "source": "project",
            "deletable": False,
            "preview_url": _build_project_url(entry, primary, wrap_svg=True),
            "raw_url": _build_project_url(entry, primary, wrap_svg=False),
            "alt_files": alt_files if len(alt_files) > 1 else [],
        }

    # 2. 扫描 results/<model>/<id>.(html|svg)
    if os.path.isdir(RESULTS_DIR):
        for entry in sorted(os.listdir(RESULTS_DIR)):
            full_dir = os.path.join(RESULTS_DIR, entry)
            if not os.path.isdir(full_dir) or entry.startswith("."):
                continue
            model_name = entry

            for fname in sorted(os.listdir(full_dir)):
                fpath = os.path.join(full_dir, fname)
                if not os.path.isfile(fpath):
                    continue
                m = re.match(r"^(\d+)(?:[-_].+)?\.(html|htm|svg)$", fname, re.I)
                if not m:
                    continue
                pid = m.group(1).zfill(2) if len(m.group(1)) == 1 else m.group(1)
                ext = "svg" if m.group(2).lower() == "svg" else "html"
                model_set.add(model_name)

                meta_path = os.path.join(full_dir, f"{pid}.meta.json")
                meta = {}
                if os.path.exists(meta_path):
                    try:
                        meta = json.load(open(meta_path, encoding="utf-8"))
                    except Exception:
                        meta = {}

                st = os.stat(fpath)
                item = {
                    "model": model_name,
                    "prompt_id": pid,
                    "file": fname,
                    "project_dir": None,
                    "ext": ext,
                    "bytes": st.st_size,
                    "updated_at": meta.get("updated_at") or datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
                    "started_at": meta.get("started_at") or "",
                    "finished_at": meta.get("finished_at") or meta.get("updated_at") or datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
                    "elapsed": meta.get("elapsed"),
                    "elapsed_estimated": False,
                    "usage": meta.get("usage"),
                    "model_id": meta.get("model_id"),
                    "source": meta.get("source") or "file",
                    "deletable": True,
                    "preview_url": f"/preview/{urllib.parse.quote(model_name)}/{urllib.parse.quote(fname)}"
                    + ("?wrap=1" if ext == "svg" else ""),
                    "raw_url": f"/preview/{urllib.parse.quote(model_name)}/{urllib.parse.quote(fname)}",
                    "alt_files": [],
                }
                bucket = results_by_prompt.setdefault(pid, {})
                if model_name not in bucket or ext == "html":
                    bucket[model_name] = item

    return sorted(model_set), results_by_prompt


def resolve_result_disk_path(item: dict) -> tuple[str, str | None]:
    """返回结果项对应的真实磁盘文件路径与项目目录（若有）。"""
    if item.get("project_dir"):
        proj_dir = os.path.realpath(os.path.join(WORKSPACES_DIR, item["project_dir"]))
        fpath = os.path.realpath(os.path.join(proj_dir, *item["file"].split("/")))
        return fpath, proj_dir
    model_dir = os.path.realpath(os.path.join(RESULTS_DIR, rb.sanitize_segment(item["model"])))
    fpath = os.path.realpath(os.path.join(model_dir, rb.sanitize_segment(item["file"])))
    return fpath, None


def _write_scores_atomic(scores: dict):
    tmp_path = SCORES_PATH + ".tmp"
    with open(tmp_path, "w", encoding="utf-8", newline="\n") as fp:
        json.dump(scores, fp, ensure_ascii=False, indent=2)
    os.replace(tmp_path, SCORES_PATH)


def load_scores() -> dict:
    with SCORES_LOCK:
        if not os.path.exists(SCORES_PATH):
            return {}
        try:
            return json.load(open(SCORES_PATH, encoding="utf-8"))
        except Exception:
            return {}


def save_score(prompt_id: str, model_name: str, rating: int, tags: list[str], comment: str) -> dict:
    with SCORES_LOCK:
        scores = {}
        if os.path.exists(SCORES_PATH):
            try:
                scores = json.load(open(SCORES_PATH, encoding="utf-8"))
            except Exception:
                scores = {}
        bucket = scores.setdefault(prompt_id, {})
        existing = bucket.get(model_name) or {}
        record = {
            **existing,
            "rating": max(0, min(5, int(rating or 0))),
            "tags": [str(t).strip() for t in (tags or []) if str(t).strip()][:12],
            "comment": str(comment or "").strip()[:1000],
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        }
        bucket[model_name] = record
        _write_scores_atomic(scores)
        return record


def get_ai_scores_map(rec: dict) -> dict:
    """兼容旧版单 ai_score 与新版多裁判 ai_scores，统一返回 {judge_model: score_obj}。"""
    if not isinstance(rec, dict):
        return {}
    if isinstance(rec.get("ai_scores"), dict) and rec["ai_scores"]:
        return dict(rec["ai_scores"])
    legacy = rec.get("ai_score")
    if isinstance(legacy, dict) and legacy.get("rating"):
        jm = legacy.get("judge_model") or "AI"
        return {jm: dict(legacy)}
    return {}


def save_ai_score(prompt_id: str, model_name: str, ai_score: dict) -> dict:
    """保存某位裁判的 AI 自动评分到 ai_scores[judge_model]，自动重新聚合 ai_score 均分，同时保留原有人工评分。"""
    with SCORES_LOCK:
        scores = {}
        if os.path.exists(SCORES_PATH):
            try:
                scores = json.load(open(SCORES_PATH, encoding="utf-8"))
            except Exception:
                scores = {}
        bucket = scores.setdefault(prompt_id, {})
        existing = bucket.get(model_name) or {"rating": 0, "tags": [], "comment": ""}
        ai_map = get_ai_scores_map(existing)
        j_name = ai_score.get("judge_model") or "AI"
        ai_map[j_name] = ai_score
        existing["ai_scores"] = ai_map
        existing["ai_score"] = aj.aggregate_ai_scores(ai_map)
        bucket[model_name] = existing
        _write_scores_atomic(scores)
        return existing


def delete_ai_score(prompt_id: str, model_name: str, judge_name: str = "") -> dict | None:
    """删除某位裁判（或全部裁判）的 AI 评分，重新计算聚合分，不动人工评分。"""
    with SCORES_LOCK:
        if not os.path.exists(SCORES_PATH):
            return None
        scores = json.load(open(SCORES_PATH, encoding="utf-8"))
        rec = (scores.get(prompt_id) or {}).get(model_name)
        if not rec:
            return None
        ai_map = get_ai_scores_map(rec)
        if judge_name:
            ai_map.pop(judge_name, None)
        else:
            ai_map.clear()
        if ai_map:
            rec["ai_scores"] = ai_map
            rec["ai_score"] = aj.aggregate_ai_scores(ai_map)
        else:
            rec.pop("ai_scores", None)
            rec.pop("ai_score", None)
        _write_scores_atomic(scores)
        return rec


def adopt_ai_score(prompt_id: str, model_name: str) -> dict | None:
    """将聚合后的 AI 评审团评分一键采纳写入正式人工评分字段。"""
    with SCORES_LOCK:
        if not os.path.exists(SCORES_PATH):
            return None
        scores = json.load(open(SCORES_PATH, encoding="utf-8"))
        rec = (scores.get(prompt_id) or {}).get(model_name)
        if not rec or not rec.get("ai_score"):
            return None
        ai = rec["ai_score"]
        rec["rating"] = int(ai.get("rating_rounded") or round(float(ai.get("rating") or 0)))
        rec["tags"] = list(ai.get("tags") or [])
        rec["comment"] = str(ai.get("comment") or "")
        rec["updated_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        _write_scores_atomic(scores)
        return rec


def get_sanitized_models_config() -> tuple[bool, list[dict]]:
    cfg = rb.load_models_config()
    out = []
    for m in cfg.get("models") or []:
        if (m.get("provider") or "openai").lower().strip() == "cli":
            continue
        key = rb.resolve_api_key(m)
        base_url = m.get("base_url") or ""
        is_local = "localhost" in base_url or "127.0.0.1" in base_url
        out.append(
            {
                "name": m.get("name") or "",
                "enabled": bool(m.get("enabled")),
                "provider": m.get("provider") or "openai",
                "model": m.get("model") or "",
                "base_url": base_url,
                "has_key": bool(key) or is_local,
            }
        )
    return bool(cfg.get("exists")), out


def get_cli_presets_with_progress(prompts: list[dict]) -> list[dict]:
    presets = rb.discover_cli_presets(PRESETS_DIR)
    existing_dirs = rb.list_workspace_dirs(WORKSPACES_DIR)
    total = len(prompts)
    out = []
    for pr in presets:
        done_ids = []
        inc_ids = []
        for p in prompts:
            st = rb.get_cli_job_status(pr["name"], p, WORKSPACES_DIR, existing_dirs=existing_dirs)
            if st == "done":
                done_ids.append(p["id"])
            elif st == "incomplete":
                inc_ids.append(p["id"])
        out.append(
            {
                "name": pr["name"],
                "source": pr["source"],
                "cliname": pr["cliname"],
                "model": pr["model"],
                "effort": pr.get("effort") or "",
                "command_preview": pr["command_preview"],
                "instruction": pr["instruction"],
                "available": pr["available"],
                "done_count": len(done_ids),
                "incomplete_count": len(inc_ids),
                "done_ids": done_ids,
                "incomplete_ids": inc_ids,
                "total_prompts": total,
            }
        )
    return out


def build_svg_wrapper(svg_content: str, title: str) -> str:
    safe_title = html_lib.escape(title)
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{safe_title}</title>
<style>
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0; width: 100%; height: 100%;
    background: #0f172a; color: #e2e8f0;
    font-family: system-ui, -apple-system, sans-serif;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; transition: background .2s ease;
  }}
  body.light {{ background: #f8fafc; color: #0f172a; }}
  body.checker {{
    background-color: #1e293b;
    background-image: linear-gradient(45deg, #334155 25%, transparent 25%),
      linear-gradient(-45deg, #334155 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #334155 75%),
      linear-gradient(-45deg, transparent 75%, #334155 75%);
    background-size: 20px 20px;
    background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
  }}
  .stage {{
    width: 100%; height: 100%; padding: 24px;
    display: flex; align-items: center; justify-content: center;
  }}
  .stage svg {{
    max-width: 100%; max-height: 100%; width: auto; height: auto;
    filter: drop-shadow(0 12px 28px rgba(0,0,0,.35));
  }}
  .bar {{
    position: fixed; right: 12px; bottom: 12px; display: flex; gap: 6px;
    background: rgba(15,23,42,.75); backdrop-filter: blur(8px);
    padding: 5px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12);
    font-size: 12px;
  }}
  .bar button {{
    background: transparent; color: #e2e8f0; border: 1px solid rgba(255,255,255,.18);
    border-radius: 999px; padding: 3px 9px; cursor: pointer; font-size: 11px;
  }}
  .bar button:hover {{ background: rgba(255,255,255,.14); }}
</style>
</head>
<body>
  <div class="stage">{svg_content}</div>
  <div class="bar">
    <button onclick="document.body.className=''">深色</button>
    <button onclick="document.body.className='light'">浅色</button>
    <button onclick="document.body.className='checker'">透明格</button>
  </div>
</body>
</html>"""


class ArenaHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if "/api/run-status" in (self.path or "") or "/api/judge-status" in (self.path or ""):
            return
        super().log_message(fmt, *args)

    def _send_json(self, obj, status=HTTPStatus.OK):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _send_bytes(self, data: bytes, content_type: str, status=HTTPStatus.OK):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > 25 * 1024 * 1024:
            raise ValueError("请求体超过 25MB 限制")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _serve_file_safe(self, base_dir: str, rel_parts: list[str], wrap_svg: bool, title: str):
        base_real = os.path.realpath(base_dir)
        fpath = os.path.realpath(os.path.join(base_real, *rel_parts))
        if not (fpath.startswith(base_real + os.sep) and os.path.isfile(fpath)):
            self._send_bytes(b"Not found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)
            return
        raw = open(fpath, "rb").read()
        lower = fpath.lower()
        if lower.endswith(".svg") and wrap_svg:
            wrapped = build_svg_wrapper(raw.decode("utf-8", errors="replace"), title)
            self._send_bytes(wrapped.encode("utf-8"), "text/html; charset=utf-8")
            return
        mime, _ = mimetypes.guess_type(fpath)
        if lower.endswith(".svg"):
            mime = "image/svg+xml; charset=utf-8"
        elif lower.endswith((".html", ".htm")):
            mime = "text/html; charset=utf-8"
        elif lower.endswith(".js") or lower.endswith(".mjs"):
            mime = "application/javascript; charset=utf-8"
        elif lower.endswith(".css"):
            mime = "text/css; charset=utf-8"
        elif lower.endswith(".json"):
            mime = "application/json; charset=utf-8"
        self._send_bytes(raw, mime or "application/octet-stream")

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path in ("/", "/index.html"):
            index_path = os.path.join(WEB_DIR, "index.html")
            if not os.path.exists(index_path):
                self._send_bytes(b"web/index.html not found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)
                return
            data = open(index_path, "rb").read()
            self._send_bytes(data, "text/html; charset=utf-8")
            return

        if path in ("/cursorbench", "/cursorbench.html"):
            cb_html = os.path.join(WEB_DIR, "cursorbench.html")
            if not os.path.exists(cb_html):
                self._send_bytes(b"web/cursorbench.html not found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)
                return
            data = open(cb_html, "rb").read()
            self._send_bytes(data, "text/html; charset=utf-8")
            return

        if path == "/api/cursorbench":
            data = cb.load_cursorbench(CURSORBENCH_PATH)
            if data is None:
                try:
                    data = cb.fetch_and_save_cursorbench(path=CURSORBENCH_PATH)
                except Exception as exc:
                    self._send_json({"error": f"CursorBench 数据读取与抓取失败: {exc}"}, HTTPStatus.BAD_GATEWAY)
                    return
            self._send_json(data)
            return

        if path in ("/artificialanalysis", "/artificialanalysis.html"):
            aa_html = os.path.join(WEB_DIR, "artificialanalysis.html")
            if not os.path.exists(aa_html):
                self._send_bytes(b"web/artificialanalysis.html not found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)
                return
            data = open(aa_html, "rb").read()
            self._send_bytes(data, "text/html; charset=utf-8")
            return

        if path == "/api/artificialanalysis":
            data = aa.load_artificialanalysis(ARTIFICIAL_ANALYSIS_PATH)
            if data is None:
                try:
                    data = aa.fetch_and_save_artificialanalysis(path=ARTIFICIAL_ANALYSIS_PATH)
                except Exception as exc:
                    self._send_json({"error": f"Artificial Analysis 数据读取与抓取失败: {exc}"}, HTTPStatus.BAD_GATEWAY)
                    return
            self._send_json(data)
            return

        if path.startswith("/assets/"):
            rel = path[len("/assets/") :]
            parts = [urllib.parse.unquote(p) for p in rel.split("/") if p]
            if not parts or any(
                p in (".", "..") or p.startswith(".") or "/" in p or "\\" in p or "\x00" in p
                for p in parts
            ):
                self._send_bytes(b"Forbidden asset path", "text/plain; charset=utf-8", HTTPStatus.FORBIDDEN)
                return
            self._serve_file_safe(os.path.join(WEB_DIR, "assets"), parts, False, parts[-1])
            return

        if path == "/api/data":
            prompts = rb.load_prompt_files(PROMPTS_DIR)
            categories, readme_meta = parse_readme_metadata()
            for p in prompts:
                rm = readme_meta.get(p["id"]) or {}
                p.update(
                    {
                        "category": rm.get("category") or "其他自定义",
                        "display_name": rm.get("display_name") or p["short_title"],
                        "full_title": rm.get("full_title") or p["short_title"],
                        "core": rm.get("core") or "",
                        "difficulty": rm.get("difficulty") or "",
                        "origin": rm.get("origin") or "",
                        "output_type": rm.get("output_type") or "",
                        "background": rm.get("background") or "",
                        "original_short": rm.get("original_short") or "",
                        "usage_notes": rm.get("usage_notes") or "",
                        "good_points": rm.get("good_points") or [],
                        "fail_points": rm.get("fail_points") or [],
                        "extensions": rm.get("extensions") or "",
                    }
                )
            models, results_by_prompt = scan_results(prompts)
            scores = load_scores()
            has_cfg, cfg_models = get_sanitized_models_config()
            cli_presets = get_cli_presets_with_progress(prompts)
            self._send_json(
                {
                    "prompts": prompts,
                    "categories": categories,
                    "models": models,
                    "results": results_by_prompt,
                    "scores": scores,
                    "has_models_json": has_cfg,
                    "configured_models": cfg_models,
                    "cli_presets": cli_presets,
                    "default_cli_instruction": rb.DEFAULT_CLI_INSTRUCTION,
                    "run_state": RUN_MANAGER.snapshot(),
                    "judge_state": JUDGE_MANAGER.snapshot(),
                    "root_dir": ROOT_DIR,
                    "prompts_dir": PROMPTS_DIR,
                    "presets_dir": PRESETS_DIR,
                    "workspaces_dir": WORKSPACES_DIR,
                    "results_dir": RESULTS_DIR,
                }
            )
            return

        if path == "/api/run-status":
            self._send_json(RUN_MANAGER.snapshot())
            return

        if path == "/api/judge-status":
            self._send_json(JUDGE_MANAGER.snapshot())
            return

        if path == "/api/result-source":
            model = (query.get("model") or [""])[0]
            pid = (query.get("id") or [""])[0]
            subfile = (query.get("file") or [""])[0]
            try:
                prompts = rb.load_prompt_files(PROMPTS_DIR)
                _, results_by_prompt = scan_results(prompts)
                item = (results_by_prompt.get(pid) or {}).get(model)
                if not item:
                    self._send_json({"error": "未找到对应结果文件"}, HTTPStatus.NOT_FOUND)
                    return

                rel_target = subfile or item["file"]
                if item.get("project_dir"):
                    base_dir = os.path.realpath(os.path.join(WORKSPACES_DIR, item["project_dir"]))
                    fpath = os.path.realpath(os.path.join(base_dir, *rel_target.split("/")))
                    if not (fpath.startswith(base_dir + os.sep) and os.path.isfile(fpath)):
                        self._send_json({"error": "非法文件路径"}, HTTPStatus.BAD_REQUEST)
                        return
                    editable = False
                else:
                    base_dir = os.path.realpath(os.path.join(RESULTS_DIR, rb.sanitize_segment(model)))
                    fpath = os.path.realpath(os.path.join(base_dir, rb.sanitize_segment(rel_target)))
                    if not (fpath.startswith(base_dir + os.sep) and os.path.isfile(fpath)):
                        self._send_json({"error": "未找到结果文件"}, HTTPStatus.NOT_FOUND)
                        return
                    editable = True

                code = open(fpath, encoding="utf-8", errors="replace").read()
                self._send_json(
                    {
                        "model": model,
                        "prompt_id": pid,
                        "file": rel_target,
                        "editable": editable,
                        "code": code,
                    }
                )
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return

        if path.startswith("/preview/"):
            rel = path[len("/preview/") :]
            parts = [urllib.parse.unquote(p) for p in rel.split("/") if p]
            if len(parts) != 2:
                self._send_bytes(b"Invalid preview path", "text/plain; charset=utf-8", HTTPStatus.BAD_REQUEST)
                return
            try:
                safe_model = rb.sanitize_segment(parts[0])
                safe_file = rb.sanitize_segment(parts[1])
                wrap = (query.get("wrap") or ["0"])[0] == "1"
                self._serve_file_safe(RESULTS_DIR, [safe_model, safe_file], wrap, f"{safe_model} - {safe_file}")
            except Exception as exc:
                self._send_bytes(str(exc).encode("utf-8"), "text/plain; charset=utf-8", HTTPStatus.BAD_REQUEST)
            return

        if path.startswith("/project/"):
            rel = path[len("/project/") :]
            parts = [urllib.parse.unquote(p) for p in rel.split("/") if p]
            if len(parts) < 2:
                self._send_bytes(b"Invalid project path", "text/plain; charset=utf-8", HTTPStatus.BAD_REQUEST)
                return
            proj_name = parts[0]
            if proj_name in SKIP_DIRS or proj_name.startswith(".") or ".." in parts:
                self._send_bytes(b"Forbidden project path", "text/plain; charset=utf-8", HTTPStatus.FORBIDDEN)
                return
            proj_dir = os.path.join(WORKSPACES_DIR, proj_name)
            if not os.path.isdir(proj_dir):
                self._send_bytes(b"Project not found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)
                return
            wrap = (query.get("wrap") or ["0"])[0] == "1"
            self._serve_file_safe(proj_dir, parts[1:], wrap, f"{proj_name} - {parts[-1]}")
            return

        self._send_bytes(b"Not Found", "text/plain; charset=utf-8", HTTPStatus.NOT_FOUND)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json({"error": f"JSON 解析失败: {exc}"}, HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/cursorbench/refresh":
            try:
                data = cb.fetch_and_save_cursorbench(path=CURSORBENCH_PATH)
                self._send_json({"ok": True, "data": data})
            except Exception as exc:
                self._send_json({"error": f"CursorBench 同步失败: {exc}"}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/artificialanalysis/refresh":
            try:
                data = aa.fetch_and_save_artificialanalysis(path=ARTIFICIAL_ANALYSIS_PATH)
                self._send_json({"ok": True, "data": data})
            except Exception as exc:
                self._send_json({"error": f"Artificial Analysis 同步失败: {exc}"}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/save-result":
            model = body.get("model") or ""
            pid = body.get("prompt_id") or ""
            code = body.get("code") or ""
            if not model.strip() or not str(pid).strip() or not code.strip():
                self._send_json({"error": "模型名称、题号与代码内容不能为空"}, HTTPStatus.BAD_REQUEST)
                return
            try:
                meta = rb.save_result_files(
                    model_name=model,
                    prompt_id=str(pid),
                    raw_content=code,
                    meta={"source": body.get("source") or "manual"},
                    results_dir=RESULTS_DIR,
                )
                self._send_json({"ok": True, "meta": meta})
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/score":
            model = (body.get("model") or "").strip()
            pid = str(body.get("prompt_id") or "").strip()
            if not model or not pid:
                self._send_json({"error": "缺少 model 或 prompt_id"}, HTTPStatus.BAD_REQUEST)
                return
            rec = save_score(
                prompt_id=pid,
                model_name=model,
                rating=body.get("rating") or 0,
                tags=body.get("tags") or [],
                comment=body.get("comment") or "",
            )
            self._send_json({"ok": True, "record": rec})
            return

        if path in ("/api/run-task", "/api/run-queue/append"):
            models = body.get("models") or []
            pids = body.get("prompt_ids") or []
            mode = body.get("mode") or "cli"
            overwrite = bool(body.get("overwrite"))
            retry_incomplete = body.get("retry_incomplete", True)
            parallel_models = body.get("parallel_models", True)
            max_parallel_models = int(body.get("max_parallel_models") or 0)
            per_model_concurrency = int(body.get("per_model_concurrency") or body.get("concurrency") or (1 if mode == "cli" else 2))
            instruction = body.get("instruction") or ""
            exclude_keys = body.get("exclude_keys") or []
            ordered_keys = body.get("ordered_keys") or []
            ok, msg = RUN_MANAGER.start(
                models,
                pids,
                mode=mode,
                overwrite=overwrite,
                retry_incomplete=bool(retry_incomplete),
                parallel_models=bool(parallel_models),
                max_parallel_models=max_parallel_models,
                per_model_concurrency=per_model_concurrency,
                instruction=instruction,
                exclude_keys=exclude_keys,
                ordered_keys=ordered_keys,
            )
            self._send_json({"ok": ok, "message": msg, "run_state": RUN_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/run-cancel":
            RUN_MANAGER.cancel()
            self._send_json({"ok": True, "run_state": RUN_MANAGER.snapshot()})
            return

        if path == "/api/run-queue/stop-lane":
            ok, msg = RUN_MANAGER.stop_lane(body.get("lane") or "")
            self._send_json({"ok": ok, "message": msg, "run_state": RUN_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/run-queue/remove":
            ok, msg = RUN_MANAGER.remove_pending(body.get("key") or "")
            self._send_json({"ok": ok, "message": msg, "run_state": RUN_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/run-queue/prioritize":
            ok, msg = RUN_MANAGER.prioritize_pending(body.get("key") or "")
            self._send_json({"ok": ok, "message": msg, "run_state": RUN_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/run-queue/clear":
            ok, msg = RUN_MANAGER.clear_pending(body.get("lane") or "")
            self._send_json({"ok": ok, "message": msg, "run_state": RUN_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path in ("/api/ai-judge", "/api/judge-queue/append"):
            judges = body.get("judges")
            if not judges and body.get("judge_model"):
                judges = [{"mode": body.get("judge_mode") or "cli", "model": body.get("judge_model")}]
            targets = body.get("targets") or []
            overwrite = bool(body.get("overwrite"))
            skip_self = bool(body.get("skip_self"))
            parallel_judges = body.get("parallel_judges", True)
            per_judge_concurrency = int(body.get("per_judge_concurrency") or body.get("concurrency") or 1)
            exclude_keys = body.get("exclude_keys") or []
            ordered_keys = body.get("ordered_keys") or []
            ok, msg = JUDGE_MANAGER.start(
                judges=judges or [],
                targets=targets,
                overwrite=overwrite,
                skip_self=skip_self,
                parallel_judges=bool(parallel_judges),
                per_judge_concurrency=per_judge_concurrency,
                exclude_keys=exclude_keys,
                ordered_keys=ordered_keys,
            )
            self._send_json(
                {"ok": ok, "message": msg, "judge_state": JUDGE_MANAGER.snapshot()},
                HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST,
            )
            return

        if path == "/api/judge-cancel":
            JUDGE_MANAGER.cancel()
            self._send_json({"ok": True, "judge_state": JUDGE_MANAGER.snapshot()})
            return

        if path == "/api/judge-queue/stop-lane":
            ok, msg = JUDGE_MANAGER.stop_lane(body.get("lane") or "")
            self._send_json({"ok": ok, "message": msg, "judge_state": JUDGE_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/judge-queue/remove":
            ok, msg = JUDGE_MANAGER.remove_pending(body.get("key") or "")
            self._send_json({"ok": ok, "message": msg, "judge_state": JUDGE_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/judge-queue/prioritize":
            ok, msg = JUDGE_MANAGER.prioritize_pending(body.get("key") or "")
            self._send_json({"ok": ok, "message": msg, "judge_state": JUDGE_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/judge-queue/clear":
            ok, msg = JUDGE_MANAGER.clear_pending(body.get("lane") or "")
            self._send_json({"ok": ok, "message": msg, "judge_state": JUDGE_MANAGER.snapshot()}, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/adopt-ai-score":
            model = (body.get("model") or "").strip()
            pid = str(body.get("prompt_id") or "").strip()
            rec = adopt_ai_score(pid, model)
            if not rec:
                self._send_json({"error": "未找到可采纳的 AI 评分"}, HTTPStatus.NOT_FOUND)
                return
            self._send_json({"ok": True, "record": rec})
            return

        self._send_json({"error": "Unknown endpoint"}, HTTPStatus.NOT_FOUND)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        if parsed.path == "/api/ai-score":
            model = (query.get("model") or [""])[0]
            pid = (query.get("id") or [""])[0]
            judge = (query.get("judge") or [""])[0]
            rec = delete_ai_score(pid, model, judge)
            self._send_json({"ok": True, "record": rec})
            return

        if parsed.path == "/api/result":
            model = (query.get("model") or [""])[0]
            pid = (query.get("id") or [""])[0]
            try:
                safe_model = rb.sanitize_segment(model)
                safe_id = re.sub(r"[^0-9a-zA-Z_-]", "", pid)
                model_dir = os.path.join(RESULTS_DIR, safe_model)
                removed = []
                if os.path.isdir(model_dir):
                    for fname in list(os.listdir(model_dir)):
                        m = re.match(r"^(\d+)(?:[-_].+)?\.(html|htm|svg)$", fname, re.I)
                        if (m and (m.group(1).zfill(2) == safe_id or m.group(1) == safe_id)) or fname == f"{safe_id}.meta.json":
                            os.remove(os.path.join(model_dir, fname))
                            removed.append(fname)
                self._send_json({"ok": True, "removed": removed})
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return
        self._send_json({"error": "Unknown endpoint"}, HTTPStatus.NOT_FOUND)


def main():
    parser = argparse.ArgumentParser(description="大模型提示词统一评测展示台")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认 127.0.0.1）")
    parser.add_argument("--port", type=int, default=8765, help="监听端口（默认 8765）")
    parser.add_argument("--no-browser", action="store_true", help="启动时不自动打开浏览器")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), ArenaHandler)
    url = f"http://{args.host}:{args.port}"
    print("=" * 60)
    print(f"  大模型“做东西”统一评测展示台已启动")
    print(f"  访问地址: {url}")
    print(f"  提示词目录: {PROMPTS_DIR}")
    print(f"  预设目录:   {PRESETS_DIR}")
    print(f"  工作区目录: {WORKSPACES_DIR}")
    print(f"  结果目录:   {RESULTS_DIR}")
    print("  按 Ctrl+C 停止服务")
    print("=" * 60)

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭展示台服务...")
        server.server_close()


if __name__ == "__main__":
    main()
