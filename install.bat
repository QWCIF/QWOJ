@echo off
chcp 65001 >nul
cd /d %~dp0
echo ========================================
echo   QWOJ 安装脚本（Windows）
echo ========================================

where python >nul 2>nul
if errorlevel 1 (
  echo [错误] 没有找到 Python。请先安装 Python 3.11 或更高版本，并勾选 Add to PATH。
  pause
  exit /b 1
)

if not exist .venv (
  echo [1/3] 创建虚拟环境...
  python -m venv .venv
)
call .venv\Scripts\activate.bat

echo [2/3] 安装后端依赖...
python -m pip install --upgrade pip -i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com
python -m pip install -r requirements.txt -i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com
if errorlevel 1 (
  echo [错误] 依赖安装失败，请检查网络。
  pause
  exit /b 1
)

if not exist .env (
  echo [3/3] 生成配置文件 .env...
  copy .env.example .env >nul
  echo 请打开 .env，填入 QWOJ_GITHUB_TOKEN 后重新运行 start.bat。
)

echo 初始化数据库...
python -c "from server import create_app; create_app(); print('数据库初始化完成')"

echo.
echo 安装完成。检查 .env 后双击 start.bat 启动。
pause
