@echo off
chcp 65001 >nul
cd /d %~dp0
echo.
echo  まなびモンスター を うごかします
echo  ----------------------------------------
echo  このPCで見る:      http://localhost:8080
echo  タブレットで見る（同じWi-Fiにつなぐ）:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%b in ("%%a") do echo                      http://%%b:8080
echo.
echo  とめるときは この画面で Ctrl + C
echo  ----------------------------------------
python tools/serve.py 8080
