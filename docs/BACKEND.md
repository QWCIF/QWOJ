# QWOJ 后端部署与运维

后端使用 **FastAPI + SQLAlchemy + SQLite**，与前端同一个进程托管静态文件，适合比赛现场的单机部署。
评测由 QWOI 执行：默认走 GitHub Actions（`repository_dispatch`），也支持在 Linux 上直接调用
`qwoi/scripts/run_tests.py` 做本地评测。

## 架构

```
浏览器（Vue 3）
   │  /api/*
   ▼
QWOJ 后端（FastAPI，:5000）
   ├── SQLite：用户 / 题目缓存 / 比赛 / 提交 / 公告
   ├── 题库同步：qwoi-problems（本地目录或 GitHub Contents API）
   └── 评测 worker（后台线程）
         ├── github 模式：repository_dispatch → 轮询 Actions run → 下载 result artifact
         └── local  模式：直接 subprocess 调 qwoi/scripts/run_tests.py
```

## 目录

```
backend/
├── app.py                 # create_app()：路由、CORS、SPA、worker 生命周期
├── config.py              # 环境变量 -> Settings，生产环境配置校验
├── db.py                  # SQLite 引擎/会话（内存库使用 StaticPool）
├── models.py              # 用户/题目/比赛/提交/公告
├── schemas.py             # 请求体模型
├── security.py            # PBKDF2 口令、JWT、鉴权依赖
├── serializers.py         # 模型 -> 前端 JSON
├── errors.py              # 统一 {code,message,data} 错误
├── seed.py                # 首次启动创建管理员与欢迎公告
├── worker.py              # JudgeWorker 线程
├── routes/                # auth/problems/contests/judge/submissions/users/...
├── services/
│   ├── statement.py       # 题面 Markdown 解析（输入/输出/样例/提示）
│   ├── problems_sync.py   # 题库扫描与 upsert
│   ├── github.py          # GitHub REST 客户端 + artifact 解压
│   ├── judge.py           # 分发、轮询、结果落库
│   └── scoring.py         # 比赛 IOI 榜单 / 全站榜
```

## 本地开发（Linux）

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# 编辑 .env：至少设置 QWOJ_SECRET_KEY / QWOJ_ADMIN_PASSWORD
# 本地评测模式：
#   QWOJ_JUDGE_MODE=local
#   QWOJ_QWOI_DIR=/path/to/qwoi
#   QWOJ_PROBLEMS_DIR=/path/to/qwoi-problems
python run.py            # http://127.0.0.1:5000
npm ci && npm run dev    # 前端 http://localhost:5173，/api 代理到 5000
```

首次启动会自动建表、创建 `QWOJ_ADMIN_USERNAME`（默认 admin）账号和欢迎公告；
账号密码由 `.env` 决定，修改后用新密码登录，旧的不会自动改。

## 生产部署（Windows 单机）

1. 安装 Python 3.11+（勾选 Add to PATH）。
2. 双击 `install.bat`：创建 `.venv`、装依赖、生成 `.env`、初始化数据库。
3. 编辑 `.env`：
   - `QWOJ_ENV=production`
   - `QWOJ_SECRET_KEY` / `QWOJ_ADMIN_PASSWORD` 改成随机值（否则拒绝启动）
   - `QWOJ_GITHUB_TOKEN`：见下方权限
   - `QWOJ_JUDGE_MODE=github`
4. 构建前端（有 Node.js 的机器）：`npm ci && npm run build`，把 `dist/` 放到项目根目录。
   没有 Node.js 时在开发机构建后整体复制 `dist/`。
5. 双击 `start.bat`，浏览器打开 `http://服务器IP:5000`。

### GitHub token 权限

| 仓库 | 权限 | 用途 |
| --- | --- | --- |
| `QWCIF/qwoi` | Contents: Read and write；Actions: Read | 触发 `repository_dispatch`、读 run / artifact |
| `QWCIF/qwoi-problems` | Contents: Read | 同步题库 |

> token 只能放在服务端 `.env`，绝不能出现在 `VITE_*` 变量里（会被打包进浏览器 bundle）。
> 如果现场完全离线，可把题库克隆到本机并设置 `QWOJ_PROBLEMS_DIR`，但 GitHub 评测仍需联网。

### 开机自启（可选）

```bat
nssm install QWOJ "C:\qwoj\start.bat"
nssm set QWOJ AppDirectory "C:\qwoj"
nssm start QWOJ
```

也可以把 `start.bat` 快捷方式放进「启动」文件夹或用任务计划程序。

## 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `QWOJ_ENV` | `development` / `production` | development |
| `QWOJ_SECRET_KEY` | JWT 签名密钥（生产必须 ≥16 字节随机串） | 开发默认值 |
| `QWOJ_DATABASE_URL` | 数据库连接 | `sqlite:///./qwoj.db` |
| `QWOJ_ADMIN_USERNAME` / `QWOJ_ADMIN_PASSWORD` | 初始管理员 | admin / admin123 |
| `QWOJ_ALLOW_REGISTRATION` | 是否允许学生自助注册 | true |
| `QWOJ_TOKEN_HOURS` | 登录有效期（小时） | 12 |
| `QWOJ_JUDGE_ENABLED` | 是否开放评测 | true |
| `QWOJ_JUDGE_MODE` | `github` / `local` | github |
| `QWOJ_JUDGE_WORKER_ENABLED` | 是否启动后台 worker | true |
| `QWOJ_JUDGE_POLL_INTERVAL` | 轮询间隔（秒） | 5 |
| `QWOJ_JUDGE_TIMEOUT` | 单次评测总超时（秒） | 900 |
| `QWOJ_MAX_SOURCE_BYTES` | 源码上限（字节，base64 前） | 40960 |
| `QWOJ_MIN_SUBMIT_INTERVAL` | 同一用户提交最小间隔（秒） | 3 |
| `QWOJ_GITHUB_TOKEN` | 服务端 GitHub token | 空 |
| `QWOJ_GITHUB_API` | GitHub API 地址 | `https://api.github.com` |
| `QWOJ_QWOI_REPO` | 评测机仓库 | `QWCIF/qwoi` |
| `QWOJ_PROBLEMS_REPO` / `QWOJ_PROBLEMS_REF` | 题库仓库/分支 | `QWCIF/qwoi-problems` / main |
| `QWOJ_PROBLEMS_DIR` | 本地题库目录（优先于 GitHub） | 空 |
| `QWOJ_QWOI_DIR` | local 模式下的 qwoi 仓库路径 | 空 |
| `QWOJ_CORS_ORIGINS` | 允许的前端来源（逗号分隔） | localhost:5173 |
| `QWOJ_HOST` / `QWOJ_PORT` | 监听地址/端口 | 127.0.0.1 / 5000 |
| `QWOJ_DIST_DIR` | 前端 dist 目录 | `<repo>/dist` |

> 源码上限默认 40KB，是因为 GitHub `repository_dispatch` 的 JSON 总量上限是 **64KB**，
> base64 会放大 4/3；40KB 源码约 54KB base64，加字段仍在限制内。

## 题库同步

题目唯一来源是 `QWCIF/qwoi-problems`，QWOJ 不提供改题接口（`POST/PUT/DELETE /api/problems`
一律返回 409）。

- 管理员在「题目管理」点「同步题库」，或调用 `POST /api/problems/sync`；
- 本地有克隆时（`QWOJ_PROBLEMS_DIR`）直接读文件系统，否则用 GitHub Contents API；
- 目录约定：`<TASK>/` 全语言共用，`cpp/<TASK>/` 仅 C++14，`py/<TASK>/` 仅 Python 3；
- 同步会解析 `meta.yml`、`<TASK>.md`，把题面拆成 描述 / 输入格式 / 输出格式 / 样例 / 提示，
  并读取 `checker`（SPJ）配置用于展示；
- `tests/`、`*.in`、`*.ans` 不会被读取，也不会通过任何接口返回；
- 题目的 `id` 在数据库内稳定，重新同步不会变化；题库已删除且无人提交的题目会被清理。

## 评测流程

### github 模式（生产默认）

1. 前端 `POST /api/judge/submissions`，源码 base64。
2. 后端校验用户、题目、语言、比赛时间/名单/语言、源码大小与频率。
3. 后端起后台调用 `POST /repos/QWCIF/qwoi/dispatches`，`client_payload` 带
   `lang / task / player / source_content / submission_id / problem_repo / problem_ref`。
4. worker 每 `QWOJ_JUDGE_POLL_INTERVAL` 秒：
   - 用 `sub <submission_id> (` 匹配 run-name，绑定 Actions run；
   - run 状态 `queued/in_progress/completed` 映射为 `pending/judging/terminal`；
   - 完成后下载 `result-u<id>-<task>-<run>` artifact，解析 `result.json`；
5. 前端轮询 `/api/judge/submissions/:id/status`，终态后读 `/api/judge/submissions/:id/result`。

失败、workflow 失败、artifact 缺失、超时都会落到 `system_error` 并写入可展示的 IE 结果，
不会无限轮询。

### local 模式（Linux 开发/自测）

`QWOJ_JUDGE_MODE=local` 时 worker 直接执行：

```bash
python qwoi/scripts/run_tests.py \
  --lang <cpp14|py> --task <TASK> --player u<userId> \
  --source <tmp>/main.cpp --out <tmp>/result.json \
  --problems <QWOJ_PROBLEMS_DIR 或 qwoi/problems>
```

结果解析、状态映射与 github 模式完全一致。Windows 上没有 `preexec_fn`，local 模式不适用；
现场请用 github 模式。

### 状态映射

`AC/WA/TLE/MLE/RE/CE/IE → accepted/wrong_answer/time_limit_exceeded/memory_limit_exceeded/runtime_error/compile_error/system_error`

## 比赛与计分

- 赛制目前实现 **IOI**：每题取该用户在该题的最高分，总分求和；
- 封榜：`freezeAt` 之后、比赛结束前的提交不计入榜单，榜单接口返回 `frozen: true`；
- 同分排序：最后一次得分时间更早者靠前，再按用户 ID；
- 报名：`POST /contests/:id/register`；管理员也可以通过「参赛名单」批量添加；
- 榜单：`GET /api/contests/:id/rank`；
- 成绩导出：`GET /api/contests/:id/export.csv`（管理员，UTF-8 BOM，Excel 直接打开）。

## 管理后台

- **题目管理**：只读列表 + 同步题库 + SPJ 标记；
- **比赛管理**：CRUD、题目选择、语言限制、封榜时间、参赛名单、成绩导出；
- **用户管理**：CRUD、CSV 批量导入（支持中英文表头，字段见下）；
- **公告 / 提交记录**：常规管理。

CSV 表头（中英文均可）：

```csv
username,password,nickname,real_name,student_no,class_name
alice,123456,Alice,张三,2026001,高一1班
```

`username` 必填，密码为空默认 `123456`；重复用户名计入 skipped。

## 数据库

- 默认 SQLite 文件 `qwoj.db`，可用 `QWOJ_DATABASE_URL` 指向其他路径；
- 启动时 `create_all()`，**不做迁移**：升级后如改了表结构需要手工迁移或重建；
- 备份：停服后复制 `qwoj.db`（WAL 模式还会生成 `-wal`/`-shm`，建议停服或用
  `sqlite3 qwoj.db ".backup backup.db"`）。

## 检查与构建

```bash
ruff check backend run.py   # 后端代码检查
npm run typecheck           # 前端类型检查
npm run lint                # 前端 ESLint
npm run build               # 前端生产构建
```

## 排错

| 现象 | 排查 |
| --- | --- |
| 启动即报「生产环境配置不安全/不完整」 | 换掉 `QWOJ_SECRET_KEY` / `QWOJ_ADMIN_PASSWORD`，补 token |
| 提交后立刻 `system_error` | token 是否有 qwoi 的 Contents 写权限；QWOI workflow 是否在默认分支 |
| 一直 `pending` | Actions 是否排队；token 是否有 Actions 读权限 |
| 同步题库 403/404 | token 对 qwoi-problems 是否有 Contents 读权限；仓库名/分支是否正确 |
| 页面 404 | 是否已 `npm run build` 并把 `dist/` 放到项目根目录 |
| 登录后立刻失效 | `QWOJ_SECRET_KEY` 是否每次启动变化 |
| 提交报「源码超过大小限制」 | 上限 40KB；调大需自行确认 GitHub 64KB payload 限制 |
| local 模式报「找不到评测脚本」 | `QWOJ_QWOI_DIR` 是否指向 qwoi 仓库根目录 |
| 榜单没有某学生 | 是否报名/在参赛名单；是否有比赛时间内的提交 |
