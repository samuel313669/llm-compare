@echo off
chcp 65001
cd /d "%~dp0..\workspaces"
set cliname=codex
set model=gpt-6.3-astra
set effort=medium
set preset=%cliname%-%model%-%effort%
echo 1 %preset%


for /f %%i in ('dir /b "%~dp0..\prompts\*.md"') do (

	if not exist "%preset%-%%~ni" (
	echo %preset%-%%~ni start

	@mkdir "%preset%-%%~ni"

	@mkdir "%preset%-%%~ni\docs"

	@cd "%preset%-%%~ni"
        copy "%~dp0..\prompts\%%i" docs\plan.md
        @call %cliname% exec -m "%model%" -c model_reasoning_effort=%effort% --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check "请严格按 docs/plan.md 分阶段实现，每完成一个阶段先跑测试验证通过再进入下一阶段，独立模块可用 subagent 并行"
	echo %%i end
	cd ..

       )
)
