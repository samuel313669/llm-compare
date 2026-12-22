@echo off
chcp 65001
cd /d "%~dp0..\workspaces"
set cliname=doubao
set model=person-deepseek-v4-1-flash-261214
set effort=max
echo 1 %model%


for /f %%i in ('dir /b "%~dp0..\prompts\*.md"') do (

	if not exist %cliname%-%model%-%%~ni (
	echo %cliname%-%model%-%%~ni start
	
	@mkdir "%cliname%-%model%-%%~ni"

	@mkdir "%cliname%-%model%-%%~ni\docs"

	@cd "%cliname%-%model%-%%~ni"
        copy "%~dp0..\prompts\%%i" docs\plan.md
       @doubao --model  "%model%" --effort %effort%  --permission-mode always_allow -p "请严格按 docs/plan.md 分阶段实现，每完成一个阶段先跑测试验证通过再进入下一阶段，独立模块可用 subagent 并行"
	echo %%i end
	cd ..

       )
)