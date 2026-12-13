# QWOJ

> 校内编程比赛与日常训练的在线评测系统（Online Judge）前端。

QWOJ 面向学校信息工程部的师生：学生在线刷题、参赛、查看评测结果与排行榜；教师/管理员在后台维护题目、比赛、公告、用户与提交记录。前端基于 **Vue 3 + Vite + TypeScript**，后端为 **Flask**（HTTP / 文件接口）。

当前状态：**前端 MVP 已实现，Mock 模式可完整跑通"提交 → 轮询 → 结果文件"全流程**；真实后端接口尚待联调，`src/api` 与 `src/mocks` 已按同一契约对齐，切换环境变量即可替换。

---

## 目录

- [功能范围](#功能范围)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [环境变量](#环境变量)
- [Mock 模式](#mock-模式)
- [目录结构](#目录结构)
- [路由与权限](#路由与权限)
- [核心流程：提交 → 轮询 → 结果文件](#核心流程提交--轮询--结果文件)
- [后端接口契约](#后端接口契约)
- [设计系统与 UI 规范](#设计系统与-ui-规范)
- [联调指引](#联调指引)
- [工程规范](#工程规范)
- [已知限制与待办](#已知限制与待办)

---

## 功能范围

### 已实现（MVP）

| 模块 | 能力 |
| --- | --- |
| 首页 | 公告、比赛与题目入口、品牌展示 |
| 比赛 | 列表（分页/状态）、详情（倒计时、题目入口）、比赛排行榜（IOI 赛制，每题最高分 + 达成时间） |
| 题目 | 列表（搜索/难度/通过率/个人作答状态）、详情（Markdown + KaTeX 题面、样例、提示） |
| 代码编辑器 | Monaco 懒加载（`cpp14` / `python3`），支持本地代码文件导入（`.cpp` / `.py`，≤64KB） |
| 提交与评测 | JSON 文件上传（multipart，含进度/取消/重试）→ 状态轮询 → 结果文件解析或下载 |
| 提交记录 | 列表（按题目/用户/状态筛选、分页）、详情、结果文件下载 |
| 排行榜 | 全局排行榜 |
| 账号 | 登录、注册、登出、刷新恢复登录态、个人中心、路由鉴权（`requiresAuth` / `roles`） |
| 管理后台 | 左侧菜单布局；题目、比赛、公告、用户、提交记录 CRUD |
| 通用能力 | 统一 axios 封装、统一错误提示、骨架屏/空状态/错误态、响应式布局 |

- 支持语言：**C++14**、**Python 3**
- 评测状态：`pending`、`judging`、`accepted`、`wrong_answer`、`time_limit_exceeded`、`memory_limit_exceeded`、`runtime_error`、`compile_error`、`system_error`（中文名与配色见 `src/types/index.ts`、`src/styles/tokens.css`）

### 规划中（未实现）

- 封榜、公告弹窗、深色主题切换、题目收藏、站内消息
- ACM / OI 赛制（类型与文案已预留，榜单目前按 IOI 实现）
- 代码查重、防作弊、真实判题机调度（后端职责）

---

## 技术栈

| 类别 | 方案 |
| --- | --- |
| 框架 | Vue 3.4（`<script setup lang="ts">`）+ Vite 5 + TypeScript 5 |
| 路由 | Vue Router 4（`createWebHistory`，全部路由懒加载） |
| 状态 | Pinia（`auth` 用户态、`app` 全局 UI 态） |
| UI | Element Plus（中文 locale，全量图标注册）+ Tailwind CSS |
| 编辑器 | Monaco Editor（首次挂载时动态 `import`，含 editor worker） |
| Markdown | markdown-it + KaTeX（自定义 `katexPlugin`） |
| HTTP | axios（实例封装 + 拦截器 + Blob 请求） |
| Mock | axios 请求拦截器短路（`src/mocks`），无需 MSW |
| 构建优化 | `manualChunks` 拆分 `element-plus` / `vendor`；`vue-tsc` 类型检查前置 |

---

## 快速开始

```bash
# 1. 安装依赖（要求 Node >= 18）
npm install

# 2. 准备环境变量
cp .env.example .env.development
# 默认 VITE_USE_MOCK=true，开箱即用（无需后端）

# 3. 启动开发服务器（默认 http://localhost:5173）
npm run dev

# 4. 类型检查 / 生产构建 / 预览
npm run typecheck
npm run build
npm run preview
```

开发服务器已配置代理：`/api` → `http://127.0.0.1:5000`（Flask 本地默认端口）。若后端已开启 CORS，可删除 `vite.config.ts` 中的 `server.proxy`。

### Mock 演示账号

Mock 登录**不校验密码**（任意密码均可），按用户名匹配 `src/mocks/data.ts` 中的用户：

| 用户名 | 角色 | 说明 |
| --- | --- | --- |
| `admin` | admin | 系统管理员，可进入 `/admin` |
| `teacher` | admin | 张老师，可进入 `/admin` |
| `alice` / `bob` / `carol` … | student | 普通学生 |

> 若输入不存在的用户名，Mock 会回退为 `alice`（学生）。

---

## 环境变量

所有变量统一经 `src/utils/env.ts` 读取，**禁止在业务代码中直接使用 `import.meta.env`**。

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 接口基础地址（axios `baseURL`） | `/api` |
| `VITE_UPLOAD_MODE` | 提交上传模式：`file`（multipart JSON 文件）/ `json`（直接 POST body） | `file` |
| `VITE_USE_MOCK` | 是否启用 Mock（`true` / `false`） | `true` |
| `VITE_TOKEN_KEY` | localStorage 中 token 的键名 | `qwoj_token` |
| `VITE_APP_TITLE` | 页面标题后缀 | `QWOJ` |

鉴权统一请求头 `Authorization: Bearer <token>`，由 `src/api/http.ts` 请求拦截器自动附加——**GET 结果文件同样携带鉴权头**，不使用裸 `<a href>` 下载需鉴权的文件。

---

## Mock 模式

`VITE_USE_MOCK=true` 时，`src/main.ts` 调用 `setupMocks()` 注册两组 axios 请求拦截器；为 `false` 时直接跳过，走真实 Flask 接口（`src/api` 层代码无需改动）。

| 文件 | 职责 |
| --- | --- |
| `src/mocks/submissionMock.ts` | 模拟完整评测链路：上传 → 状态轮询 → 结果文件（JSON 解析 / 二进制下载） |
| `src/mocks/resourceMock.ts` | 模拟题目、比赛、提交列表、排行榜、公告、用户、认证的 CRUD 与分页（统一 180ms 延迟） |
| `src/mocks/data.ts` | 内存数据集（用户、题目、比赛、提交、排行、公告），覆盖多难度/多状态 |
| `public/mock/results/*.json` | 7 种终态的真实评测结果文件，供结果文件接口读取 |

### 评测链路 Mock 规则（便于自测各状态）

| 环节 | 模拟行为 |
| --- | --- |
| 上传 | 400ms 内分 30% / 100% 触发 `onUploadProgress`；返回 `submissionId`（自增，从 `1001` 起）、`status: 'pending'`、`statusUrl`、`resultFileUrl` |
| 状态轮询 | 每个请求延迟 300ms；第 1 次 `pending` → 第 2 次 `judging` → 第 3 次起按 `submissionId % 7` 返回终态 |
| 终态映射 | `% 7`：0 `accepted`、1 `wrong_answer`、2 `time_limit_exceeded`、3 `memory_limit_exceeded`、4 `runtime_error`、5 `compile_error`、6 `system_error` |
| 结果文件 | `submissionId % 3 === 0` → `application/octet-stream` + `Content-Disposition`（触发下载分支）；否则读取对应终态 JSON，以 `application/json` Blob 返回（触发解析展示分支） |

> 连点几次提交即可覆盖全部 7 种状态与"下载 / 解析"两条分支。

---

## 目录结构

```
QWOJ/
├─ public/
│  └─ mock/results/            # Mock 评测结果文件（* 7 种终态）
├─ src/
│  ├─ api/                     # 接口层：http 封装 + 各资源模块（auth/problems/contests/...）
│  ├─ components/              # 通用组件：CodeEditor、MarkdownRenderer、StatusTag、SubmissionResult…
│  ├─ composables/             # useSubmissionUpload / useResultFile / useSubmissionFlow / useCodeFileInput
│  ├─ layouts/                 # MainLayout、AdminLayout + AppHeader / AppFooter
│  ├─ mocks/                   # Mock 入口、资源 Mock、提交评测 Mock、内存数据
│  ├─ pages/                   # 页面：home、contest、problem、submission、ranking、user、auth、admin、error
│  ├─ router/                  # 路由表 index.ts + 守卫 guards.ts
│  ├─ stores/                  # Pinia：auth（登录态）、app（全局 UI 态）
│  ├─ styles/                  # tokens.css 设计令牌、element-theme.css 主题变量、global.css
│  ├─ types/                   # 全部 TS 类型与展示用映射常量（LANGUAGE_LABELS 等）
│  ├─ utils/                   # env、token、file（Blob/文件名解析/下载）、format、katexPlugin
│  ├─ App.vue
│  └─ main.ts
├─ .env.example
├─ index.html
├─ tailwind.config.*           # Tailwind 配置（按实际文件）
├─ tsconfig.json
└─ vite.config.ts
```

> 无 `@` 之外的别名：`@` → `src`（`vite.config.ts` 与 `tsconfig.json` 保持一致）。

---

## 路由与权限

| 路径 | 页面 | 权限 |
| --- | --- | --- |
| `/` | 首页 | 公开 |
| `/contests` | 比赛列表 | 公开 |
| `/contests/:id` | 比赛详情 | 公开 |
| `/contests/:id/rank` | 比赛排行榜 | 公开 |
| `/problems` | 题目列表 | 公开 |
| `/problems/:id` | 题目详情（左题面 / 右编辑器） | 公开浏览，提交需登录 |
| `/submissions` | 提交记录 | 需登录 |
| `/submissions/:id` | 提交详情与结果 | 需登录 |
| `/rankings` | 排行榜 | 公开 |
| `/profile` | 个人中心 | 需登录 |
| `/login`、`/register` | 登录 / 注册 | 公开（已登录访问会跳回 `redirect`） |
| `/admin` → `/admin/problems` | 管理后台 | `roles: ['admin']` |
| `/admin/contests`、`/admin/announcements`、`/admin/users`、`/admin/submissions` | 后台各管理页 | `roles: ['admin']` |
| `/403`、`/:pathMatch(.*)*` | 无权限 / 404 | 公开 |

守卫行为（`src/router/guards.ts`）：

1. 已登录但 `user` 为空（如刷新页面）→ 调 `GET /auth/me` 恢复，失败则登出；
2. 设置 `document.title`（`页面标题 - QWOJ`）；
3. `meta.requiresAuth` 未登录 → 跳 `/login?redirect=<fullPath>`；
4. `meta.roles` 命中失败 → 跳 `/403`；
5. 比赛锁 / 加入比赛校验对 `admin` 角色完全豁免（守卫与 `contestLock` store 双重跳过），避免管理员维护比赛时被自己的比赛策略锁住。

权限模型：`guest` / `student` / `admin`，由 `useAuthStore().role` 提供。

---

## 核心流程：提交 → 轮询 → 结果文件

这是本项目最关键、也最容易与后端产生契约偏差的部分，实现集中在三个 composable：

| 文件 | 职责 |
| --- | --- |
| `src/composables/useSubmissionUpload.ts` | 组装 `SubmissionUploadPayload` → 生成 JSON 文件 / 直传 JSON；上传进度；`AbortController` 取消；失败信息透出 |
| `src/composables/useResultFile.ts` | 轮询状态（默认 1500ms / 超时 60s）→ 终态后 GET 结果文件（`responseType: 'blob'`）→ 按 `Content-Type` 解析或下载 |
| `src/composables/useSubmissionFlow.ts` | 串联两者，页面只需 `submit({ problemId, contestId?, language, code })` |

### 上传（`VITE_UPLOAD_MODE=file`，默认）

```ts
// src/api/submissions.ts
const formData = new FormData()
formData.append('file', file)                       // JSON File，UTF-8，application/json
formData.append('meta', JSON.stringify(meta))       // 可选：problemId / contestId / language
await request({ url: '/submissions/upload-json', method: 'POST', data: formData, signal, onUploadProgress })
```

- **不手动设置 `Content-Type`**，由 axios 自动生成 multipart boundary；
- `VITE_UPLOAD_MODE=json` 时改为 `POST /submissions` + `application/json` body（降级路径，成功后轮询逻辑完全一致）。

### 结果文件判定

```ts
const res = await requestBlob({ url, method: 'GET', silent: true })  // 带 Authorization
const contentType = res.headers['content-type'] ?? res.data.type
if (/application\/json|text\/json/i.test(contentType)) {
  judgeResult.value = JSON.parse(await res.data.text())   // 解析展示
} else {
  downloadBlob(res.data, parseContentDispositionFileName(disposition) ?? `submission-${id}.out`)
}
```

- 错误响应也可能是 Blob：`extractBlobError()` 读取文本并尝试解析 `{ message }`；
- 文件名解析兼容 `filename="x"`、`filename*=UTF-8''x`（RFC 5987）与无引号形式；
- 跨域读不到 `Content-Disposition` 时使用默认文件名并 `console.warn`（后端需配置 `Access-Control-Expose-Headers`）。

### 时序

```mermaid
sequenceDiagram
    participant U as 前端
    participant A as Flask 后端

    U->>U: 组装 payload → 生成 .json File（file 模式）
    U->>A: POST /submissions/upload-json (multipart: file + meta, 带 Authorization)
    A-->>U: { code:0, data:{ submissionId, status, statusUrl?, resultFileUrl? } }

    loop 每 1500ms，最长 60s
        U->>A: GET statusUrl 或 /submissions/:id/status（silent）
        A-->>U: { status: pending|judging|终态, progress? }
    end

    U->>A: GET resultFileUrl 或 /submissions/:id/result-file (responseType: blob, 带 Authorization)
    A-->>U: 文件流 + Content-Type + Content-Disposition

    alt application/json
        U->>U: blob.text() → JSON.parse → 结果面板展示
    else octet-stream / 其他
        U->>U: 解析文件名 → Blob 下载
    end
```

### 交互细节

- 上传中显示进度条，可「取消上传」；失败显示原因并提供「重试上传」；
- 轮询中显示 `Pending/Judging` 与进度，可取消；
- 组件卸载（`onScopeDispose`）自动中止上传、停止轮询、唤醒挂起的定时器；
- 轮询超时提示「评测超时，请稍后手动刷新查看结果」。

---

## 后端接口契约

统一响应（文件接口除外）：

```json
{ "code": 0, "message": "ok", "data": {} }
```

`code !== 0` 视为业务错误，前端抛出 `ApiError` 并统一提示。分页数据形如 `{ items, total, page, pageSize }`。

| 方法 | 路径 | 说明 | Mock |
| --- | --- | --- | --- |
| POST | `/auth/login` | 登录，返回 `{ token, user }` | ✅ |
| POST | `/auth/register` | 注册 | ✅ |
| GET | `/auth/me` | 当前用户 | ✅ |
| GET | `/problems` | 题目列表（分页/关键词） | ✅ |
| GET | `/problems/:id` | 题目详情 | ✅ |
| POST/PUT/DELETE | `/problems(/:id)` | 题目 CRUD | ✅ |
| GET | `/contests` | 比赛列表 | ✅ |
| GET | `/contests/:id` | 比赛详情 | ✅ |
| GET | `/contests/:id/rank` | 比赛排行榜 | ✅ |
| POST/PUT/DELETE | `/contests(/:id)` | 比赛 CRUD | ✅ |
| POST | `/submissions/upload-json` | multipart 上传 JSON 文件（默认） | ✅ |
| POST | `/submissions` | JSON body 提交（降级） | ✅ |
| GET | `/submissions` | 提交列表（分页/筛选） | ✅ |
| GET | `/submissions/:id` | 提交详情 | ✅ |
| GET | `/submissions/:id/status` | 评测状态（轮询） | ✅ |
| GET | `/submissions/:id/result-file` | 评测结果文件（流） | ✅ |
| DELETE | `/submissions/:id` | 删除提交（后台） | ✅ |
| GET | `/rankings` | 全局排行榜 | ✅ |
| GET | `/stats/overview` | 首页统计（公开、不受比赛锁影响） | ✅ |
| GET | `/me/contest-lock` | 当前用户的比赛锁（管理员恒为未锁定） | ✅ |
| GET | `/announcements` | 公告列表 | ✅ |
| POST/PUT/DELETE | `/announcements(/:id)` | 公告 CRUD | ✅ |
| GET | `/users` | 用户列表 | ✅ |
| POST/PUT/DELETE | `/users(/:id)` | 用户 CRUD | ✅ |

关键响应结构：

```ts
interface SubmissionUploadData {
  submissionId: number
  status: JudgeStatus
  resultFileUrl?: string   // 可选，优先生效
  statusUrl?: string       // 可选，优先生效
}

interface SubmissionStatusData {
  submissionId: number
  status: JudgeStatus
  progress?: number        // 0~100
}
```

> `statusUrl` / `resultFileUrl` 若为 `/api/...` 绝对路径，前端会经 `normalizeApiUrl()` 剥离 `baseURL` 前缀，避免拼成 `/api/api/...`。
> 全部类型定义见 `src/types/index.ts`（含 `JudgeResult`、`JudgeCase`、`ContestRankData`、`FileResult`、各 `*UpsertPayload`）。

---

## 设计系统与 UI 规范

- **品牌**：QWOJ；主色**清华紫 `#660874`**（`--qwoj-primary`），小面积用于按钮、选中态、标签描边与标题点缀。
- **底色**：`#f7f8fa` 页面底 + 白色卡片 + 细边框，适合长时间刷题；不使用大面积渐变与强装饰。
- **令牌集中**：`src/styles/tokens.css` 定义颜色/间距/圆角/阴影/字号/断点；`src/styles/element-theme.css` 将 Element Plus 变量对齐到品牌色。**禁止在页面内硬编码颜色。**
- **语义色**：`accepted` 绿、`wrong_answer` 红、`time_limit_exceeded` 橙、`memory_limit_exceeded` 棕、`runtime_error` 紫、`compile_error` 灰、`pending/judging` 蓝；难度色 5 档（入门/普及/提高/省选/NOI）。
- **布局**：桌面端题目详情左右分栏（左题面、右编辑器与提交区），移动端上下堆叠；管理后台左侧菜单 + 右侧内容区。
- **可访问性**：语义化标签、可见焦点、键盘可达、状态不只靠颜色区分（同时给出中文文案）。
- **性能**：路由全部懒加载、Monaco 懒加载、Element Plus 与 vendor 分包。

---

## 联调指引

1. 新建 `.env.development`，设置 `VITE_USE_MOCK=false`、`VITE_API_BASE_URL=/api`（或后端完整地址）；
2. Flask 侧需支持：
   - `GET /submissions/:id/result-file` 返回**文件流**，并设置 `Content-Type`（JSON 结果用 `application/json`，压缩包/原始输出用 `application/octet-stream` 等）；
   - `Content-Disposition` 下发的文件名（推荐 `filename*=UTF-8''<encoded>`）；
   - 跨域时开启 `Access-Control-Allow-Headers: Authorization`、`Access-Control-Expose-Headers: Content-Disposition`；
   - 失败时返回 JSON 错误体（前端会读 Blob 文本尝试解析 `message`）。
3. 上传模式若后端只支持 JSON body，将 `VITE_UPLOAD_MODE` 设为 `json` 即可，无需改代码；
4. 若后端返回的 `statusUrl` / `resultFileUrl` 前缀与 `VITE_API_BASE_URL` 不一致，前端会原样使用（`normalizeApiUrl` 只剥离匹配前缀）。

### 常见问题

| 现象 | 排查方向 |
| --- | --- |
| 请求打到 `/api/api/...` | 后端返回的 URL 已含挂载前缀；确认 `VITE_API_BASE_URL` 与后端一致，或让后端返回相对路径 `/submissions/:id/status` |
| 文件名乱码或显示默认 `submission-{id}.out` | 未暴露 `Content-Disposition`（跨域）或后端未下发该头 |
| 上传 401 / 403 | 拦截器已带 `Bearer`；确认 token 键名 `VITE_TOKEN_KEY` 与登录响应字段一致 |
| 轮询一直不结束 | 后端未把 `status` 落到终态枚举（小写 + 下划线），见 `JudgeStatus` |
| 结果文件总是走下载分支 | 后端 `Content-Type` 不是 `application/json` / `text/json` |

---

## 工程规范

- 组件统一 `<script setup lang="ts">`，类型完整，避免 `any`（Mock 拦截器处使用显式类型适配而非 `any`）。
- 网络请求只经 `src/api`；环境变量只经 `src/utils/env.ts`；颜色只经 CSS 变量。
- 页面需具备 `loading`、空状态、错误态（`PageLoading` / `EmptyState` / `ErrorState`）。
- 表单需校验与反馈；列表需分页。
- 注释与文案使用中文；提交信息清晰描述改动范围。
- 脚本：`npm run dev | build | preview | typecheck | lint | format`。

---

## 已知限制与待办

| # | 项 | 说明 |
| --- | --- | --- |
| 1 | 后端未联调 | 所有接口均为 Mock 实现，真实 Flask 服务需按上文契约对齐 |
| 2 | ESLint / Prettier 配置 | `package.json` 已声明脚本与依赖，但仓库尚未收录配置文件，执行 `lint` / `format` 前需补齐 |
| 3 | 赛制 | 仅 IOI 榜单落地，ACM / OI 为类型与文案预留 |
| 4 | 封榜与公告弹窗 | 未实现（P1） |
| 5 | 主题切换 | 仅浅色主题，令牌已为扩展预留 |
| 6 | 权限细分 | 目前只有 `requiresAuth` 与 `roles` 两级，未做按钮级/接口级权限 |
| 7 | Mock 数据 | 内存数据刷新即重置，不可持久化；仅用于开发与演示 |

---

## 开发阶段记录

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 信息架构、路由表、组件树、API 清单、类型、Mock 计划 | 已完成 |
| 2 | 脚手架、设计系统、布局、路由守卫、axios 封装 | 已完成 |
| 3 | 文件传输 composable、JSON 上传、状态轮询、结果解析/下载、Mock 全流程 | 已完成 |
| 4 | 首页、比赛、题目、编辑器、提交与结果 | 已完成 |
| 5 | 提交记录、排行榜、个人中心、登录注册 | 已完成 |
| 6 | 管理后台、自测 | 已完成（真实后端联调待启动） |

---

*文档随实现更新；接口与字段以 `src/types/index.ts`、`src/api/*` 为准。*
