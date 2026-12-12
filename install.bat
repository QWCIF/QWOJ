@echo off
chcp 65001 >nul
cd /d %~dp0
echo ========================================
echo   QWOJ 安装脚本（Windows / FastAPI）
echo ========================================

where python >nul 2>nul
if errorlevel 1 (
  echo [错误] 没有找到 Python。请安装 Python 3.11+ 并勾选 Add Python to PATH。
  pause
  exit /b 1
)

if not exist .venv (
  echo [1/4] 创建虚拟环境...
  python -m venv .venv
)
call .venv\Scripts\activate.bat

echo [2/4] 安装后端依赖...
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if errorlevel 1 (
  echo [错误] 依赖安装失败，请检查网络。
  pause
  exit /b 1
)

if not exist .env (
  echo [3/4] 生成 .env ...
  copy .env.example .env >nul
  echo     请打开 .env 填写 QWOJ_GITHUB_TOKEN / QWOJ_SECRET_KEY / QWOJ_ADMIN_PASSWORD。
)

echo [4/4] 初始化数据库...
python -c "from backend.app import create_app; create_app(); print('数据库初始化完成')"
if errorlevel 1 (
  echo [错误] 初始化失败，请检查 .env。
  pause
  exit /b 1
)

echo.
echo 后端安装完成。前端页面二选一：
echo   A. 本机有 Node.js：npm ci ^&^& npm run build
echo   B. 在别的机器 build 后，把 dist\ 整个复制到本目录
echo.
echo 然后双击 start.bat 启动，浏览器访问 http://本机IP:5000
pause
