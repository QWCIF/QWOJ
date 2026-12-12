# QWOJ

> 校内编程比赛与日常训练的在线评测平台 —— 前端、后端、评测链路一体。

学生在线刷题、参加比赛、查看评测结果与 IOI 排行榜；教师/管理员维护比赛、参赛名单、
用户与公告。题目来自私有题库仓库 [`QWCIF/qwoi-problems`](https://github.com/QWCIF/qwoi-problems)，
评测由 [`QWCIF/qwoi`](https://github.com/QWCIF/qwoi) 执行（GitHub Actions 或本机脚本）。

- **前端**：Vue 3 + Vite + TypeScript + Element Plus + Monaco
- **后端**：FastAPI + SQLAlchemy + SQLite（单进程同时托管 API 与前端静态文件）
- **评测**：`repository_dispatch` 触发 QWOI → 轮询 Actions run → 下载 `result.json` 落库
- **支持语言**：C++14、Python 3（题库中带 `checker` 的题目自动走 SPJ）

## 当前状态

前后端已联调通过，并在本机用真实题库完成端到端验证：

- 题库同步 7 道题（C1~C3、P1~P3、TEST），语言/限制/分值/题面解析正确；
- 登录 → 比赛报名 → 题目页写代码 → 提交 → QWOI 本地评测 → 结果面板（AC 100 分、逐点耗时/内存）→ IOI 榜单（100 分、满分高亮）；
- 管理员题目同步、参赛名单、成绩 CSV 导出、用户批量导入均已实现；
- 前端 `vue-tsc`、`npm run lint`、`npm run build` 通过；GitHub Actions 真实链路已用服务端 token 实测通过（AC 100 分）。

> GitHub 模式已实测：repository_dispatch → 按 submission_id 绑定 run → 下载 artifact → 结果落库，
> 一次 TEST 题提交返回 AC 100 分（5 个测试点）。部署后仍建议用一场测试赛验收现场 token 与权限。

## 架构

```
浏览器（Vue 3，Element Plus / Monaco）
   │  /api/*（同一进程静态托管，开发时 Vite 代理到 :5000）
   ▼
QWOJ 后端（FastAPI，:5000）
   ├── SQLite：用户 / 题目缓存 / 比赛 / 参赛名单 / 提交 / 公告
   ├── 题库同步：QWCIF/qwoi-problems（本地目录或 GitHub Contents API）
   └── 评测 worker（后台线程）
         ├── github 模式：repository_dispatch → 轮询 Actions run → 下载 artifact
         └── local  模式：直接调用 qwoi/scripts/run_tests.py（Linux）
```

## 目录结构

```
QWOJ/
├── src/                      # 前端
│   ├── api/                  # 接口层（统一 {code,message,data} 信封）
│   ├── components/           # 通用组件（MarkdownRenderer / StatusTag / …）
│   ├── composables/          # 提交上传、状态轮询、结果解析
│   ├── layouts/              # 前台 / 管理后台布局
│   ├── mocks/                # 纯前端演示用 Mock（默认关闭）
│   ├── pages/                # 首页、比赛、题目、提交、排行榜、后台
│   ├── router/ stores/ styles/ types/ utils/
│   └── main.ts
├── backend/                  # 后端
│   ├── app.py                # create_app()：路由、CORS、SPA、worker 生命周期
│   ├── config.py db.py models.py schemas.py security.py
│   ├── routes/               # auth / problems / contests / judge / submissions / users / …
│   ├── services/             # statement / problems_sync / github / judge / scoring
│   ├── worker.py             # 评测轮询线程
│   └── cli.py                # python -m backend.cli sync|reset-admin|info
├── docs/
│   ├── BACKEND.md            # 部署、运维、环境变量、排错
│   ├── private-problem-repository.md
│   └── qwoi-judge-integration.md
├── run.py                    # python run.py
├── install.bat / start.bat   # Windows 一键安装 / 启动
├── requirements.txt
└── package.json / vite.config.ts
```

## 快速开始（Linux 开发）

### 1. 后端

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

编辑 `.env`（本地开发最小配置）：

```dotenv
QWOJ_SECRET_KEY=请换成随机长字符串
QWOJ_ADMIN_PASSWORD=请换成强密码
QWOJ_PROBLEMS_DIR=/path/to/qwoi-problems
QWOJ_JUDGE_MODE=local
QWOJ_QWOI_DIR=/path/to/qwoi
QWOJ_JUDGE_POLL_INTERVAL=1
```

```bash
python run.py            # http://127.0.0.1:5000
```

首次启动自动建表并创建管理员（`QWOJ_ADMIN_USERNAME`，默认 `admin`）。
同步题库也可以用命令行：

```bash
python -m backend.cli sync
python -m backend.cli info
```

### 2. 前端

```bash
npm ci
npm run dev              # http://localhost:5173，/api 代理到 127.0.0.1:5000
```

生产构建：`npm run build`（产物在 `dist/`，后端会自动托管）。

### 3. 本地评测

`QWOJ_JUDGE_MODE=local` 时，worker 直接执行
`qwoi/scripts/run_tests.py --lang <cpp14|py> --task <TASK> --player u<id> ... --problems <题库>`。
需要 Linux + 编译工具链；Windows 上请使用 github 模式（见下）。

## 生产部署（Windows 现场）

1. 安装 Python 3.11+（勾选 Add to PATH）。
2. 双击 `install.bat`：创建 `.venv`、装依赖、生成 `.env`、初始化数据库。
3. 编辑 `.env`：
   - `QWOJ_ENV=production`（会强制检查密钥强度）
   - `QWOJ_SECRET_KEY` / `QWOJ_ADMIN_PASSWORD` 换成随机值
   - `QWOJ_JUDGE_MODE=github`
   - `QWOJ_GITHUB_TOKEN=...`
4. 准备前端：有 Node.js 的机器执行 `npm ci && npm run build`，把 `dist/` 放到项目根目录。
5. 双击 `start.bat`，浏览器访问 `http://本机IP:5000`。

### GitHub token 权限

| 仓库 | 权限 | 用途 |
| --- | --- | --- |
| `QWCIF/qwoi` | Contents: Read and write；Actions: Read | 触发评测、读 run / artifact |
| `QWCIF/qwoi-problems` | Contents: Read | 同步题库 |

token 只放在服务端 `.env`。**绝不能**写进 `VITE_*` 变量（会被打包进浏览器 bundle）。
完整部署、开机自启、备份与排错见 [docs/BACKEND.md](docs/BACKEND.md)。

## 功能

### 学生

- 首页公告、近期比赛与站点统计；
- 题目列表（搜索 / 难度 / 通过率 / 个人作答状态）与题面（Markdown + KaTeX、样例、SPJ 标记）；
- Monaco 编辑器（C++14 / Python 3），支持导入本地代码文件；
- 提交 → 状态轮询（等待/评测中/终态）→ 结果面板（分数、逐点判定、耗时、内存、编译信息）；
- 提交记录、全站排行榜、比赛详情 / 报名 / IOI 排行榜（封榜提示）、个人中心。

### 管理员

- **题目管理**：只读列表 + 一键「同步题库」+ SPJ 标记（题目以题库仓库为准，后台不提供改题）；
- **比赛管理**：新建/编辑/删除、题目选择、支持语言、封榜时间、参赛名单（批量添加/移除）、成绩 CSV 导出；
- **用户管理**：CRUD、CSV 批量导入（中文/英文表头，重复用户名跳过）；
- **公告 / 提交记录**：常规管理。

## 评测流程

### github 模式（生产默认）

1. 前端 `POST /api/judge/submissions`（源码 base64）；
2. 后端校验登录、题目/语言、比赛时间、参赛名单、源码大小与频率；
3. 调用 `POST /repos/QWCIF/qwoi/dispatches`，payload 带 `submission_id`；
4. worker 每 5 秒拉一次 Actions run 列表，用 run-name 中的 `sub <submission_id> (` 精确绑定；
5. run 完成后下载 `result-u<id>-<task>-<run>` artifact，解析 `result.json` 落库；
6. 前端轮询 `/api/judge/submissions/:id/status`，终态读 `/result`。

> GitHub `repository_dispatch` 的 JSON 总大小上限是 **64KB**，base64 放大 4/3，
> 所以后端源码上限默认 40KB。

### local 模式（Linux 开发）

worker 直接调用 qwoi 脚本，结果解析与状态映射和 github 模式完全一致。

### SPJ

题库 `meta.yml` 写 `checker: checker.cpp`（或 `spj:`）即可启用自定义 checker：

- 支持 `.cpp/.cc/.cxx/.c`（编译）与 `.py`（解释执行）；
- 调用协议与 testlib 一致：`<checker> <input> <选手输出> <答案>`；
- 退出码 `0=AC`、`1/2=WA`、`7=部分分`、其它=评测器故障（IE）；
- 把 `testlib.h` 放在题目目录即可 `#include "testlib.h"`；
- 详细规则见 [qwoi README](https://github.com/QWCIF/qwoi) 的「SPJ / 自定义 checker」。

## 比赛与计分

- 赛制目前实现 **IOI**：每题取该用户最高分，总分求和；同分按最后一次得分时间、再按用户 ID；
- 封榜：`freezeAt` 之后、比赛结束前的提交不计入榜单，接口返回 `frozen: true`；
- 报名：学生在比赛详情页点「报名参赛」；管理员也可从后台批量添加；
- 成绩导出：管理后台「导出成绩」，UTF-8 BOM 的 CSV，Excel 直接打开。

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` / `register` | 登录 / 注册 |
| GET | `/api/auth/me` | 当前用户 |
| GET | `/api/problems`、`/api/problems/:id` | 题目列表 / 详情（公开） |
| GET | `/api/problem-source/problems(/:id)` | 兼容前端题目页的别名 |
| POST | `/api/problems/sync` | 同步题库（admin） |
| GET | `/api/problems/sync-state` | 最近同步信息（admin） |
| GET/POST/PUT/DELETE | `/api/contests...` | 比赛 CRUD、报名、名单、榜单、CSV |
| POST | `/api/judge/submissions` | 提交评测 |
| GET | `/api/judge/submissions/:id/status` / `result` | 轮询状态 / 结果 |
| GET | `/api/submissions(/:id)` | 提交记录（本人或 admin） |
| GET | `/api/rankings` | 全站排行榜 |
| GET | `/api/announcements` | 公告 |
| GET/POST/PUT/DELETE | `/api/users...`、`/api/users/import` | 用户管理（admin） |
| GET | `/api/stats` | 首页统计 |

统一响应：`{ "code": 0, "message": "ok", "data": ... }`；业务错误 `code != 0` 且带 HTTP 4xx/5xx。

## 检查与构建

```bash
# 后端代码检查
ruff check backend run.py

# 前端
npm run typecheck
npm run lint
npm run build
```

## 安全与已知限制

- 生产环境（`QWOJ_ENV=production`）会拒绝默认/过短密钥与默认管理员密码；
- 口令使用 PBKDF2-SHA256 加盐哈希，JWT 有效期默认 12 小时；
- 上传代码大小默认 40KB，同一用户提交间隔默认 3 秒；
- 题库 `tests/`、`.in`、`.ans` 永远不会被读取或通过 API 返回；
- SQLite 单文件适合单机比赛规模；启动用 `create_all()`，**升级不自动迁移**，改表需手工处理；
- GitHub Actions 链路已实测通过；现场部署后仍建议用测试赛验收 token 权限与题库 secret。

## 开发记录

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 信息架构、路由、组件、API 契约、Mock | 已完成 |
| 2 | 脚手架、设计系统、布局、鉴权拦截 | 已完成 |
| 3 | 提交 → 轮询 → 结果文件全流程（Mock） | 已完成 |
| 4 | 首页、比赛、题目、编辑器、提交结果 | 已完成 |
| 5 | 提交记录、排行榜、个人中心、登录注册 | 已完成 |
| 6 | 管理后台、题库同步、名单、导入导出 | 已完成 |
| 7 | FastAPI 后端、QWOI 接入、IOI 计分、local 评测 | 已完成 |
| 8 | 端到端联调（真实题库 + 本地评测 + 浏览器验证） | 已完成 |

---

*接口与字段以 `src/types/index.ts`、`backend/routes/*` 为准；部署细节见 [docs/BACKEND.md](docs/BACKEND.md)。*
