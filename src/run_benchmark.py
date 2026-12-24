#!/usr/bin/env python3
"""
多模型提示词自动批量运行脚本（纯 Python 3 标准库，零外部依赖）

同时支持两种运行模式：
  1. 本机现有 CLI 模式（免 API Key）：自动解析 presets/*.bat（如 agy / agent / doubao）
     或 config/models.json 中 provider="cli" 的配置，按 workspaces/<cli>-<model>-<题号>-<题目>/docs/plan.md 执行
  2. 云端 API 模式：读取 config/models.json 调用 OpenAI / Anthropic 兼容接口并提取 HTML/SVG 到 results/

用法示例:
  # 查看自动发现的本机 CLI 预设列表
  python src/run_benchmark.py --cli --list

  # 使用现有本机 CLI 跑指定模型与指定题目
  python src/run_benchmark.py --cli --models agent-composer-2.5,agy-gemini-helium --prompts 01,05,10

  # 自动补跑那些已创建目录但还没产出 HTML/SVG 的残缺任务
  python src/run_benchmark.py --cli --models agy-gemini-4-neon --prompts all --retry-incomplete

  # 使用云端 API 批跑（需先复制 config/models.example.json 为 config/models.json）
  python src/run_benchmark.py --models DeepSeek-V3,Claude-Sonnet --prompts 01,05,10
"""

import argparse
import concurrent.futures
import glob
import json
import os
import re
import shutil
import signal
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime

from paths import (
    MODELS_CONFIG_PATH as DEFAULT_CONFIG_PATH,
    MODELS_EXAMPLE_PATH as EXAMPLE_CONFIG_PATH,
    PRESETS_DIR,
    PROMPTS_DIR,
    RESULTS_DIR,
    WORKSPACES_DIR,
)

DEFAULT_SYSTEM_PROMPT = (
    "你是一位顶级的创意前端工程师、图形学与物理仿真专家。"
    "请严格按照用户要求，直接输出完整、零省略、无占位符、可独立运行的单文件 HTML（或 SVG）代码，"
    "将完整代码放入单个 ```html（或 ```svg）代码块中。"
)

CLI_WORKSPACE_ISOLATION_RULE = (
    "所有代码、测试截图、日志与临时文件仅限写入当前项目目录内（临时产物放 .tmp/ 或 artifacts/），严禁写入上级目录或仓库根目录。"
)

DEFAULT_CLI_TIMEOUT = 7200  # 2 小时

DEFAULT_CLI_INSTRUCTION = (
    "请严格按 docs/plan.md 分阶段实现，每完成一个阶段先跑测试验证通过再进入下一阶段，独立模块可用 subagent 并行；"
    + CLI_WORKSPACE_ISOLATION_RULE
)

PROJECT_SUBDIRS = ("output", "dist", "build", "public", "out", "examples", "web", "app", "src")


def sanitize_segment(name: str) -> str:
    """将模型名清洗为安全的目录名，防止路径遍历。"""
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", (name or "").strip())
    cleaned = cleaned.strip(". ")
    if not cleaned or cleaned in (".", ".."):
        raise ValueError(f"无效的模型名称: {name!r}")
    return cleaned


def load_prompt_files(prompts_dir: str = PROMPTS_DIR) -> list[dict]:
    """扫描 prompts/ 目录所有编号提示词 .md 文件（排除 README.md）。"""
    items = []
    for path in sorted(glob.glob(os.path.join(prompts_dir, "*.md"))):
        fname = os.path.basename(path)
        if fname.lower() == "readme.md":
            continue
        m = re.match(r"^(\d+)-(.+)\.md$", fname)
        if not m:
            continue
        pid = m.group(1)
        short_title = m.group(2)
        with open(path, encoding="utf-8") as fp:
            content = fp.read().strip()
        items.append(
            {
                "id": pid,
                "filename": fname,
                "short_title": short_title,
                "path": path,
                "prompt": content,
            }
        )
    items.sort(key=lambda x: int(x["id"]))
    return items


def discover_project_entries(proj_dir: str) -> list[str]:
    """在一个模型项目文件夹中按优先级发现全部可预览的 HTML / SVG 入口文件（返回相对路径）。"""
    if not os.path.isdir(proj_dir):
        return []
    found: list[str] = []
    seen: set[str] = set()

    def add(rel: str):
        norm = rel.replace("\\", "/")
        if norm not in seen:
            seen.add(norm)
            found.append(norm)

    top_files = sorted(f for f in os.listdir(proj_dir) if os.path.isfile(os.path.join(proj_dir, f)))
    for name in ("index.html", "index.htm"):
        if name in top_files:
            add(name)
    for f in top_files:
        if f.lower().endswith((".html", ".htm")):
            add(f)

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


def discover_cli_presets(presets_dir: str = PRESETS_DIR, config_path: str = DEFAULT_CONFIG_PATH) -> list[dict]:
    """
    自动解析 presets/*.bat 批跑脚本 + config/models.json 中 provider=='cli' 的配置，
    返回统一的本机 CLI 预设列表。
    """
    presets: dict[str, dict] = {}
    which_cache: dict[str, str | None] = {}

    def _which_cached(bin_name: str) -> str | None:
        if bin_name not in which_cache:
            which_cache[bin_name] = shutil.which(bin_name)
        return which_cache[bin_name]

    # 1. 自动解析 presets/*.bat 文件
    for path in sorted(glob.glob(os.path.join(presets_dir, "*.bat"))):
        fname = os.path.basename(path)
        if "启动展示台" in fname:
            continue
        try:
            text = open(path, encoding="utf-8", errors="replace").read()
        except Exception:
            continue

        # 提取 set var=value（支持引用前面变量，如 set preset=%cliname%-%model%-%effort%）
        bat_dir = os.path.dirname(os.path.abspath(path)) + os.sep
        vars_map: dict[str, str] = {}
        for m in re.finditer(r"(?im)^\s*set\s+([a-zA-Z0-9_]+)\s*=\s*(.+?)\s*$", text):
            val = m.group(2).strip().strip('"').replace("%~dp0", bat_dir)
            for k, v in vars_map.items():
                val = re.sub(rf"(?i)%{re.escape(k)}%", lambda _, repl=v: repl, val)
            vars_map[m.group(1).lower()] = val

        cliname = vars_map.get("cliname", "").strip()
        model = vars_map.get("model", "").strip()
        if not cliname or not model:
            continue

        # 查找实际调用命令行（兼容 @cli / @call cli / @%cliname%，支持 -p/--prompt 与位置参数提示词）
        raw_cmd_line = ""
        for line in text.splitlines():
            s = line.strip().lstrip("@").strip()
            s_no_call = re.sub(r"(?i)^call\s+", "", s).strip()
            low = s_no_call.lower()
            starts_cli = (
                low.startswith(cliname.lower() + " ")
                or low.startswith("%cliname% ")
            )
            if not starts_cli:
                continue
            has_prompt = (
                bool(re.search(r'\s+(?:-p|--prompt)\s+"[^"]*"\s*$', s_no_call))
                or bool(re.search(r'\s+"[^"]+"\s*$', s_no_call))
            )
            if has_prompt:
                raw_cmd_line = s_no_call
                break

        if not raw_cmd_line:
            continue

        # 替换 %~dp0 与 %var% 变量（使用 lambda 防止路径中反斜杠被 re.sub 误转义）
        expanded = raw_cmd_line.replace("%~dp0", bat_dir)
        for k, v in vars_map.items():
            expanded = re.sub(rf"(?i)%{re.escape(k)}%", lambda _, repl=v: repl, expanded)

        # 拆出前缀参数、prompt_flag（-p / --prompt / "" 位置参数）和默认指令
        m_p = re.search(r'\s+(-p|--prompt)\s+"([^"]*)"\s*$', expanded)
        if m_p:
            prompt_flag = m_p.group(1)
            instruction = m_p.group(2)
            prefix_str = expanded[: m_p.start()].strip()
        else:
            m_pos = re.search(r'\s+"([^"]+)"\s*$', expanded)
            if m_pos:
                prompt_flag = ""
                instruction = m_pos.group(1)
                prefix_str = expanded[: m_pos.start()].strip()
            else:
                prompt_flag = "-p"
                instruction = DEFAULT_CLI_INSTRUCTION
                prefix_str = expanded.strip()

        # 解析前缀参数为 args 列表（处理引号）
        tokens = _split_windows_args(prefix_str)
        if not tokens:
            continue
        cli_bin = tokens[0]
        base_args = tokens[1:]

        preset_name = vars_map.get("preset", "").strip() or f"{cliname}-{model}"
        effort_val = vars_map.get("effort", "").strip()
        if not effort_val:
            for idx, tok in enumerate(base_args):
                if tok in ("--effort", "--reasoning-effort") and idx + 1 < len(base_args):
                    effort_val = base_args[idx + 1]
                    break
        resolved_bin = _which_cached(cli_bin)
        flag_preview = f" {prompt_flag}" if prompt_flag else ""
        preview_args = " ".join(f'"{a}"' if any(ch.isspace() for ch in a) else a for a in base_args)
        presets[preset_name] = {
            "name": preset_name,
            "source": fname,
            "provider": "cli",
            "cliname": cli_bin,
            "model": model,
            "effort": effort_val,
            "args": base_args,
            "prompt_flag": prompt_flag,
            "instruction": instruction,
            "command_preview": f'{cli_bin} {preview_args}{flag_preview} "..."'.strip(),
            "available": bool(resolved_bin),
            "resolved_bin": resolved_bin or "",
            "timeout": DEFAULT_CLI_TIMEOUT,
        }

    # 2. 合并 config/models.json 中手动配置的 provider == "cli" 项
    cfg = load_models_config(config_path)
    for m in cfg.get("models") or []:
        if (m.get("provider") or "").lower().strip() != "cli":
            continue
        cli_bin = (m.get("cliname") or m.get("command") or "").strip()
        name = (m.get("name") or "").strip()
        if not cli_bin or not name:
            continue
        base_args = [str(a) for a in (m.get("args") or [])]
        prompt_flag = m.get("prompt_flag", "-p")
        instruction = m.get("instruction") or DEFAULT_CLI_INSTRUCTION
        resolved_bin = _which_cached(cli_bin)
        preview_args = " ".join(f'"{a}"' if any(ch.isspace() for ch in a) else a for a in base_args)
        flag_preview = f" {prompt_flag}" if prompt_flag else ""
        presets[name] = {
            "name": name,
            "source": "models.json",
            "provider": "cli",
            "cliname": cli_bin,
            "model": m.get("model") or name,
            "effort": m.get("effort") or "",
            "args": base_args,
            "prompt_flag": prompt_flag,
            "instruction": instruction,
            "command_preview": f'{cli_bin} {preview_args}{flag_preview} "..."'.strip(),
            "available": bool(resolved_bin),
            "resolved_bin": resolved_bin or "",
            "timeout": int(m.get("timeout") or DEFAULT_CLI_TIMEOUT),
        }

    effort_rank = {
        "": 0,
        "off": 1,
        "none": 1,
        "minimal": 2,
        "low": 3,
        "medium": 4,
        "high": 5,
        "xhigh": 6,
        "max": 7,
    }

    def _version_desc_key(s: str):
        """将模型字符串中的版本号转为负浮点以实现同系列新版本靠前（如 6.3 > 6.2 > 6）。"""
        parts = []
        for tok in re.split(r"(\d+(?:\.\d+)?)", s):
            if not tok:
                continue
            if re.fullmatch(r"\d+(?:\.\d+)?", tok):
                parts.append((0, -float(tok), ""))
            else:
                parts.append((1, 0.0, tok))
        return tuple(parts)

    def _preset_sort_key(item: dict):
        src = (item.get("source") or "").lower()
        m_pre = re.match(r"^(\d+)-", src)
        cli_group = int(m_pre.group(1)) if m_pre else 999
        base = re.sub(r"-(?:off|none|minimal|low|medium|high|xhigh|ex|max)\.bat$", ".bat", src)
        eff = (item.get("effort") or "").lower()
        return (cli_group, (item.get("cliname") or "").lower(), _version_desc_key(base), effort_rank.get(eff, 50), src)

    return sorted(presets.values(), key=_preset_sort_key)


def _split_windows_args(cmd: str) -> list[str]:
    tokens = []
    cur = []
    in_quote = False
    for ch in cmd:
        if ch == '"':
            in_quote = not in_quote
        elif ch.isspace() and not in_quote:
            if cur:
                tokens.append("".join(cur))
                cur = []
        else:
            cur.append(ch)
    if cur:
        tokens.append("".join(cur))
    return tokens


def get_cli_project_dir(preset_name: str, prompt_item: dict, workspaces_dir: str = WORKSPACES_DIR) -> str:
    stem = os.path.splitext(prompt_item["filename"])[0]
    safe_prefix = sanitize_segment(preset_name)
    return os.path.join(workspaces_dir, f"{safe_prefix}-{stem}")


def list_workspace_dirs(workspaces_dir: str = WORKSPACES_DIR) -> set[str]:
    """一次性扫描 workspaces/ 子文件夹名集合，用于 O(1) 判断预设产物目录是否存在。"""
    if not os.path.isdir(workspaces_dir):
        return set()
    try:
        return {entry.name for entry in os.scandir(workspaces_dir) if entry.is_dir()}
    except Exception:
        return set()


def get_cli_job_status(
    preset_name: str,
    prompt_item: dict,
    workspaces_dir: str = WORKSPACES_DIR,
    existing_dirs: set[str] | None = None,
) -> str:
    """返回 'done'（已有可预览 HTML/SVG）、'incomplete'（目录已建但无入口文件）或 'missing'。"""
    stem = os.path.splitext(prompt_item["filename"])[0]
    dirname = f"{sanitize_segment(preset_name)}-{stem}"
    if existing_dirs is not None and dirname not in existing_dirs:
        return "missing"
    pdir = os.path.join(workspaces_dir, dirname)
    if existing_dirs is None and not os.path.isdir(pdir):
        return "missing"
    entries = discover_project_entries(pdir)
    return "done" if entries else "incomplete"


def get_project_timing(proj_dir: str) -> dict:
    """
    获取项目目录的耗时信息：
      1. 优先读取 cli_meta.json 中精确记录的实测耗时（elapsed_estimated=False）
      2. 若为早期 .bat 跑出的项目，基于 docs/plan.md（或目录）创建时间至最新产物修改时间估算（elapsed_estimated=True）
    """
    meta_path = os.path.join(proj_dir, "cli_meta.json")
    if os.path.isfile(meta_path):
        try:
            m = json.load(open(meta_path, encoding="utf-8"))
            if m.get("elapsed") is not None:
                return {
                    "elapsed": round(float(m["elapsed"]), 2),
                    "elapsed_estimated": bool(m.get("elapsed_estimated", False)),
                    "started_at": m.get("started_at") or "",
                    "finished_at": m.get("finished_at") or "",
                }
        except Exception:
            pass

    if not os.path.isdir(proj_dir):
        return {"elapsed": None, "elapsed_estimated": False, "started_at": "", "finished_at": ""}

    plan_path = os.path.join(proj_dir, "docs", "plan.md")
    try:
        start_ts = os.stat(plan_path).st_ctime if os.path.isfile(plan_path) else os.stat(proj_dir).st_ctime
    except Exception:
        return {"elapsed": None, "elapsed_estimated": False, "started_at": "", "finished_at": ""}

    max_mtime = 0.0
    ignore_dirs = {"__pycache__", ".pytest_cache", ".git", "node_modules", ".playwright-mcp"}
    for cur_root, dirs, files in os.walk(proj_dir):
        dirs[:] = [d for d in dirs if d not in ignore_dirs]
        for fname in files:
            if fname in ("cli_meta.json", "plan.md") or fname.endswith(".pyc"):
                continue
            try:
                mt = os.stat(os.path.join(cur_root, fname)).st_mtime
                if mt > max_mtime:
                    max_mtime = mt
            except Exception:
                pass

    if max_mtime <= start_ts:
        return {"elapsed": None, "elapsed_estimated": False, "started_at": "", "finished_at": ""}

    diff = round(max_mtime - start_ts, 1)
    # 过滤掉明显异常值（如超过 12 小时的跨天手动修改）
    if diff <= 0 or diff > 12 * 3600:
        return {"elapsed": None, "elapsed_estimated": False, "started_at": "", "finished_at": ""}

    return {
        "elapsed": diff,
        "elapsed_estimated": True,
        "started_at": datetime.fromtimestamp(start_ts).strftime("%Y-%m-%d %H:%M:%S"),
        "finished_at": datetime.fromtimestamp(max_mtime).strftime("%Y-%m-%d %H:%M:%S"),
    }


class _WinJobObject:
    """Windows Job Object 封装：确保整个子进程树（含已脱离父进程的孤儿后台服务）可被一次性彻底清理。"""

    _api_lock = threading.Lock()
    _k32 = None
    _struct_cls = None

    @classmethod
    def _ensure_api(cls):
        if cls._k32 is not None:
            return
        with cls._api_lock:
            if cls._k32 is not None:
                return
            import ctypes
            import ctypes.wintypes as wt

            class JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
                _fields_ = [
                    ("PerProcessUserTimeLimit", ctypes.c_int64),
                    ("PerJobUserTimeLimit", ctypes.c_int64),
                    ("LimitFlags", wt.DWORD),
                    ("MinimumWorkingSetSize", ctypes.c_size_t),
                    ("MaximumWorkingSetSize", ctypes.c_size_t),
                    ("ActiveProcessLimit", wt.DWORD),
                    ("Affinity", ctypes.c_size_t),
                    ("PriorityClass", wt.DWORD),
                    ("SchedulingClass", wt.DWORD),
                ]

            class IO_COUNTERS(ctypes.Structure):
                _fields_ = [
                    ("ReadOperationCount", ctypes.c_uint64),
                    ("WriteOperationCount", ctypes.c_uint64),
                    ("OtherOperationCount", ctypes.c_uint64),
                    ("ReadTransferCount", ctypes.c_uint64),
                    ("WriteTransferCount", ctypes.c_uint64),
                    ("OtherTransferCount", ctypes.c_uint64),
                ]

            class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
                _fields_ = [
                    ("BasicLimitInformation", JOBOBJECT_BASIC_LIMIT_INFORMATION),
                    ("IoInfo", IO_COUNTERS),
                    ("ProcessMemoryLimit", ctypes.c_size_t),
                    ("JobMemoryLimit", ctypes.c_size_t),
                    ("PeakProcessMemoryUsed", ctypes.c_size_t),
                    ("PeakJobMemoryUsed", ctypes.c_size_t),
                ]

            k32 = ctypes.WinDLL("kernel32", use_last_error=True)
            k32.CreateJobObjectW.argtypes = [wt.LPVOID, wt.LPCWSTR]
            k32.CreateJobObjectW.restype = wt.HANDLE
            k32.SetInformationJobObject.argtypes = [wt.HANDLE, ctypes.c_int, wt.LPVOID, wt.DWORD]
            k32.SetInformationJobObject.restype = wt.BOOL
            k32.AssignProcessToJobObject.argtypes = [wt.HANDLE, wt.HANDLE]
            k32.AssignProcessToJobObject.restype = wt.BOOL
            k32.TerminateJobObject.argtypes = [wt.HANDLE, wt.UINT]
            k32.TerminateJobObject.restype = wt.BOOL
            k32.CloseHandle.argtypes = [wt.HANDLE]
            k32.CloseHandle.restype = wt.BOOL

            cls._struct_cls = JOBOBJECT_EXTENDED_LIMIT_INFORMATION
            cls._k32 = k32

    def __init__(self):
        self._lock = threading.Lock()
        self.handle = None
        if os.name != "nt":
            return
        try:
            import ctypes

            self._ensure_api()
            h = self._k32.CreateJobObjectW(None, None)
            if not h:
                return
            info = self._struct_cls()
            # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE (0x2000): 关闭句柄或主服务退出时自动终止全部后代进程
            info.BasicLimitInformation.LimitFlags = 0x2000
            if not self._k32.SetInformationJobObject(h, 9, ctypes.byref(info), ctypes.sizeof(info)):
                self._k32.CloseHandle(h)
                return
            self.handle = h
        except Exception:
            self.handle = None

    def assign(self, proc_handle: int) -> bool:
        with self._lock:
            if not self.handle:
                return False
            try:
                return bool(self._k32.AssignProcessToJobObject(self.handle, int(proc_handle)))
            except Exception:
                return False

    def terminate(self, exit_code: int = 1) -> bool:
        with self._lock:
            if not self.handle:
                return False
            try:
                return bool(self._k32.TerminateJobObject(self.handle, exit_code))
            except Exception:
                return False

    def close(self):
        with self._lock:
            h = self.handle
            self.handle = None
        if h:
            try:
                self._k32.CloseHandle(h)
            except Exception:
                pass


class ManagedProcess:
    """受控子进程句柄：统一封装 Popen、Windows Job Object / POSIX 进程组与取消事件。"""

    def __init__(self, proc: subprocess.Popen, job: _WinJobObject | None = None):
        self.proc = proc
        self.pid = proc.pid
        self.job = job
        self.cancel_event = threading.Event()
        self._lock = threading.Lock()

    def poll(self):
        return self.proc.poll()

    def terminate_children(self):
        """清理所有仍存活的后代进程（包括主进程退出后仍持有管道的孤儿进程）。"""
        if self.job is not None:
            self.job.terminate(1)
        if os.name != "nt":
            try:
                os.killpg(self.pid, signal.SIGTERM)
            except Exception:
                pass
            time.sleep(0.15)
            try:
                os.killpg(self.pid, signal.SIGKILL)
            except Exception:
                pass

    def terminate_all(self, is_cancel: bool = True):
        """彻底终止主进程及所有后代进程（即使主进程已退出也依然清理孤儿后代）。"""
        if is_cancel:
            self.cancel_event.set()
        with self._lock:
            job_ok = self.job.terminate(1) if self.job is not None else False
            if job_ok and self.proc.poll() is None:
                try:
                    self.proc.wait(timeout=2.0)
                except subprocess.TimeoutExpired:
                    pass
            if os.name == "nt":
                if (not job_ok) or self.proc.poll() is None:
                    try:
                        subprocess.run(
                            ["taskkill", "/F", "/T", "/PID", str(self.pid)],
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            timeout=5,
                        )
                    except Exception:
                        pass
            else:
                self.terminate_children()
            if self.proc.poll() is None:
                try:
                    self.proc.kill()
                except Exception:
                    pass

    def close_job(self):
        if self.job is not None:
            self.job.terminate(1)
            self.job.close()


def build_windows_spawn_cmd(exe: str, cmd: list[str]):
    """
    Windows 下调用 .cmd / .bat 时使用 `cmd.exe /d /s /c "..."` 显式包裹整条命令行，
    避免 exe 路径含空格（如 DeepSeek Harness）且末尾参数也含空格时被 cmd.exe /c 剥掉首尾引号而报错。
    """
    if os.name == "nt" and exe.lower().endswith((".cmd", ".bat")):
        safe_parts = []
        for idx, arg in enumerate(cmd):
            a = str(arg)
            if idx > 0 and any(ch in a for ch in "&|<>^()") and not any(ch.isspace() for ch in a):
                safe_parts.append('"' + a.replace('"', '\\"') + '"')
            else:
                safe_parts.append(subprocess.list2cmdline([a]))
        inner = " ".join(safe_parts)
        return f'cmd.exe /d /s /c "{inner}"'
    return cmd


def kill_process_tree(proc):
    """在 Windows/POSIX 下彻底终止 CLI 子进程及其衍生的全部后代进程。"""
    if proc is None:
        return
    if hasattr(proc, "terminate_all"):
        proc.terminate_all(is_cancel=True)
        return
    if proc.poll() is not None:
        return
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
            )
        else:
            proc.terminate()
            proc.wait(timeout=3)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def run_managed_subprocess(
    spawn_cmd: list[str] | str,
    *,
    cwd: str,
    env: dict[str, str],
    timeout: int,
    on_line=None,
    register_proc=None,
    post_exit_grace: float = 1.5,
    post_exit_max_wait: float = 5.0,
) -> dict:
    """
    以防卡死方式运行外部 CLI 子进程：
      1. 关闭 stdin (DEVNULL)，防止交互提示阻塞
      2. 绑定 Windows Job Object（或 POSIX 独立进程组），将所有后代纳入统一生命周期
      3. 在独立守护线程消费 stdout，主线程轮询进程退出/超时/取消，绝不因孤儿进程持有管道而永久卡死
      4. 主进程退出后短暂排空缓冲，随后强制清理整个 Job Object / 进程组（释放残留测试服务器与端口）
    """
    job = _WinJobObject() if os.name == "nt" else None
    popen_kwargs = {
        "cwd": cwd,
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
        "env": env,
    }
    if os.name != "nt":
        popen_kwargs["start_new_session"] = True

    try:
        proc = subprocess.Popen(spawn_cmd, **popen_kwargs)
    except Exception:
        if job is not None:
            job.close()
        raise

    if job is not None and not job.assign(int(proc._handle)):
        job.close()
        job = None

    managed = ManagedProcess(proc, job=job)
    if register_proc:
        register_proc(managed)

    callback_lock = threading.Lock()
    last_output_at = [time.monotonic()]
    reader_done = threading.Event()
    stop_callback = [False]

    def _reader():
        try:
            if proc.stdout is not None:
                for line in proc.stdout:
                    with callback_lock:
                        last_output_at[0] = time.monotonic()
                        if stop_callback[0] or on_line is None:
                            continue
                        try:
                            on_line(line)
                        except Exception:
                            pass
        except Exception:
            pass
        finally:
            reader_done.set()

    reader_thread = threading.Thread(target=_reader, daemon=True)
    reader_thread.start()

    timed_out = False
    cancelled = False
    cleaned_orphans = False
    deadline = time.monotonic() + max(1, int(timeout))

    try:
        # 1. 等待主进程退出，同时响应手动取消与超时
        while True:
            if managed.cancel_event.is_set():
                cancelled = True
                managed.terminate_all(is_cancel=True)
                break
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                timed_out = True
                managed.terminate_all(is_cancel=False)
                break
            try:
                proc.wait(timeout=min(0.25, remaining))
                if managed.cancel_event.is_set():
                    cancelled = True
                break
            except subprocess.TimeoutExpired:
                continue

        # 若触发超时/取消，确保主进程完成退出
        if proc.poll() is None:
            try:
                proc.wait(timeout=5.0)
            except subprocess.TimeoutExpired:
                managed.terminate_all(is_cancel=cancelled)
                try:
                    proc.wait(timeout=3.0)
                except subprocess.TimeoutExpired:
                    pass

        # 2. 主进程正常退出后，等待管道自然排空；若残留孤儿进程长期占着管道不放，则触发清理
        if not timed_out and not cancelled:
            exit_ts = time.monotonic()
            while not reader_done.is_set():
                if managed.cancel_event.is_set():
                    cancelled = True
                    break
                now = time.monotonic()
                with callback_lock:
                    idle = now - max(exit_ts, last_output_at[0])
                if idle >= post_exit_grace or (now - exit_ts) >= post_exit_max_wait:
                    cleaned_orphans = True
                    break
                reader_done.wait(timeout=0.1)

        # 3. 无论正常退出、超时还是取消，一律清理整个 Job / 进程组中的残留子进程（如后台 npx serve / http.server）
        managed.terminate_children()

        # 4. 等待读线程拿到 EOF 并完成回调；若极端情况下仍有逃逸进程占着管道，直接停用回调并放行队列
        if not reader_done.wait(timeout=2.0):
            cleaned_orphans = True
    finally:
        with callback_lock:
            stop_callback[0] = True
        managed.close_job()
        if reader_done.is_set():
            try:
                if proc.stdout is not None and not proc.stdout.closed:
                    proc.stdout.close()
            except Exception:
                pass
        if register_proc:
            register_proc(None)

    retcode = proc.poll()
    if retcode is None:
        retcode = -1
    return {
        "returncode": retcode,
        "timed_out": timed_out,
        "cancelled": cancelled,
        "cleaned_orphans": cleaned_orphans,
    }


def run_cli_job(
    preset: dict,
    prompt_item: dict,
    instruction_override: str | None = None,
    overwrite: bool = False,
    on_output=None,
    register_proc=None,
    workspaces_dir: str = WORKSPACES_DIR,
) -> dict:
    """
    使用本机现有 CLI（如 agy / agent / doubao）执行单道提示词：
      1. 创建 workspaces/<preset>-<题号>-<题目名>/docs/plan.md
      2. 在该项目目录内调用 CLI，并将输出实时写入 cli_run.log 与回调
      3. 完成后自动清理残留子进程，扫描目录并返回发现的 HTML/SVG 入口信息
    """
    proj_dir = get_cli_project_dir(preset["name"], prompt_item, workspaces_dir)
    if overwrite and os.path.isdir(proj_dir):
        # 仅当明确要求覆盖时清理旧目录
        shutil.rmtree(proj_dir, ignore_errors=True)

    docs_dir = os.path.join(proj_dir, "docs")
    os.makedirs(docs_dir, exist_ok=True)
    shutil.copyfile(prompt_item["path"], os.path.join(docs_dir, "plan.md"))

    instruction = (instruction_override or preset.get("instruction") or DEFAULT_CLI_INSTRUCTION).strip()
    if "仓库根目录" not in instruction and "上级目录" not in instruction:
        instruction = f"{instruction}；{CLI_WORKSPACE_ISOLATION_RULE}"
    cli_bin = preset["cliname"]
    resolved = shutil.which(cli_bin)
    exe = resolved or cli_bin

    cmd = [exe, *(preset.get("args") or [])]
    pflag = preset.get("prompt_flag", "-p")
    if pflag:
        cmd.append(pflag)
    cmd.append(instruction)

    # Windows 下 .cmd / .bat 脚本通过 cmd.exe /d /s /c 显式包裹整条命令行（兼容含空格路径与 UTF-8 参数）
    spawn_cmd = build_windows_spawn_cmd(exe, cmd)

    proj_tmp = os.path.join(proj_dir, ".tmp")
    os.makedirs(proj_tmp, exist_ok=True)
    env = os.environ.copy()
    env.setdefault("PYTHONIOENCODING", "utf-8")
    env.setdefault("FORCE_COLOR", "0")
    env["TMP"] = proj_tmp
    env["TEMP"] = proj_tmp
    env["TMPDIR"] = proj_tmp
    env["PYTHONDONTWRITEBYTECODE"] = "1"

    log_path = os.path.join(proj_dir, "cli_run.log")
    meta_path = os.path.join(proj_dir, "cli_meta.json")
    started_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    t0 = time.perf_counter()
    timeout = int(preset.get("timeout") or DEFAULT_CLI_TIMEOUT)

    tail_lines: list[str] = []

    with open(log_path, "w", encoding="utf-8", errors="replace", newline="\n") as log_fp:
        log_fp.write(f"# Command: {' '.join(cmd)}\n")
        log_fp.write(f"# Started: {started_at}\n\n")
        log_fp.flush()

        def _handle_line(line: str):
            log_fp.write(line)
            log_fp.flush()
            s = line.rstrip()
            if s:
                tail_lines.append(s)
                if len(tail_lines) > 30:
                    tail_lines.pop(0)
                if on_output:
                    on_output(s)

        try:
            run_res = run_managed_subprocess(
                spawn_cmd,
                cwd=proj_dir,
                env=env,
                timeout=timeout,
                on_line=_handle_line,
                register_proc=register_proc,
            )
        except FileNotFoundError as exc:
            raise RuntimeError(f"找不到 CLI 命令 `{cli_bin}`，请确认其已加入系统 PATH。") from exc
        finally:
            try:
                os.rmdir(proj_tmp)
            except OSError:
                pass

        if run_res["cleaned_orphans"] and not run_res["timed_out"] and not run_res["cancelled"]:
            note = "[系统] CLI 主进程已退出，已自动清理持有输出管道的残留子进程（如后台测试服务器）。"
            log_fp.write("\n" + note + "\n")
            log_fp.flush()
            if on_output:
                on_output(note)

    retcode = run_res["returncode"]
    timed_out = run_res["timed_out"]
    cancelled = run_res["cancelled"]

    finished_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    elapsed = round(time.perf_counter() - t0, 2)
    entries = discover_project_entries(proj_dir)

    if cancelled:
        status = "cancelled"
    elif timed_out:
        status = "timeout"
    elif retcode == 0 or entries:
        status = "ok"
    else:
        status = "failed"

    meta_obj = {
        "model": preset["name"],
        "cliname": cli_bin,
        "model_id": preset.get("model") or "",
        "prompt_id": prompt_item["id"],
        "project_dir": os.path.basename(proj_dir),
        "file": entries[0] if entries else "",
        "entries_count": len(entries),
        "returncode": retcode,
        "status": status,
        "started_at": started_at,
        "finished_at": finished_at,
        "elapsed": elapsed,
        "elapsed_estimated": False,
        "command": " ".join(cmd),
        "log_file": os.path.basename(log_path),
    }
    try:
        with open(meta_path, "w", encoding="utf-8", newline="\n") as mfp:
            json.dump(meta_obj, mfp, ensure_ascii=False, indent=2)
    except Exception:
        pass

    if cancelled:
        raise RuntimeError(f"CLI 任务已被手动终止（耗时 {elapsed}s）")
    if timed_out:
        raise RuntimeError(f"CLI 运行超过 {timeout}s 超时已终止（耗时 {elapsed}s）")
    if retcode != 0 and not entries:
        hint = tail_lines[-1] if tail_lines else f"退出码 {retcode}"
        raise RuntimeError(f"CLI 退出码 {retcode}（未产出 HTML/SVG，耗时 {elapsed}s）: {hint[:240]}")

    return {
        **meta_obj,
        "file": entries[0] if entries else "(未检测到 HTML/SVG 入口)",
        "log_file": log_path,
    }


def extract_artifact_code(raw_text: str) -> tuple[str, str]:
    """
    从大模型完整回复或用户粘贴文本中智能提取可运行的 HTML 或 SVG 代码。
    返回 (ext, code)，ext 为 'html' 或 'svg'。
    """
    text = (raw_text or "").replace("\r\n", "\n").strip()
    if not text:
        return "html", ""

    fenced = re.findall(r"```([a-zA-Z0-9_-]*)\s*\n(.*?)```", text, re.S)
    if fenced:
        html_candidates = []
        svg_candidates = []
        other_candidates = []
        for lang, code in fenced:
            lang_l = lang.lower().strip()
            code_s = code.strip()
            if not code_s:
                continue
            if lang_l in ("html", "htm") or re.search(r"<!doctype\s+html|<html[\s>]", code_s, re.I):
                html_candidates.append(code_s)
            elif lang_l in ("svg", "xml") and "<svg" in code_s.lower():
                svg_candidates.append(code_s)
            elif "<svg" in code_s.lower() and "</svg>" in code_s.lower():
                svg_candidates.append(code_s)
            elif any(tag in code_s.lower() for tag in ("<canvas", "<script", "<style", "<body", "<div")):
                other_candidates.append(code_s)

        if html_candidates:
            return "html", max(html_candidates, key=len)
        if svg_candidates:
            best = max(svg_candidates, key=len)
            if re.search(r"<!doctype\s+html|<html[\s>]", best, re.I):
                return "html", best
            return "svg", best
        if other_candidates:
            return "html", ensure_html_shell(max(other_candidates, key=len))

    unclosed = re.search(r"```(html|htm|svg|xml)?\s*\n(.*)$", text, re.S | re.I)
    if unclosed:
        lang_l = (unclosed.group(1) or "").lower()
        code_s = unclosed.group(2).strip()
        if lang_l == "svg" or (code_s.lower().startswith("<svg") and "<html" not in code_s.lower()):
            return "svg", code_s
        if "<" in code_s:
            return "html", ensure_html_shell(code_s)

    m_html = re.search(r"(<!doctype\s+html[\s\S]*?</html>|<html[\s\S]*?</html>)", text, re.I)
    if m_html:
        return "html", m_html.group(1).strip()

    m_svg = re.search(r"(<svg[\s\S]*?</svg>)", text, re.I)
    if m_svg and "<body" not in text.lower():
        return "svg", m_svg.group(1).strip()

    if any(tag in text.lower() for tag in ("<div", "<canvas", "<script", "<style", "<svg")):
        return "html", ensure_html_shell(text)

    escaped = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    fallback = (
        "<!DOCTYPE html><html lang='zh-CN'><head><meta charset='UTF-8'>"
        "<style>body{margin:0;padding:24px;background:#0f172a;color:#e2e8f0;"
        "font-family:ui-monospace,Consolas,monospace;white-space:pre-wrap;line-height:1.6}</style>"
        "</head><body>" + escaped + "</body></html>"
    )
    return "html", fallback


def ensure_html_shell(code: str) -> str:
    if re.search(r"<!doctype\s+html|<html[\s>]", code, re.I):
        return code
    return (
        "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n"
        "<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n"
        "</head>\n<body>\n"
        + code
        + "\n</body>\n</html>"
    )


def _read_windows_env_var(env_name: str) -> str:
    """在 Windows 下回退读取用户/系统注册表环境变量，避免新设置的环境变量因未重启终端/服务而读不到。"""
    if os.name != "nt" or not env_name:
        return ""
    try:
        import winreg
    except Exception:
        return ""
    locations = (
        (winreg.HKEY_CURRENT_USER, r"Environment"),
        (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
    )
    for root, subkey in locations:
        try:
            with winreg.OpenKey(root, subkey) as rk:
                val, reg_type = winreg.QueryValueEx(rk, env_name)
                text = str(val or "").strip()
                if text and reg_type == winreg.REG_EXPAND_SZ:
                    text = winreg.ExpandEnvironmentStrings(text).strip()
                if text:
                    return text
        except OSError:
            continue
        except Exception:
            continue
    return ""


def resolve_api_key(model_cfg: dict) -> str:
    key = (model_cfg.get("api_key") or "").strip()
    if key:
        return key
    env_name = (model_cfg.get("api_key_env") or "").strip()
    if env_name:
        val = (os.environ.get(env_name) or "").strip()
        if val:
            return val
        return _read_windows_env_var(env_name)
    return ""


def load_models_config(config_path: str = DEFAULT_CONFIG_PATH) -> dict:
    if not os.path.exists(config_path):
        return {
            "exists": False,
            "default_system_prompt": DEFAULT_SYSTEM_PROMPT,
            "xinjie_test_word": "调休",
            "models": [],
        }
    with open(config_path, encoding="utf-8") as fp:
        data = json.load(fp)
    data["exists"] = True
    data.setdefault("default_system_prompt", DEFAULT_SYSTEM_PROMPT)
    data.setdefault("xinjie_test_word", "调休")
    data.setdefault("models", [])
    return data


def build_messages_for_prompt(prompt_item: dict, config: dict, xinjie_word: str | None = None) -> tuple[str, str]:
    """针对 03-汉语新解SVG卡片（Lisp System Prompt）做智能对话构造，其余走标准单轮提示。"""
    raw = prompt_item["prompt"]
    m_lisp = re.match(r"^```lisp\s*\n([\s\S]*?)\n```$", raw.strip())
    if m_lisp or ("(defun " in raw and "SVG-Card" in raw):
        lisp_prompt = m_lisp.group(1).strip() if m_lisp else raw
        word = xinjie_word or config.get("xinjie_test_word") or "调休"
        user_msg = (
            f"请直接对“{word}”执行 (汉语新解 \"{word}\")，"
            "直接输出完整且可直接渲染的 ```svg 代码块（注意中文文字合理使用 <tspan> 分行，不要超出画布边界）。"
        )
        return lisp_prompt, user_msg

    sys_prompt = config.get("default_system_prompt") or DEFAULT_SYSTEM_PROMPT
    return sys_prompt, raw


def call_llm_api(model_cfg: dict, system_prompt: str, user_prompt: str) -> dict:
    """使用标准库 urllib 调用 OpenAI 兼容或 Anthropic Messages 接口。"""
    provider = (model_cfg.get("provider") or "openai").lower().strip()
    base_url = (model_cfg.get("base_url") or "").rstrip("/")
    api_key = resolve_api_key(model_cfg)
    model_id = model_cfg.get("model")
    timeout = int(model_cfg.get("timeout") or 240)
    max_tokens = int(model_cfg.get("max_tokens") or 12000)
    temperature = model_cfg.get("temperature")

    if not base_url or not model_id:
        raise ValueError("模型配置缺少 base_url 或 model 字段")
    if not api_key and "localhost" not in base_url and "127.0.0.1" not in base_url:
        env_hint = model_cfg.get("api_key_env") or "api_key"
        raise ValueError(f"未配置 API Key（请填写 api_key 或设置环境变量 {env_hint}）")

    extra_headers = dict(model_cfg.get("extra_headers") or {})
    extra_body = dict(model_cfg.get("extra_body") or {})

    if provider == "anthropic":
        url = base_url if base_url.endswith("/messages") else f"{base_url}/v1/messages"
        headers = {
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": model_cfg.get("anthropic_version") or "2023-06-01",
            **extra_headers,
        }
        payload = {
            "model": model_id,
            "max_tokens": max_tokens,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
            **extra_body,
        }
        if temperature is not None:
            payload["temperature"] = temperature
    else:
        url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
        headers = {"Content-Type": "application/json", **extra_headers}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": user_prompt})
        payload = {"model": model_id, "messages": messages, **extra_body}
        if "max_tokens" not in extra_body and "max_completion_tokens" not in extra_body:
            tok_param = (model_cfg.get("max_tokens_param") or "max_tokens").strip() or "max_tokens"
            payload[tok_param] = max_tokens
        if temperature is not None:
            payload["temperature"] = temperature

    ctx = ssl.create_default_context()

    def _post_json(body_obj: dict) -> str:
        body_bytes = json.dumps(body_obj, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=body_bytes, headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return resp.read().decode("utf-8", errors="replace")

    t0 = time.perf_counter()
    try:
        raw_resp = _post_json(payload)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        # 兼容部分 OpenAI 系模型（如 GPT-6.x / o 系列）仅接受 max_completion_tokens
        if (
            provider != "anthropic"
            and exc.code == 400
            and "max_tokens" in payload
            and "max_completion_tokens" in err_body
            and "max_tokens" in err_body
        ):
            retry_payload = dict(payload)
            retry_payload["max_completion_tokens"] = retry_payload.pop("max_tokens")
            try:
                raw_resp = _post_json(retry_payload)
            except urllib.error.HTTPError as retry_exc:
                retry_body = retry_exc.read().decode("utf-8", errors="replace")
                raise RuntimeError(f"HTTP {retry_exc.code}: {retry_body[:500]}") from retry_exc
            except Exception as retry_exc:
                raise RuntimeError(f"网络请求失败: {retry_exc}") from retry_exc
        else:
            raise RuntimeError(f"HTTP {exc.code}: {err_body[:500]}") from exc
    except Exception as exc:
        raise RuntimeError(f"网络请求失败: {exc}") from exc

    elapsed = round(time.perf_counter() - t0, 2)
    data = json.loads(raw_resp)

    finish_reason = ""
    reasoning_len = 0
    if provider == "anthropic":
        blocks = data.get("content") or []
        content = "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
        finish_reason = data.get("stop_reason") or ""
        usage_raw = data.get("usage") or {}
        usage = {
            "prompt_tokens": usage_raw.get("input_tokens"),
            "completion_tokens": usage_raw.get("output_tokens"),
            "total_tokens": (usage_raw.get("input_tokens") or 0) + (usage_raw.get("output_tokens") or 0),
        }
    else:
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError(f"响应中未包含 choices: {raw_resp[:400]}")
        choice0 = choices[0] or {}
        msg = choice0.get("message") or {}
        content = msg.get("content") or ""
        finish_reason = choice0.get("finish_reason") or ""
        reasoning_text = msg.get("reasoning_content") or msg.get("reasoning") or ""
        reasoning_len = len(reasoning_text) if isinstance(reasoning_text, str) else 0
        usage_raw = data.get("usage") or {}
        usage = {
            "prompt_tokens": usage_raw.get("prompt_tokens"),
            "completion_tokens": usage_raw.get("completion_tokens"),
            "total_tokens": usage_raw.get("total_tokens"),
        }

    if not content.strip():
        comp_tok = usage.get("completion_tokens")
        hints = [f"finish_reason={finish_reason or '-'}", f"completion_tokens={comp_tok or '-'}"]
        if reasoning_len:
            hints.append(f"reasoning_chars={reasoning_len}")
        if finish_reason == "length" or (comp_tok and comp_tok >= max_tokens):
            hints.append("思考/推理阶段可能耗尽了 max_tokens 上限，请调大 max_tokens")
        raise RuntimeError(f"模型返回正文为空（{', '.join(hints)}）")

    return {
        "content": content,
        "elapsed": elapsed,
        "usage": usage,
        "model_id": model_id,
        "finish_reason": finish_reason,
    }


def save_result_files(
    model_name: str,
    prompt_id: str,
    raw_content: str,
    meta: dict | None = None,
    results_dir: str = RESULTS_DIR,
) -> dict:
    """提取 HTML/SVG 并保存到 results/<model>/<id>.(html|svg)，同时写入 meta 与 raw 备份。"""
    safe_model = sanitize_segment(model_name)
    safe_id = re.sub(r"[^0-9a-zA-Z_-]", "", str(prompt_id))
    if not safe_id:
        raise ValueError(f"无效的题号: {prompt_id!r}")

    model_dir = os.path.join(results_dir, safe_model)
    raw_dir = os.path.join(model_dir, "raw")
    os.makedirs(raw_dir, exist_ok=True)

    ext, code = extract_artifact_code(raw_content)

    other_ext = "svg" if ext == "html" else "html"
    other_path = os.path.join(model_dir, f"{safe_id}.{other_ext}")
    if os.path.exists(other_path):
        os.remove(other_path)

    artifact_filename = f"{safe_id}.{ext}"
    artifact_path = os.path.join(model_dir, artifact_filename)
    with open(artifact_path, "w", encoding="utf-8", newline="\n") as fp:
        fp.write(code)

    with open(os.path.join(raw_dir, f"{safe_id}.txt"), "w", encoding="utf-8", newline="\n") as fp:
        fp.write(raw_content)

    meta_obj = {
        "model": safe_model,
        "prompt_id": safe_id,
        "file": artifact_filename,
        "ext": ext,
        "bytes": len(code.encode("utf-8")),
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        **(meta or {}),
    }
    with open(os.path.join(model_dir, f"{safe_id}.meta.json"), "w", encoding="utf-8", newline="\n") as fp:
        json.dump(meta_obj, fp, ensure_ascii=False, indent=2)

    return meta_obj


def result_exists(model_name: str, prompt_id: str, results_dir: str = RESULTS_DIR) -> bool:
    safe_model = sanitize_segment(model_name)
    model_dir = os.path.join(results_dir, safe_model)
    for ext in ("html", "svg"):
        path = os.path.join(model_dir, f"{prompt_id}.{ext}")
        if os.path.exists(path) and os.path.getsize(path) > 0:
            return True
    return False


def parse_prompt_filter(expr: str, all_ids: list[str]) -> list[str]:
    if not expr or expr.lower() == "all":
        return list(all_ids)
    selected = set()
    for part in expr.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            lo, hi = int(a), int(b)
            for pid in all_ids:
                if lo <= int(pid) <= hi:
                    selected.add(pid)
        else:
            target = int(part)
            for pid in all_ids:
                if int(pid) == target:
                    selected.add(pid)
    return [pid for pid in all_ids if pid in selected]


def run_single_job(model_cfg: dict, prompt_item: dict, config: dict, xinjie_word: str | None = None) -> dict:
    sys_prompt, user_prompt = build_messages_for_prompt(prompt_item, config, xinjie_word=xinjie_word)
    started_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    res = call_llm_api(model_cfg, sys_prompt, user_prompt)
    finished_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return save_result_files(
        model_name=model_cfg["name"],
        prompt_id=prompt_item["id"],
        raw_content=res["content"],
        meta={
            "source": "api",
            "model_id": res["model_id"],
            "started_at": started_at,
            "finished_at": finished_at,
            "elapsed": res["elapsed"],
            "usage": res["usage"],
            "finish_reason": res.get("finish_reason") or "",
        },
    )


def execute_by_model_lanes(
    grouped_jobs: dict[str, list],
    worker_fn,
    on_done=None,
    parallel_models: bool = True,
    max_parallel_models: int = 0,
    per_model_concurrency: int = 1,
):
    """
    按模型分泳道并发执行：
      - 不同模型之间并发执行（parallel_models=True 时默认全部模型同时启动，可通过 max_parallel_models 限流）
      - 同一个模型内部最多 per_model_concurrency 个并发（默认 1，避免同账号/同 CLI 并发撞限流）
    """
    lanes = [(m_name, jobs) for m_name, jobs in grouped_jobs.items() if jobs]
    if not lanes:
        return

    per_conc = max(1, int(per_model_concurrency or 1))
    if not parallel_models:
        outer_workers = 1
    elif max_parallel_models and max_parallel_models > 0:
        outer_workers = min(len(lanes), int(max_parallel_models))
    else:
        outer_workers = len(lanes)

    def _run_lane(lane_name: str, jobs: list):
        if per_conc == 1:
            for job in jobs:
                try:
                    res = worker_fn(lane_name, job)
                    if on_done:
                        on_done(lane_name, job, res, None)
                except Exception as exc:
                    if on_done:
                        on_done(lane_name, job, None, exc)
        else:
            with concurrent.futures.ThreadPoolExecutor(max_workers=min(per_conc, len(jobs))) as inner:
                futs = {inner.submit(worker_fn, lane_name, j): j for j in jobs}
                for fut in concurrent.futures.as_completed(futs):
                    j = futs[fut]
                    try:
                        res = fut.result()
                        if on_done:
                            on_done(lane_name, j, res, None)
                    except Exception as exc:
                        if on_done:
                            on_done(lane_name, j, None, exc)

    if outer_workers == 1:
        for lane_name, jobs in lanes:
            _run_lane(lane_name, jobs)
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=outer_workers) as outer:
            lane_futs = [outer.submit(_run_lane, name, jobs) for name, jobs in lanes]
            for lf in concurrent.futures.as_completed(lane_futs):
                lf.result()


def main():
    parser = argparse.ArgumentParser(description="多模型提示词自动批量运行脚本（支持不同模型并发执行、本机现有 CLI 与云端 API）")
    parser.add_argument("--cli", action="store_true", help="使用本机现有 CLI 模式（自动读取 presets/*.bat 配置，无需 API Key）")
    parser.add_argument("--list", action="store_true", help="列出当前可用的模型/CLI 预设及其完成进度")
    parser.add_argument("--config", default=DEFAULT_CONFIG_PATH, help="云端 API 配置文件路径（默认 config/models.json）")
    parser.add_argument("--models", default="", help="只跑指定模型名，逗号分隔（默认所选模型之间并行执行）")
    parser.add_argument("--prompts", default="all", help="题号筛选，如 01,05,10 或 01-10 或 all（默认 all）")
    parser.add_argument("--concurrency", "--per-model-concurrency", dest="per_model_concurrency", type=int, default=0, help="单个模型内部并发数（CLI 默认 1，API 默认 2；不同模型默认并行）")
    parser.add_argument("--max-parallel-models", type=int, default=0, help="最多同时并发几个不同模型（默认 0 表示所有选中的模型同时并行）")
    parser.add_argument("--sequential-models", action="store_true", help="关闭不同模型并发，改为逐个模型串行运行")
    parser.add_argument("--overwrite", action="store_true", help="覆盖已存在的结果/项目目录")
    parser.add_argument("--retry-incomplete", action="store_true", help="CLI 模式：自动补跑已建目录但未产出 HTML/SVG 的残缺任务")
    parser.add_argument("--instruction", default="", help="CLI 模式：自定义发给 Agent 的执行指令")
    parser.add_argument("--xinjie-word", default="", help="API 模式 03-汉语新解SVG卡片 测试词")
    args = parser.parse_args()

    prompts = load_prompt_files(PROMPTS_DIR)
    import threading
    print_lock = threading.Lock()

    if args.cli:
        presets = discover_cli_presets(PRESETS_DIR, args.config)
        if args.list:
            existing_dirs = list_workspace_dirs(WORKSPACES_DIR)
            print(f"共发现 {len(presets)} 个本机 CLI 预设（共 {len(prompts)} 道题）：\n")
            for pr in presets:
                done_n = 0
                inc_n = 0
                for p in prompts:
                    st = get_cli_job_status(pr["name"], p, WORKSPACES_DIR, existing_dirs=existing_dirs)
                    if st == "done":
                        done_n += 1
                    elif st == "incomplete":
                        inc_n += 1
                avail = "PATH已就绪" if pr["available"] else "未在PATH检测到"
                print(f"  - {pr['name']:44s} | 已完成 {done_n:2d}/{len(prompts)} | 残缺 {inc_n:2d} | {avail} | 来源: {pr['source']}")
                print(f"      命令: {pr['command_preview']}")
            return

        if args.models.strip():
            wanted = {m.strip().lower() for m in args.models.split(",") if m.strip()}
            selected_presets = [pr for pr in presets if pr["name"].lower() in wanted]
            if not selected_presets:
                print(f"[错误] 未找到指定 CLI 预设: {args.models}")
                print("可用预设:", ", ".join(pr["name"] for pr in presets))
                sys.exit(1)
        else:
            selected_presets = presets

        target_ids = set(parse_prompt_filter(args.prompts, [p["id"] for p in prompts]))
        selected_prompts = [p for p in prompts if p["id"] in target_ids]
        if not selected_prompts:
            print(f"[错误] 未匹配到任何题目: {args.prompts}")
            sys.exit(1)

        grouped: dict[str, list] = {}
        total_jobs = 0
        skipped = 0
        for pr in selected_presets:
            lane_jobs = []
            for p in selected_prompts:
                st = get_cli_job_status(pr["name"], p, WORKSPACES_DIR)
                if not args.overwrite:
                    if st == "done" or (st == "incomplete" and not args.retry_incomplete):
                        skipped += 1
                        continue
                lane_jobs.append((pr, p))
            if lane_jobs:
                grouped[pr["name"]] = lane_jobs
                total_jobs += len(lane_jobs)

        per_conc = args.per_model_concurrency if args.per_model_concurrency > 0 else 1
        par_models = not args.sequential_models
        active_lanes = len(grouped) if par_models else min(1, len(grouped))
        if par_models and args.max_parallel_models > 0:
            active_lanes = min(active_lanes, args.max_parallel_models)

        print(
            f"[CLI 模式] {len(grouped)} 个待跑模型（同时并发 {active_lanes} 个模型，单模型内并发 {per_conc}）"
            f" | 待运行 {total_jobs} 项 | 已跳过 {skipped} 项"
        )
        if not total_jobs:
            print("全部目标已完成（补跑残缺目录请加 --retry-incomplete，强制重跑请加 --overwrite）。")
            return

        counters = {"done": 0, "ok": 0, "fail": 0}
        t_start = time.perf_counter()

        def _cli_worker(_lane, job):
            pr, p_item = job
            with print_lock:
                print(f"START | {pr['name']} | #{p_item['id']} {p_item['short_title']}", flush=True)
            return run_cli_job(
                pr,
                p_item,
                instruction_override=args.instruction or None,
                overwrite=args.overwrite,
                workspaces_dir=WORKSPACES_DIR,
            )

        def _cli_done(_lane, job, meta, exc):
            pr, p_item = job
            with print_lock:
                counters["done"] += 1
                if exc is None:
                    counters["ok"] += 1
                    print(
                        f"[{counters['done']}/{total_jobs}] OK   | {pr['name']} | #{p_item['id']} {p_item['short_title']} "
                        f"-> {meta['project_dir']}/{meta['file']} ({meta['elapsed']}s)",
                        flush=True,
                    )
                else:
                    counters["fail"] += 1
                    print(
                        f"[{counters['done']}/{total_jobs}] FAIL | {pr['name']} | #{p_item['id']} {p_item['short_title']} -> {exc}",
                        flush=True,
                    )

        execute_by_model_lanes(
            grouped,
            _cli_worker,
            on_done=_cli_done,
            parallel_models=par_models,
            max_parallel_models=args.max_parallel_models,
            per_model_concurrency=per_conc,
        )

        print(f"\nCLI 批跑完成！成功 {counters['ok']}，失败 {counters['fail']}，总耗时 {round(time.perf_counter() - t_start, 1)}s。")
        return

    # --- 云端 API 模式 ---
    if not os.path.exists(args.config):
        print(f"[错误] 未找到配置文件: {args.config}")
        print("提示：如果你想直接用本机已有的 agy / agent / doubao CLI 跑（免 API Key），请加上 --cli 参数：")
        print("  python run_benchmark.py --cli --list")
        sys.exit(1)

    config = load_models_config(args.config)
    all_models = [m for m in config["models"] if (m.get("provider") or "openai").lower() != "cli"]
    if args.list:
        for m in all_models:
            print(f"  - {m.get('name')} ({m.get('model')}) enabled={m.get('enabled')}")
        return

    if args.models.strip():
        wanted = {m.strip().lower() for m in args.models.split(",") if m.strip()}
        selected_models = [m for m in all_models if m.get("name", "").lower() in wanted]
        if not selected_models:
            print(f"[错误] 未在配置中找到指定模型: {args.models}")
            sys.exit(1)
    else:
        selected_models = [m for m in all_models if m.get("enabled")]
        if not selected_models:
            print("[提示] config/models.json 中没有任何 enabled=true 的云端模型。")
            sys.exit(1)

    target_ids = set(parse_prompt_filter(args.prompts, [p["id"] for p in prompts]))
    selected_prompts = [p for p in prompts if p["id"] in target_ids]

    grouped_api: dict[str, list] = {}
    total_api_jobs = 0
    skipped = 0
    for m in selected_models:
        lane_jobs = []
        for p in selected_prompts:
            if not args.overwrite and result_exists(m["name"], p["id"]):
                skipped += 1
                continue
            lane_jobs.append((m, p))
        if lane_jobs:
            grouped_api[m["name"]] = lane_jobs
            total_api_jobs += len(lane_jobs)

    per_conc = args.per_model_concurrency if args.per_model_concurrency > 0 else 2
    par_models = not args.sequential_models
    active_lanes = len(grouped_api) if par_models else min(1, len(grouped_api))
    if par_models and args.max_parallel_models > 0:
        active_lanes = min(active_lanes, args.max_parallel_models)

    print(
        f"[API 模式] {len(grouped_api)} 个待跑模型（同时并发 {active_lanes} 个模型，单模型内并发 {per_conc}）"
        f" | 待运行 {total_api_jobs} 项 | 已跳过 {skipped} 项"
    )
    if not total_api_jobs:
        print("所有目标题目均已存在结果（如需重跑请添加 --overwrite）。")
        return

    counters = {"done": 0, "ok": 0, "fail": 0}
    t_start = time.perf_counter()

    def _api_worker(_lane, job):
        m_cfg, p_item = job
        return run_single_job(m_cfg, p_item, config, xinjie_word=args.xinjie_word or None)

    def _api_done(_lane, job, meta, exc):
        m_cfg, p_item = job
        with print_lock:
            counters["done"] += 1
            if exc is None:
                counters["ok"] += 1
                tok = (meta.get("usage") or {}).get("total_tokens") or "-"
                print(
                    f"[{counters['done']}/{total_api_jobs}] OK   | {m_cfg['name']} | #{p_item['id']} {p_item['short_title']} "
                    f"-> {meta['file']} ({meta.get('elapsed')}s, tokens={tok})",
                    flush=True,
                )
            else:
                counters["fail"] += 1
                print(
                    f"[{counters['done']}/{total_api_jobs}] FAIL | {m_cfg['name']} | #{p_item['id']} {p_item['short_title']} -> {exc}",
                    flush=True,
                )

    execute_by_model_lanes(
        grouped_api,
        _api_worker,
        on_done=_api_done,
        parallel_models=par_models,
        max_parallel_models=args.max_parallel_models,
        per_model_concurrency=per_conc,
    )

    print(f"\nAPI 批跑完成！成功 {counters['ok']}，失败 {counters['fail']}，总耗时 {round(time.perf_counter() - t_start, 1)}s。")


if __name__ == "__main__":
    main()
