"""单仓库分层布局统一路径定义（仅使用标准库）。"""

import os

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SRC_DIR)

PROMPTS_DIR = os.path.join(ROOT_DIR, "prompts")
PRESETS_DIR = os.path.join(ROOT_DIR, "presets")
WORKSPACES_DIR = os.path.join(ROOT_DIR, "workspaces")
RESULTS_DIR = os.path.join(ROOT_DIR, "results")
WEB_DIR = os.path.join(ROOT_DIR, "web")
CONFIG_DIR = os.path.join(ROOT_DIR, "config")

MODELS_CONFIG_PATH = os.path.join(CONFIG_DIR, "models.json")
MODELS_EXAMPLE_PATH = os.path.join(CONFIG_DIR, "models.example.json")
SCORES_PATH = os.path.join(RESULTS_DIR, "scores.json")
CURSORBENCH_PATH = os.path.join(RESULTS_DIR, "cursorbench.json")
ARTIFICIAL_ANALYSIS_PATH = os.path.join(RESULTS_DIR, "artificialanalysis.json")
