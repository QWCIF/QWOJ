# QWOJ 后端部署与接口说明

后端使用 Flask + SQLite，前端构建产物由同一个进程托管，适合放在比赛现场的 Windows 单机上运行。

## 目录

- `server/`：Flask 应用
  - `api/`：认证、题目、题库代理、提交、评测、比赛、榜单、公告、用户
  - `services/`：GitHub 客户端、题库同步、评测 worker、IOI 计分
  - `models.py`：数据表
- `run.py`：开发模式启动（Flask 自带服务器）
- `serve.py`：生产模式启动（waitress，Windows 可用）
- `install.bat` / `start.bat`：Windows 一键安装与启动

## 首次部署（Windows）

1. 安装 Python 3.11+，安装时勾选 **Add Python to PATH**。
2. 双击 `install.bat`。它会创建 `.venv`、安装依赖、生成 `.env`、初始化数据库。
3. 打开 `.env`，至少填写：
   - `QWOJ_GITHUB_TOKEN`：对 `QWCIF/qwoi` 有 `Contents: Read and write`、`Actions: Read`，对 `QWCIF/qwoi-problems` 有 `Contents: Read`
   - `QWOJ_SECRET_KEY` / `QWOJ_JWT_SECRET`：改成随机长字符串
   - `QWOJ_ADMIN_PASSWORD`：改掉默认密码
4. 双击 `start.bat`，浏览器打开 `http://服务器IP:5000`。

前端有两种部署方式：

- 现场机器有 Node.js：在项目根目录执行 `npm ci`、`npm run build`，生成 `dist/`。
- 现场机器没有 Node.js：在开发机执行 `npm run build`，把整个 `dist/` 文件夹复制到项目根目录。

没有 `dist/` 时，后端只提供 API，不提供页面。

## 开机自启（可选）

用 NSSM 把 `start.bat` 注册为 Windows 服务：

```bat
nssm install QWOJ "C:\qwoj\start.bat"
nssm set QWOJ AppDirectory "C:\qwoj"
nssm start QWOJ
```

也可以把 `start.bat` 的快捷方式放进“启动”文件夹，或用任务计划程序设置为开机运行。

## 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `QWOJ_SECRET_KEY` | Flask 密钥 | dev 值，必须改 |
| `QWOJ_JWT_SECRET` | JWT 签名密钥 | 同上 |
| `QWOJ_DATABASE_URL` | 数据库连接 | `sqlite:///qwoj.db` |
| `QWOJ_GITHUB_TOKEN` | 服务端 GitHub token | 空 |
| `QWOJ_QWOI_REPO` | 评测机仓库 | `QWCIF/qwoi` |
| `QWOJ_PROBLEMS_REPO` | 题库仓库 | `QWCIF/qwoi-problems` |
| `QWOJ_PROBLEMS_REF` | 题库分支 | `main` |
| `QWOJ_JUDGE_ENABLED` | 是否真正触发评测 | `true` |
| `QWOJ_JUDGE_POLL_INTERVAL` | 轮询间隔（秒） | `5` |
| `QWOJ_JUDGE_TIMEOUT` | 单次评测超时（秒） | `900` |
| `QWOJ_MAX_SOURCE_BYTES` | 源码大小上限 | `262144` |
| `QWOJ_ADMIN_USERNAME` | 初始管理员 | `admin` |
| `QWOJ_ADMIN_PASSWORD` | 初始管理员密码 | `admin123` |
| `QWOJ_HOST` / `QWOJ_PORT` | 监听地址/端口 | `0.0.0.0` / `5000` |

## 题库同步

题库不在本仓库。管理员登录后台，在“题目管理”点“同步题库”，或调用：

```bash
curl -X POST http://127.0.0.1:5000/api/problems/sync \
  -H "Authorization: Bearer <admin-token>"
```

同步会读取 `QWCIF/qwoi-problems` 的目录、`meta.yml` 和题面 Markdown，写入本地缓存。`tests/` 与 `.in/.ans` 不会通过任何接口返回。

题库目录约定：

```
<TASK>/            所有语言共用
cpp/<TASK>/        C++17 专用
py/<TASK>/         Python 专用
```

题目 ID 由任务名稳定生成，重启或重新同步不会变化。

## 评测流程

1. 前端提交到 `POST /api/judge/submissions`（源码 base64）。
2. 后端校验题目、语言、比赛时间、参赛资格，创建提交记录。
3. 后端调用 `POST /repos/QWCIF/qwoi/dispatches`，payload 带 `submission_id`。
4. 后台线程按 `run-name` 中的 `sub <submission_id>` 绑定 Actions run。
5. run 完成后下载 `result-*` artifact，解析 `result.json`，更新分数和状态。
6. 前端轮询 `/api/judge/submissions/:id/status`，终态后读 `/api/judge/submissions/:id/result`。

失败、workflow 失败、artifact 缺失、超时都会落到 `system_error`，不会无限轮询。

## 计分

`/api/contests/:id/rank` 按 IOI 规则实时计算：

- 只统计该比赛内、已完成的提交；
- 每人每题取最高分；
- 总分为各题最高分之和；
- 同分按最后一次得分时间升序，再按用户 ID；
- `solvedCount` 按满分题数统计。

成绩导出：`GET /api/contests/:id/export.csv`（管理员），UTF-8 BOM，Excel 可直接打开。

## 常用接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/problem-source/problems` | 题目列表 |
| GET | `/api/problem-source/problems/:id` | 题目详情 |
| POST | `/api/problems/sync` | 同步题库（管理员） |
| POST | `/api/judge/submissions` | 提交评测 |
| GET | `/api/judge/submissions/:id/status` | 轮询状态 |
| GET | `/api/judge/submissions/:id/result` | 原始 QWOI 结果 |
| GET | `/api/contests/:id/rank` | IOI 榜单 |
| GET | `/api/contests/:id/export.csv` | 成绩导出 |
| POST | `/api/users/import` | CSV 导入考生 |

## 考生 CSV 格式

表头支持中文或英文：

```csv
username,password,nickname,real_name,student_no,class_name
alice,123456,Alice,张三,2026001,高一1班
```

`username` 必填，其余可空；密码为空时默认 `123456`。

## 故障排查

| 现象 | 检查 |
| --- | --- |
| 提交后立刻 `system_error` | `.env` 里 token 是否配置、是否有 qwoi 的 Contents 写权限 |
| 一直 `pending` | GitHub Actions 是否在排队；token 是否有 Actions 读权限 |
| 同步题库 403 | token 对 `qwoi-problems` 是否有 Contents 读权限 |
| 页面 404 | 是否已构建 `dist/` 并放在项目根目录 |
| 登录后立刻失效 | `QWOJ_JWT_SECRET` 是否每次启动变化 |
