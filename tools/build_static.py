#!/usr/bin/env python3
"""
构建并可选发布纯静态只读评测展示台（GitHub Pages `gh-pages` + Vercel 代理复用）。

用法:
  python -B tools/build_static.py
  python -B tools/build_static.py --out <输出目录>
  python -B tools/build_static.py --publish
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
from datetime import datetime

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT_DIR, "src")
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import artificialanalysis as aa
import cursorbench as cb
import run_benchmark as rb
import server as srv
from paths import (
    ARTIFICIAL_ANALYSIS_PATH,
    CURSORBENCH_PATH,
    PROMPTS_DIR,
    RESULTS_DIR,
    WEB_DIR,
    WORKSPACES_DIR,
)

DEFAULT_REPO_URL = "https://github.com/samuel313669/llm-compare.git"

SKIP_DIRS_LOWER = {
    "node_modules",
    ".git",
    "__pycache__",
    ".tmp",
    "screenshots",
    "test-results",
    "playwright-report",
    ".playwright-mcp",
    "artifacts",
    "tests",
    "test",
    "verification",
    "verify",
    "e2e",
    ".venv",
    "venv",
    "verify-shots",
    "shots",
    "scratch",
    "_verify",
    ".pytest_cache",
    ".mypy_cache",
}

SKIP_FILE_PREFIXES = ("test_", "verify", "check_", "capture_", "pw_")
SKIP_FILE_SUFFIXES = (
    ".spec.js",
    ".test.js",
    ".spec.mjs",
    ".test.mjs",
    ".log",
    ".pyc",
    ".map",
    ".webm",
    ".mp4",
    ".gcode",
    ".stl",
    ".tgz",
    ".zip",
)
SKIP_FILE_EXACT = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock"}

WEB_EXTS = {
    ".html",
    ".htm",
    ".svg",
    ".js",
    ".mjs",
    ".cjs",
    ".css",
    ".json",
    ".wasm",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".glb",
    ".gltf",
    ".hdr",
    ".exr",
    ".mp3",
    ".wav",
    ".ogg",
    ".ico",
    ".glsl",
    ".vert",
    ".frag",
    ".csv",
    ".txt",
    ".xml",
}

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
VERIFY_IMG_KEYWORDS = (
    "verify",
    "shot",
    "screenshot",
    "preview",
    "snap",
    "diag_",
    "phase",
    "frame_",
    "test",
)
CODE_TEXT_EXTS = {".html", ".htm", ".css", ".js", ".mjs", ".cjs"}


def _build_static_urls(prefix: str, safe_model: str, pid: str | None, rel: str, title: str) -> tuple[str, str]:
    rel_norm = rel.replace("\\", "/").lstrip("/")
    quoted_rel = "/".join(urllib.parse.quote(seg, safe="") for seg in rel_norm.split("/"))
    if pid is not None:
        raw_url = f"/{prefix}/{urllib.parse.quote(safe_model, safe='')}/{urllib.parse.quote(pid, safe='')}/{quoted_rel}"
    else:
        raw_url = f"/{prefix}/{urllib.parse.quote(safe_model, safe='')}/{quoted_rel}"
    if rel_norm.lower().endswith(".svg"):
        preview_url = (
            "/svg-viewer.html?src="
            + urllib.parse.quote(raw_url, safe="")
            + "&title="
            + urllib.parse.quote(title, safe="")
        )
    else:
        preview_url = raw_url
    return preview_url, raw_url


def _normalize_html_links(filename: str, content: str) -> str:
    if filename == "index.html":
        content = content.replace('href="/assets/', 'href="./assets/')
        content = content.replace('src="/assets/', 'src="./assets/')
        content = content.replace('href="/cursorbench"', 'href="./cursorbench.html"')
        content = content.replace('href="/artificialanalysis"', 'href="./artificialanalysis.html"')
    elif filename in ("cursorbench.html", "artificialanalysis.html"):
        content = content.replace('href="/"', 'href="./"')
    return content


def _copy_file(src: str, dst: str) -> None:
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)


def _export_project_dir(src_proj: str, dst_proj: str, required_rels: set[str]) -> list[str]:
    """复制项目中的干净 Web 产物到目标目录，返回被跳过但非必需的统计信息（此处仅做过滤复制）。"""
    os.makedirs(dst_proj, exist_ok=True)
    req_norm = {r.replace("\\", "/").lstrip("/") for r in required_rels}

    code_chunks: list[str] = []
    candidate_images: list[tuple[str, str, str]] = []
    copied_rels: set[str] = set()

    for root, dirs, files in os.walk(src_proj):
        rel_root = os.path.relpath(root, src_proj)
        if rel_root == ".":
            rel_root_norm = ""
        else:
            rel_root_norm = rel_root.replace("\\", "/")

        kept_dirs = []
        for d in dirs:
            dl = d.lower()
            child_prefix = f"{rel_root_norm}/{d}".lstrip("/") if rel_root_norm else d
            has_req = any(r == child_prefix or r.startswith(child_prefix + "/") for r in req_norm)
            if has_req or (not d.startswith(".") and dl not in SKIP_DIRS_LOWER):
                kept_dirs.append(d)
        dirs[:] = kept_dirs

        for fname in files:
            rel = f"{rel_root_norm}/{fname}".lstrip("/") if rel_root_norm else fname
            src_path = os.path.join(root, fname)
            fl = fname.lower()
            ext = os.path.splitext(fl)[1]
            is_req = rel in req_norm

            if is_req:
                _copy_file(src_path, os.path.join(dst_proj, *rel.split("/")))
                copied_rels.add(rel)
                if ext in CODE_TEXT_EXTS:
                    try:
                        code_chunks.append(open(src_path, encoding="utf-8", errors="ignore").read())
                    except OSError:
                        pass
                continue

            if fl in SKIP_FILE_EXACT:
                continue
            if fl.startswith(SKIP_FILE_PREFIXES) or fl.endswith(SKIP_FILE_SUFFIXES):
                continue

            if ext in WEB_EXTS:
                _copy_file(src_path, os.path.join(dst_proj, *rel.split("/")))
                copied_rels.add(rel)
                if ext in CODE_TEXT_EXTS:
                    try:
                        code_chunks.append(open(src_path, encoding="utf-8", errors="ignore").read())
                    except OSError:
                        pass
            elif ext in IMAGE_EXTS:
                if not any(kw in fl for kw in VERIFY_IMG_KEYWORDS):
                    candidate_images.append((rel, fname, src_path))

    if candidate_images and code_chunks:
        joined_code = "\n".join(code_chunks)
        for rel, fname, src_path in candidate_images:
            if fname in joined_code or rel in joined_code:
                _copy_file(src_path, os.path.join(dst_proj, *rel.split("/")))
                copied_rels.add(rel)

    # 兜底确保必需文件全部就位
    missing_req = []
    for rel in sorted(req_norm):
        if rel not in copied_rels:
            src_path = os.path.join(src_proj, *rel.split("/"))
            if os.path.isfile(src_path):
                _copy_file(src_path, os.path.join(dst_proj, *rel.split("/")))
                copied_rels.add(rel)
            else:
                missing_req.append(rel)
    return missing_req


def _write_json(path: str, obj) -> int:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(path, "wb") as fp:
        fp.write(raw)
    return len(raw)


def _load_prompts_with_meta() -> tuple[list[dict], list[str]]:
    prompts = rb.load_prompt_files(PROMPTS_DIR)
    categories, readme_meta = srv.parse_readme_metadata()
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
    return prompts, categories


def build_static_site(out_dir: str) -> dict:
    out_dir = os.path.abspath(out_dir)
    if os.path.exists(out_dir):
        def _onerror(func, path, exc_info):
            try:
                os.chmod(path, 0o700)
                func(path)
            except OSError:
                raise
        shutil.rmtree(out_dir, onerror=_onerror)
    os.makedirs(out_dir, exist_ok=True)

    # 1. 创建 .nojekyll 防止 Jekyll 忽略目录或解析模板语法
    with open(os.path.join(out_dir, ".nojekyll"), "wb") as fp:
        fp.write(b"")

    # 2. 复制前端静态资源与页面（相对路径适配根目录与 /llm-compare/ 子路径）
    shutil.copytree(os.path.join(WEB_DIR, "assets"), os.path.join(out_dir, "assets"))
    for page_name in ("index.html", "cursorbench.html", "artificialanalysis.html", "svg-viewer.html"):
        src_page = os.path.join(WEB_DIR, page_name)
        text = open(src_page, encoding="utf-8").read()
        text = _normalize_html_links(page_name, text)
        with open(os.path.join(out_dir, page_name), "w", encoding="utf-8", newline="\n") as fp:
            fp.write(text)

    # 3. 读取题库、元数据、结果清单与评分
    prompts, categories = _load_prompts_with_meta()
    models, results_by_prompt = srv.scan_results(prompts)
    scores = srv.load_scores()

    # 检查 sanitize_segment 碰撞
    safe_map: dict[str, str] = {}
    for m in models:
        sm = rb.sanitize_segment(m)
        if sm in safe_map and safe_map[sm] != m:
            raise RuntimeError(f"模型名经 sanitize_segment 后发生碰撞: {safe_map[sm]!r} 与 {m!r} -> {sm!r}")
        safe_map[sm] = m

    # 4. 导出 workspaces/ 项目与 results/ 单文件作品
    static_results: dict[str, dict[str, dict]] = {}
    missing_sources: list[str] = []
    project_count = 0
    single_file_count = 0
    normalized_non_ascii = 0

    for pid, mdict in sorted(results_by_prompt.items()):
        out_bucket: dict[str, dict] = {}
        for model_name, item in sorted(mdict.items()):
            safe_model = rb.sanitize_segment(model_name)
            new_item = dict(item)
            new_item["deletable"] = False

            if item.get("project_dir"):
                project_count += 1
                proj_name = item["project_dir"]
                src_proj = os.path.join(WORKSPACES_DIR, proj_name)
                dst_proj = os.path.join(out_dir, "project", safe_model, pid)
                primary_rel = item["file"].replace("\\", "/").lstrip("/")
                alt_list = item.get("alt_files") or []
                req_rels = {primary_rel} | {af["file"].replace("\\", "/").lstrip("/") for af in alt_list}

                miss = _export_project_dir(src_proj, dst_proj, req_rels)
                for mrel in miss:
                    missing_sources.append(f"{proj_name}/{mrel}")

                # 根级非 ASCII 单 HTML 规范化为 index.html（保留纯 ASCII URL）
                rename_map: dict[str, str] = {}
                if (
                    "/" not in primary_rel
                    and any(ord(c) > 127 for c in primary_rel)
                    and primary_rel.lower().endswith((".html", ".htm"))
                ):
                    dst_index = os.path.join(dst_proj, "index.html")
                    dst_orig = os.path.join(dst_proj, primary_rel)
                    if not os.path.exists(dst_index) and os.path.isfile(dst_orig):
                        shutil.copy2(dst_orig, dst_index)
                        rename_map[primary_rel] = "index.html"
                        primary_rel = "index.html"
                        normalized_non_ascii += 1

                p_url, r_url = _build_static_urls("project", safe_model, pid, primary_rel, f"{model_name} - {primary_rel}")
                new_item["file"] = primary_rel
                new_item["project_dir"] = None
                new_item["preview_url"] = p_url
                new_item["raw_url"] = r_url

                new_alts = []
                for af in alt_list:
                    af_rel = af["file"].replace("\\", "/").lstrip("/")
                    af_rel = rename_map.get(af_rel, af_rel)
                    ap_url, ar_url = _build_static_urls("project", safe_model, pid, af_rel, f"{model_name} - {af_rel}")
                    new_alts.append(
                        {
                            "file": af_rel,
                            "ext": af.get("ext") or ("svg" if af_rel.lower().endswith(".svg") else "html"),
                            "preview_url": ap_url,
                            "raw_url": ar_url,
                        }
                    )
                new_item["alt_files"] = new_alts
            else:
                single_file_count += 1
                fname = item["file"]
                safe_file = rb.sanitize_segment(fname)
                src_file = os.path.join(RESULTS_DIR, safe_model, safe_file)
                if not os.path.isfile(src_file):
                    # 兼容未经过 sanitize 的原始目录/文件名
                    alt_src = os.path.join(RESULTS_DIR, model_name, fname)
                    if os.path.isfile(alt_src):
                        src_file = alt_src
                    else:
                        missing_sources.append(f"results/{model_name}/{fname}")
                        continue
                dst_file = os.path.join(out_dir, "preview", safe_model, safe_file)
                _copy_file(src_file, dst_file)

                p_url, r_url = _build_static_urls("preview", safe_model, None, safe_file, f"{model_name} - {safe_file}")
                new_item["file"] = safe_file
                new_item["preview_url"] = p_url
                new_item["raw_url"] = r_url
                new_item["alt_files"] = []

            out_bucket[model_name] = new_item
        static_results[pid] = out_bucket

    if missing_sources:
        raise RuntimeError(f"导出期间缺少 {len(missing_sources)} 个源文件，前 10 项: {missing_sources[:10]}")

    # 5. 写入拆分后的静态 JSON 数据文件（均远低于 4.5MB 代理响应限制）
    data_dir = os.path.join(out_dir, "data")
    meta_obj = {
        "static_mode": True,
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "chunks": {
            "prompts": "data/prompts.json",
            "scores": "data/scores.json",
        },
        "categories": categories,
        "models": models,
        "results": static_results,
        "has_models_json": False,
        "configured_models": [],
        "cli_presets": [],
        "default_cli_instruction": "",
        "run_state": {"running": False, "logs": [], "pending": []},
        "judge_state": {"running": False, "logs": [], "pending": []},
    }
    json_sizes = {
        "data/meta.json": _write_json(os.path.join(data_dir, "meta.json"), meta_obj),
        "data/prompts.json": _write_json(os.path.join(data_dir, "prompts.json"), prompts),
        "data/scores.json": _write_json(os.path.join(data_dir, "scores.json"), scores),
    }

    cb_data = cb.load_cursorbench(CURSORBENCH_PATH)
    if cb_data is None:
        raise RuntimeError(f"未找到 CursorBench 数据文件: {CURSORBENCH_PATH}")
    cb_data = dict(cb_data)
    cb_data["static_mode"] = True
    json_sizes["data/cursorbench.json"] = _write_json(os.path.join(data_dir, "cursorbench.json"), cb_data)

    aa_data = aa.load_artificialanalysis(ARTIFICIAL_ANALYSIS_PATH)
    if aa_data is None:
        raise RuntimeError(f"未找到 Artificial Analysis 数据文件: {ARTIFICIAL_ANALYSIS_PATH}")
    aa_data = dict(aa_data)
    aa_data["static_mode"] = True
    json_sizes["data/artificialanalysis.json"] = _write_json(os.path.join(data_dir, "artificialanalysis.json"), aa_data)

    # 6. 构建后完整性与体积校验
    broken_links = []
    total_results = 0
    for pid, mdict in static_results.items():
        for model_name, item in mdict.items():
            total_results += 1
            for url_to_check in [item["raw_url"]] + [af["raw_url"] for af in item.get("alt_files") or []]:
                rel_disk = urllib.parse.unquote(url_to_check.lstrip("/")).split("/")
                disk_path = os.path.join(out_dir, *rel_disk)
                if not (os.path.isfile(disk_path) and os.path.getsize(disk_path) > 0):
                    broken_links.append((pid, model_name, url_to_check))
    if broken_links:
        raise RuntimeError(f"校验失败: {len(broken_links)} 个结果链接指向缺失或空文件，前 10 项: {broken_links[:10]}")

    for jrel, jsz in json_sizes.items():
        if jsz >= 3.5 * 1024 * 1024:
            raise RuntimeError(f"校验失败: {jrel} 体积 {jsz / 1024 / 1024:.2f} MB 超过 3.5 MB 上限")
        # 解析回验确保 JSON 合法
        with open(os.path.join(out_dir, *jrel.split("/")), encoding="utf-8") as fp:
            json.load(fp)

    total_files = 0
    total_bytes = 0
    max_file_bytes = 0
    max_file_rel = ""
    for root, dirs, files in os.walk(out_dir):
        if ".git" in dirs:
            dirs.remove(".git")
        for f in files:
            p = os.path.join(root, f)
            sz = os.path.getsize(p)
            total_files += 1
            total_bytes += sz
            if sz > max_file_bytes:
                max_file_bytes = sz
                max_file_rel = os.path.relpath(p, out_dir).replace("\\", "/")

    if max_file_bytes >= 50 * 1024 * 1024:
        raise RuntimeError(f"校验失败: 单文件 {max_file_rel} ({max_file_bytes / 1024 / 1024:.2f} MB) 超过 50 MB 上限")
    if total_bytes >= 900 * 1024 * 1024:
        raise RuntimeError(f"校验失败: 总体积 {total_bytes / 1024 / 1024:.2f} MB 超过 900 MB 上限")

    summary = {
        "out_dir": out_dir,
        "prompts": len(prompts),
        "models": len(models),
        "results": total_results,
        "projects": project_count,
        "single_files": single_file_count,
        "normalized_non_ascii": normalized_non_ascii,
        "total_files": total_files,
        "total_mb": round(total_bytes / 1024 / 1024, 2),
        "max_file": max_file_rel,
        "max_file_mb": round(max_file_bytes / 1024 / 1024, 2),
        "json_kb": {k: round(v / 1024, 1) for k, v in json_sizes.items()},
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def _run_git(cwd: str, args: list[str], capture: bool = False) -> subprocess.CompletedProcess:
    cmd = ["git"] + args
    return subprocess.run(cmd, cwd=cwd, check=True, text=True, capture_output=capture)


def publish_gh_pages(out_dir: str, repo_url: str, summary: dict) -> None:
    print(f"正在从隔离目录 {out_dir} 发布 gh-pages 到 {repo_url} ...")
    git_dir = os.path.join(out_dir, ".git")
    if os.path.exists(git_dir):
        shutil.rmtree(git_dir)

    _run_git(out_dir, ["init"])
    _run_git(out_dir, ["checkout", "-B", "gh-pages"])
    _run_git(out_dir, ["config", "core.autocrlf", "false"])
    _run_git(out_dir, ["config", "core.longpaths", "true"])
    _run_git(out_dir, ["config", "http.postBuffer", "524288000"])

    # 确保临时仓库内有提交身份（不修改全局或主仓库配置）
    name_chk = subprocess.run(["git", "config", "user.name"], cwd=out_dir, text=True, capture_output=True)
    if name_chk.returncode != 0 or not name_chk.stdout.strip():
        _run_git(out_dir, ["config", "user.name", "samuel313669"])
    mail_chk = subprocess.run(["git", "config", "user.email"], cwd=out_dir, text=True, capture_output=True)
    if mail_chk.returncode != 0 or not mail_chk.stdout.strip():
        _run_git(out_dir, ["config", "user.email", "samuel313669@users.noreply.github.com"])

    _run_git(out_dir, ["add", "-A"])
    msg = (
        f"deploy: publish static showcase "
        f"({summary['prompts']} prompts, {summary['models']} models, "
        f"{summary['results']} results, {summary['total_mb']} MB)"
    )
    _run_git(out_dir, ["commit", "-m", msg])
    _run_git(out_dir, ["remote", "add", "origin", repo_url])
    _run_git(out_dir, ["push", "--force", "origin", "gh-pages"])
    print("gh-pages 推送完成。")


def main() -> None:
    default_out = os.path.join(tempfile.gettempdir(), "llm-compare-static-build", "pages")
    parser = argparse.ArgumentParser(description="构建并发布大模型评测展示台纯静态只读站点")
    parser.add_argument("--out", default=default_out, help="静态站点输出目录（默认位于系统临时目录）")
    parser.add_argument("--publish", action="store_true", help="构建完成后强制推送至孤立 gh-pages 分支")
    parser.add_argument("--repo-url", default=DEFAULT_REPO_URL, help="目标 GitHub 仓库地址")
    args = parser.parse_args()

    summary = build_static_site(args.out)
    if args.publish:
        publish_gh_pages(args.out, args.repo_url, summary)


if __name__ == "__main__":
    main()
