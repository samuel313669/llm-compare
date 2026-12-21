@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动大模型统一评测展示台...
python src\server.py
pause
