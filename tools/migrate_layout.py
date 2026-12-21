#!/usr/bin/env python3
"""
单仓库分层目录迁移与回滚脚本（仅使用 Python 标准库）

用法:
  python tools/migrate_layout.py --dry-run       # 预演并校验所有 .bat 模板
  python tools/migrate_layout.py                 # 执行迁移、备份并生成清单
  python tools/migrate_layout.py --retry-failed  # 补移清单中此前失败的项
  python tools/migrate_layout.py --rollback      # 按清单逆序回滚并还原备份
"""

import argparse
import json
import os
import re
import shutil
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
BACKUP_DIR = os.path.join(SCRIPT_DIR, "migration_backup")
MANIFEST_PATH = os.path.join(SCRIPT_DIR, "migration_manifest.json")

KEEP_DIRS = {"results", "web", "src", "prompts", "presets", "workspaces", "config", "tools", "docs"}
LAUNCHER_BAT = "00-启动展示台.bat"
CONFIG_FILES = {"models.json", "models.example.json"}
PROMPT_RE = re.compile(r"^\d+-.+\.md$")
CHCP_LINE_RE = re.compile(r"(?im)^([ \t]*chcp[ \t]+65001[^\r\n]*)(\r\n|\n)")

TARGET_DIRS = ("src", "prompts", "presets", "workspaces", "config")


def plan_moves() -> dict:
    file_moves: list[tuple[str, str]] = []
    dir_moves: list[tuple[str, str]] = []
    remove_dirs: list[str] = []
    backup_files: list[str] = []
    skipped: list[str] = []

    for entry in sorted(os.listdir(ROOT_DIR)):
        full = os.path.join(ROOT_DIR, entry)
        if os.path.isfile(full):
            if PROMPT_RE.match(entry):
                file_moves.append((entry, f"prompts/{entry}"))
                backup_files.append(entry)
            elif entry == "READMEtxt":
                file_moves.append((entry, "prompts/READMEtxt"))
                backup_files.append(entry)
            elif entry.lower().endswith(".bat"):
                backup_files.append(entry)
                if entry != LAUNCHER_BAT:
                    file_moves.append((entry, f"presets/{entry}"))
            elif entry.lower().endswith(".py"):
                file_moves.append((entry, f"src/{entry}"))
                backup_files.append(entry)
            elif entry in CONFIG_FILES:
                file_moves.append((entry, f"config/{entry}"))
                backup_files.append(entry)
            elif entry == ".gitignore":
                backup_files.append(entry)
            else:
                skipped.append(entry)
        elif os.path.isdir(full):
            if entry == "dsh-patches":
                dir_moves.append((entry, "presets/dsh-patches"))
            elif entry == "__pycache__":
                remove_dirs.append(entry)
            elif entry in KEEP_DIRS or entry.startswith("."):
                skipped.append(f"{entry}/")
            else:
                dir_moves.append((entry, f"workspaces/{entry}"))

    return {
        "file_moves": file_moves,
        "dir_moves": dir_moves,
        "remove_dirs": remove_dirs,
        "backup_files": backup_files,
        "skipped": skipped,
    }


def transform_preset_bat(raw_bytes: bytes) -> tuple[bytes | None, list[str]]:
    """对 preset .bat 执行三处精确替换，任意一处次数不为 1 则报错并返回 None。"""
    errors: list[str] = []
    has_bom = raw_bytes.startswith(b"\xef\xbb\xbf")
    if has_bom:
        errors.append("存在 UTF-8 BOM")
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        return None, [f"UTF-8 解码失败: {exc}"]

    # 1. chcp 65001 行后插入 cd /d "%~dp0..\workspaces"
    chcp_matches = list(CHCP_LINE_RE.finditer(text))
    if len(chcp_matches) != 1:
        errors.append(f"chcp 65001 匹配次数={len(chcp_matches)} (期望 1)")
    else:
        m = chcp_matches[0]
        eol = m.group(2)
        text = text[: m.end()] + f'cd /d "%~dp0..\\workspaces"{eol}' + text[m.end() :]

    # 2. ('dir *.md /b') -> ('dir /b "%~dp0..\prompts\*.md"')
    old_dir = "('dir *.md /b')"
    new_dir = '(\'dir /b "%~dp0..\\prompts\\*.md"\')'
    cnt_dir = text.count(old_dir)
    if cnt_dir != 1:
        errors.append(f"dir 通配匹配次数={cnt_dir} (期望 1)")
    else:
        text = text.replace(old_dir, new_dir, 1)

    # 3. copy ..\%%i docs\plan.md -> copy "%~dp0..\prompts\%%i" docs\plan.md
    old_copy = r"copy ..\%%i docs\plan.md"
    new_copy = r'copy "%~dp0..\prompts\%%i" docs\plan.md'
    cnt_copy = text.count(old_copy)
    if cnt_copy != 1:
        errors.append(f"copy 命令匹配次数={cnt_copy} (期望 1)")
    else:
        text = text.replace(old_copy, new_copy, 1)

    if errors:
        return None, errors
    return text.encode("utf-8"), []


def transform_launcher_bat(raw_bytes: bytes) -> tuple[bytes | None, list[str]]:
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        return None, [f"UTF-8 解码失败: {exc}"]
    old = "python server.py"
    new = r"python src\server.py"
    cnt = text.count(old)
    if cnt != 1:
        return None, [f"python server.py 匹配次数={cnt} (期望 1)"]
    return text.replace(old, new, 1).encode("utf-8"), []


def check_all_bats(preset_paths: list[tuple[str, str]], launcher_path: str) -> list[str]:
    issues: list[str] = []
    for name, path in preset_paths:
        raw = open(path, "rb").read()
        _, errs = transform_preset_bat(raw)
        if errs:
            issues.append(f"{name}: {'; '.join(errs)}")
    if os.path.isfile(launcher_path):
        raw = open(launcher_path, "rb").read()
        _, errs = transform_launcher_bat(raw)
        if errs:
            issues.append(f"{LAUNCHER_BAT}: {'; '.join(errs)}")
    return issues


def print_summary(plan: dict):
    fm = plan["file_moves"]
    dm = plan["dir_moves"]
    md_cnt = sum(1 for _, dst in fm if dst.startswith("prompts/") and dst.endswith(".md"))
    readme_cnt = sum(1 for _, dst in fm if dst == "prompts/READMEtxt")
    bat_cnt = sum(1 for _, dst in fm if dst.startswith("presets/") and dst.endswith(".bat"))
    py_cnt = sum(1 for _, dst in fm if dst.startswith("src/"))
    cfg_cnt = sum(1 for _, dst in fm if dst.startswith("config/"))
    ws_cnt = sum(1 for _, dst in dm if dst.startswith("workspaces/"))
    patch_cnt = sum(1 for _, dst in dm if dst == "presets/dsh-patches")
    print(f"根目录: {ROOT_DIR}")
    print(f"  prompts/*.md      : {md_cnt}")
    print(f"  prompts/READMEtxt : {readme_cnt}")
    print(f"  presets/*.bat     : {bat_cnt}")
    print(f"  presets/dsh-patch : {patch_cnt}")
    print(f"  src/*.py          : {py_cnt}")
    print(f"  config/*          : {cfg_cnt}")
    print(f"  workspaces/*      : {ws_cnt}")
    print(f"  删除目录          : {plan['remove_dirs']}")
    print(f"  备份文件数        : {len(plan['backup_files'])}")
    print(f"  保持原地          : {plan['skipped']}")


def run_dry_run():
    plan = plan_moves()
    print("[DRY-RUN] 迁移计划统计：")
    print_summary(plan)
    preset_paths = [
        (src, os.path.join(ROOT_DIR, src))
        for src, dst in plan["file_moves"]
        if dst.startswith("presets/") and dst.endswith(".bat")
    ]
    launcher_path = os.path.join(ROOT_DIR, LAUNCHER_BAT)
    issues = check_all_bats(preset_paths, launcher_path)
    if issues:
        print(f"\n[警告] 发现 {len(issues)} 个 .bat 模板检查异常：")
        for it in issues:
            print(f"  - {it}")
        sys.exit(2)
    print(f"\n[OK] 全部 {len(preset_paths)} 个 preset .bat 及 {LAUNCHER_BAT} 均通过精确替换校验。")


def run_migrate():
    plan = plan_moves()
    print("准备执行迁移：")
    print_summary(plan)

    # 先校验全部 .bat 模板，有问题不执行移动
    preset_paths = [
        (src, os.path.join(ROOT_DIR, src))
        for src, dst in plan["file_moves"]
        if dst.startswith("presets/") and dst.endswith(".bat")
    ]
    launcher_path = os.path.join(ROOT_DIR, LAUNCHER_BAT)
    issues = check_all_bats(preset_paths, launcher_path)
    if issues:
        print(f"\n[中止] 发现 {len(issues)} 个 .bat 模板异常，未执行任何修改：")
        for it in issues:
            print(f"  - {it}")
        sys.exit(2)

    # 1. 创建目标目录与备份目录
    for d in TARGET_DIRS:
        os.makedirs(os.path.join(ROOT_DIR, d), exist_ok=True)
    os.makedirs(BACKUP_DIR, exist_ok=True)

    backed_up: list[str] = []
    for fname in plan["backup_files"]:
        src_p = os.path.join(ROOT_DIR, fname)
        dst_p = os.path.join(BACKUP_DIR, fname)
        shutil.copy2(src_p, dst_p)
        backed_up.append(fname)
    print(f"\n[1/4] 已备份 {len(backed_up)} 个文件到 {os.path.relpath(BACKUP_DIR, ROOT_DIR)}")

    # 2. 执行移动（os.rename）
    moved: list[dict] = []
    failed: list[dict] = []
    all_moves = plan["file_moves"] + plan["dir_moves"]
    for src_rel, dst_rel in all_moves:
        src_p = os.path.join(ROOT_DIR, src_rel)
        dst_p = os.path.join(ROOT_DIR, *dst_rel.split("/"))
        try:
            if os.path.exists(dst_p):
                raise FileExistsError(f"目标已存在: {dst_rel}")
            os.rename(src_p, dst_p)
            moved.append({"src": src_rel, "dst": dst_rel})
        except Exception as exc:
            failed.append({"src": src_rel, "dst": dst_rel, "error": str(exc)})

    removed: list[str] = []
    for d in plan["remove_dirs"]:
        dp = os.path.join(ROOT_DIR, d)
        try:
            shutil.rmtree(dp)
            removed.append(d)
        except Exception as exc:
            failed.append({"src": d, "dst": "<removed>", "error": str(exc)})

    manifest = {
        "root_dir": ROOT_DIR,
        "moved": moved,
        "removed": removed,
        "backup_files": backed_up,
        "failed": failed,
    }
    with open(MANIFEST_PATH, "w", encoding="utf-8", newline="\n") as fp:
        json.dump(manifest, fp, ensure_ascii=False, indent=2)
    print(f"[2/4] 已移动 {len(moved)} 项，删除 {len(removed)} 项，失败 {len(failed)} 项；清单已写入 {os.path.relpath(MANIFEST_PATH, ROOT_DIR)}")

    # 3. 改写 presets/*.bat
    bat_ok = 0
    bat_err: list[str] = []
    for item in moved:
        dst_rel = item["dst"]
        if not (dst_rel.startswith("presets/") and dst_rel.endswith(".bat")):
            continue
        p = os.path.join(ROOT_DIR, *dst_rel.split("/"))
        raw = open(p, "rb").read()
        updated, errs = transform_preset_bat(raw)
        if errs or updated is None:
            bat_err.append(f"{dst_rel}: {'; '.join(errs)}")
            continue
        with open(p, "wb") as fp:
            fp.write(updated)
        bat_ok += 1
    print(f"[3/4] 已改写 presets/*.bat: 成功 {bat_ok} 个，失败 {len(bat_err)} 个")
    for e in bat_err:
        print(f"  - {e}")

    # 4. 改写 00-启动展示台.bat
    if os.path.isfile(launcher_path):
        raw = open(launcher_path, "rb").read()
        updated, errs = transform_launcher_bat(raw)
        if errs or updated is None:
            print(f"[4/4] [失败] {LAUNCHER_BAT}: {'; '.join(errs)}")
        else:
            with open(launcher_path, "wb") as fp:
                fp.write(updated)
            print(f"[4/4] 已改写 {LAUNCHER_BAT}")

    if failed:
        print("\n[失败明细]")
        for f in failed:
            print(f"  - {f['src']} -> {f['dst']}: {f['error']}")
        sys.exit(1)
    if bat_err:
        sys.exit(1)


def run_rollback():
    if not os.path.isfile(MANIFEST_PATH):
        print(f"[错误] 未找到迁移清单: {MANIFEST_PATH}")
        sys.exit(1)
    manifest = json.load(open(MANIFEST_PATH, encoding="utf-8"))
    moved = manifest.get("moved") or []
    failed: list[str] = []
    restored_moves = 0

    for item in reversed(moved):
        src_p = os.path.join(ROOT_DIR, *item["dst"].split("/"))
        dst_p = os.path.join(ROOT_DIR, *item["src"].split("/"))
        if not os.path.exists(src_p):
            continue
        try:
            os.makedirs(os.path.dirname(dst_p), exist_ok=True)
            if os.path.exists(dst_p):
                if os.path.isfile(dst_p):
                    os.remove(dst_p)
                else:
                    raise FileExistsError(f"目标目录已存在: {dst_p}")
            os.rename(src_p, dst_p)
            restored_moves += 1
        except Exception as exc:
            failed.append(f"{item['dst']} -> {item['src']}: {exc}")

    restored_backups = 0
    if os.path.isdir(BACKUP_DIR):
        for fname in sorted(os.listdir(BACKUP_DIR)):
            bp = os.path.join(BACKUP_DIR, fname)
            if os.path.isfile(bp):
                shutil.copy2(bp, os.path.join(ROOT_DIR, fname))
                restored_backups += 1

    # 删除迁移新增文件
    for extra in (os.path.join("src", "paths.py"), "README.md"):
        ep = os.path.join(ROOT_DIR, extra)
        if os.path.isfile(ep):
            os.remove(ep)
            print(f"已删除新增文件: {extra}")

    # 清理空目录
    for d in TARGET_DIRS:
        dp = os.path.join(ROOT_DIR, d)
        if os.path.isdir(dp):
            try:
                if not os.listdir(dp):
                    os.rmdir(dp)
                    print(f"已删除空目录: {d}/")
            except Exception as exc:
                failed.append(f"清理 {d}/ 失败: {exc}")

    print(f"回滚完成：移回 {restored_moves} 项，还原备份 {restored_backups} 个文件，失败 {len(failed)} 项")
    if failed:
        for e in failed:
            print(f"  - {e}")
        sys.exit(1)


def run_retry_failed():
    if not os.path.isfile(MANIFEST_PATH):
        print(f"[错误] 未找到迁移清单: {MANIFEST_PATH}")
        sys.exit(1)
    manifest = json.load(open(MANIFEST_PATH, encoding="utf-8"))
    failed_items = manifest.get("failed") or []
    if not failed_items:
        print("清单中没有待补移的失败项。")
        return
    moved = manifest.setdefault("moved", [])
    still_failed: list[dict] = []
    retried_ok = 0
    for item in failed_items:
        src_rel = item["src"]
        dst_rel = item["dst"]
        if dst_rel == "<removed>":
            still_failed.append(item)
            continue
        src_p = os.path.join(ROOT_DIR, *src_rel.split("/"))
        dst_p = os.path.join(ROOT_DIR, *dst_rel.split("/"))
        if not os.path.exists(src_p):
            if os.path.exists(dst_p):
                print(f"已存在目标（跳过）: {src_rel} -> {dst_rel}")
                moved.append({"src": src_rel, "dst": dst_rel})
                continue
            print(f"源路径已不存在（跳过）: {src_rel}")
            continue
        try:
            os.makedirs(os.path.dirname(dst_p), exist_ok=True)
            if os.path.exists(dst_p):
                raise FileExistsError(f"目标已存在: {dst_rel}")
            os.rename(src_p, dst_p)
            moved.append({"src": src_rel, "dst": dst_rel})
            retried_ok += 1
            print(f"补移成功: {src_rel} -> {dst_rel}")
        except Exception as exc:
            still_failed.append({"src": src_rel, "dst": dst_rel, "error": str(exc)})
            print(f"补移失败: {src_rel} -> {dst_rel}: {exc}")

    manifest["failed"] = still_failed
    with open(MANIFEST_PATH, "w", encoding="utf-8", newline="\n") as fp:
        json.dump(manifest, fp, ensure_ascii=False, indent=2)
    print(f"补移汇总: 成功 {retried_ok} 项，仍失败 {len(still_failed)} 项")
    if still_failed:
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description="单仓库分层目录迁移与回滚脚本")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--dry-run", action="store_true", help="只预演计划并校验 .bat")
    group.add_argument("--retry-failed", action="store_true", help="补移清单中此前失败的项")
    group.add_argument("--rollback", action="store_true", help="按清单回滚并还原备份")
    args = parser.parse_args()

    if args.dry_run:
        run_dry_run()
    elif args.retry_failed:
        run_retry_failed()
    elif args.rollback:
        run_rollback()
    else:
        run_migrate()


if __name__ == "__main__":
    main()
