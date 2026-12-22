@echo off
chcp 65001
cd /d "%~dp0..\workspaces"
set cliname=doubao
set model=person-kimi-k3-1-pro-highspeed-261111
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
        @call %cliname% --model "%model%" --effort %effort% --permission-mode always_allow -p "请严格按 docs/plan.md 分阶段实现，每完成一个阶段先跑测试验证通过再进入下一阶段，独立模块可用 subagent 并行"
	echo %%i end
	cd ..

       )
)
