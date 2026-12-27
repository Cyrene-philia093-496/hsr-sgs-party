@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ========================================================
echo   星穹列车 · 三国杀派对 (HSR x SGS) 纯本地一键启动器
echo ========================================================

set "PY_EXE="
if exist "%~dp0python_embed\python.exe" set "PY_EXE=%~dp0python_embed\python.exe"
if "%PY_EXE%"=="" if exist "%~dp0.venv\Scripts\python.exe" set "PY_EXE=%~dp0.venv\Scripts\python.exe"
if "%PY_EXE%"=="" (
  where python >nul 2>&1
  if %errorlevel%==0 set "PY_EXE=python"
)

if "%PY_EXE%"=="" (
  echo [错误] 未检测到 Python 3.10+ 环境。请先安装 Python 或下载含内置运行时的绿色整合包。
  pause
  exit /b 1
)

echo [1/2] 检查轻量 Web 依赖 (aiohttp)...
"%PY_EXE%" -c "import aiohttp" >nul 2>&1
if %errorlevel% neq 0 (
  echo 正在自动安装 aiohttp...
  "%PY_EXE%" -m pip install -r requirements.txt
)

echo [2/2] 启动游戏大厅服务 (http://127.0.0.1:8765) ...
echo 提示：首次启动若尚未下载本地 AI 模型，请在打开的网页右上角「模型中心」一键拉取！
start "" "http://127.0.0.1:8765/"
"%PY_EXE%" -u sgs_engine\play_ui_server.py --host 127.0.0.1 --port 8765 --llm-backend llama --llama-url http://127.0.0.1:8890

pause
