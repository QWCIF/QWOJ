# QWOJ

> 面向学校信息工程部的校内编程比赛与日常训练在线题目评测网站。

QWOJ 是一个「Vue3 前端 + Flask 后端」的在线评测系统（Online Judge），服务对象为参赛学生、教师/管理员与访客。本文档是项目前端的第一份蓝图与协作基线，随阶段推进持续更新。

---

## 目录

- [项目背景](#项目背景)
- [目标用户与权限](#目标用户与权限)
- [技术栈](#技术栈)
- [环境变量](#环境变量)
- [核心功能范围](#核心功能范围)
- [目录结构](#目录结构)
- [路由表](#路由表)
- [页面清单与组件树](#页面清单与组件树)
- [API 清单](#api-清单)
- [统一响应与文件接口约定](#统一响应与文件接口约定)
- [JSON 文件上传与结果文件获取时序](#json-文件上传与结果文件获取时序)
- [TypeScript 类型草案](#typescript-类型草案)
- [Mock 数据计划](#mock-数据计划)
- [UI/UX 设计规范](#uiux-设计规范)
- [工程规范](#工程规范)
- [开发计划](#开发计划)
- [假设与待确认问题](#假设与待确认问题)

---

## 项目背景

| 项 | 说明 |
| --- | --- |
| 项目名称 | QWOJ |
| 使用单位 | 学校信息工程部 |
| 项目定位 | 校内编程比赛 + 日常训练的在线题目评测网站 |
| 目标用户 | 参赛学生、教师/管理员、访客 |
| 前端职责 | Vue3 页面、交互、组件、文件上传/下载、Mock 联调、Flask 接口对接 |
| 后端 | Flask（HTTP API 交互） |

> 前端不假设后端已实现，所有接口先按 Mock 开发，并预留真实 API 替换点。

---

## 目标用户与权限

| 角色 | 权限概览 |
| --- | --- |
| 访客 | 浏览首页、题目列表、比赛列表、公告；登录/注册 |
| 学生（参赛者） | 访客权限 + 查看题目详情、提交代码、查看个人提交记录与评测结果、查看排行榜、个人中心 |
| 教师/管理员 | 学生权限 + 管理后台：题目、比赛、公告、用户、提交记录 CRUD |

权限模型分三级：`guest` / `student` / `admin`，由路由守卫与 Pinia 用户态共同控制。

---

## 技术栈

| 类别 | 技术 |
| --- | --- |
| 框架 | Vue3 + Vite + TypeScript |
| 路由 | Vue Router |
| 状态管理 | Pinia |
| UI 组件库 | Element Plus |
| 样式 | Tailwind CSS |
| 代码编辑器 | Monaco Editor（懒加载） |
| HTTP 客户端 | axios（请求封装；文件上传/下载单独封装） |
| Markdown/公式 | markdown-it + KaTeX |
| Mock | Mock Service Worker 或本地 mock 模块（必须支持 Blob/File 模拟） |
| 代码规范 | ESLint + Prettier |
| 组件写法 | `<script setup lang="ts">` + Composition API + 组合式函数 |

---

## 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 所有接口的基础地址（禁止散落硬编码） | `/api` |
| `VITE_UPLOAD_MODE` | 提交上传模式：`file`（multipart 文件）或 `json`（JSON body 降级） | `file` |
| `VITE_USE_MOCK` | 是否启用 Mock 模式 | `true` |
| `VITE_TOKEN_KEY` | 本地存储 token 的键名（建议值） | `qwoj_token` |

鉴权统一使用请求头：`Authorization: Bearer <token>`；**GET 结果文件请求同样必须携带鉴权头或使用后端签名 URL**，禁止裸 `<a href>` 下载需要鉴权的文件。

---

## 核心功能范围

### MVP

- 首页、比赛列表/详情、题目列表/详情
- 代码编辑器（Monaco）、提交与评测结果
- 提交记录、排行榜、登录注册、个人中心
- 管理后台基础页：题目、比赛、公告、用户、提交记录管理
- 支持语言：C++14、Python 3
- 提交后展示 `Pending/Judging`，轮询状态，完成后 GET 结果文件并解析展示
- 评测状态：`Accepted`、`Wrong Answer`、`Time Limit Exceeded`、`Memory Limit Exceeded`、`Runtime Error`、`Compile Error`、`System Error`

### P1（后续）

- 封榜、公告弹窗、主题切换、题目收藏、消息通知

### P2（远期）

- 真实判题机、代码查重、复杂防作弊、支付、多租户

---

## 目录结构

```
QWOJ/
├─ public/
│  └─ mock/
│     └─ results/              # Mock 评测结果文件（*.json，模拟 GET 文件）
├─ src/
│  ├─ api/                     # HTTP 请求模块（含文件上传/下载）
│  ├─ components/              # 通用组件
│  ├─ composables/             # 组合式函数（文件传输核心 composable 等）
│  ├─ pages/                   # 页面级组件
│  ├─ router/                  # 路由表与权限守卫
│  ├─ stores/                  # Pinia store（用户、主题等）
│  ├─ mocks/                   # Mock 数据与 Mock 处理器
│  ├─ types/                   # TypeScript 类型定义
│  ├─ utils/                   # 工具函数（文件名解析、blob 处理等）
│  ├─ styles/                  # 全局样式与设计令牌
│  ├─ layouts/                 # 布局组件（基础布局、管理后台布局）
│  ├─ App.vue
│  └─ main.ts
├─ .env                        # 基础环境变量
├─ .env.mock                   # Mock 模式环境变量
├─ .env.production             # 生产环境变量
├─ index.html
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
├─ .eslintrc.*
└─ .prettierrc.*
```

---

## 路由表

| 路径 | 页面 | 权限 | 说明 |
| --- | --- | --- | --- |
| `/` | 首页 | 公开 | 品牌展示、公告、入口导航 |
| `/contests` | 比赛列表 | 公开 | 分页/筛选 |
| `/contests/:id` | 比赛详情 | 公开（题目区按角色） | 含题目列表与入口 |
| `/contests/:id/rank` | 排行榜 | 公开 | 比赛实时排名 |
| `/problems` | 题目列表 | 公开 | 分页/筛选/搜索 |
| `/problems/:id` | 题目详情与提交 | 学生+ | 左题面右编辑器布局 |
| `/submissions` | 提交记录 | 学生+ | 本人提交（管理员可看全部） |
| `/submissions/:id` | 提交详情与结果下载 | 学生+ | 结果展示 + 结果文件下载 |
| `/login` | 登录 | 公开 | — |
| `/register` | 注册 | 公开 | — |
| `/profile` | 个人中心 | 学生+ | 个人信息、收藏、消息（P1） |
| `/admin` | 管理后台布局 | 管理员 | 嵌套路由容器 |
| `/admin/problems` | 题目管理 | 管理员 | CRUD |
| `/admin/contests` | 比赛管理 | 管理员 | CRUD |
| `/admin/announcements` | 公告管理 | 管理员 | CRUD |
| `/admin/users` | 用户管理 | 管理员 | CRUD |
| `/admin/submissions` | 提交记录管理 | 管理员 | 全部提交 |
| `/403` | 无权限 | 公开 | — |
| `/404` | 未找到 | 公开 | — |

> 路由均采用懒加载；`/admin` 下为嵌套路由，通过布局组件渲染侧边栏 + 内容区。

---

## 页面清单与组件树

### 公共布局

```
AppLayout
├─ AppHeader          # 顶部导航（Logo、菜单、用户态、主题切换）
├─ AppSidebar         # 侧边栏（后台用）
├─ AppFooter
└─ <RouterView />

AdminLayout（继承 AppLayout，管理员侧边栏）
├─ AdminSidebar
└─ <RouterView />     # 管理页子路由
```

### 通用组件

```
BaseTable        # 统一表格（loading / 空状态 / 分页）
BasePagination   # 分页
BaseEmpty        # 空状态
BaseSkeleton     # 骨架屏
StatusTag        # 评测状态标签（颜色映射）
CodeEditor       # Monaco 懒加载封装
MarkdownView     # markdown-it + KaTeX 渲染
FileUpload       # 文件选择/拖拽/校验/进度/取消/重试
SubmitForm       # 提交区（语言选择 + 编辑器 + 提交按钮）
JudgeResultView  # 评测结果展示 + 结果文件下载
Countdown        # 比赛倒计时
AuthGuard        # 路由守卫逻辑
```

### 页面组件树

```
HomePage
├─ HeroBanner
├─ AnnouncementCarousel
└─ ContestPreviewList / ProblemPreviewList

ContestListPage → ContestCard × N

ContestDetailPage
├─ ContestHeader（倒计时、状态）
├─ ProblemList（入口）
└─ RankEntry

ProblemListPage → ProblemTable

ProblemDetailPage（左右布局，移动端上下）
├─ ProblemStatement（MarkdownView）
└─ SubmitPanel
   ├─ CodeEditor
   ├─ LanguageSelect
   └─ SubmitButton → JudgeResultView

SubmissionListPage → SubmissionTable

SubmissionDetailPage
├─ SubmissionMeta
├─ JudgeResultView
└─ ResultFileDownload

RankPage → RankTable

LoginPage / RegisterPage / ProfilePage

AdminPages
├─ AdminProblemPage
├─ AdminContestPage
├─ AdminAnnouncementPage
├─ AdminUserPage
└─ AdminSubmissionPage
```

---

## API 清单

所有接口基础路径为 `VITE_API_BASE_URL`，统一响应 `{ code, message, data }`（文件接口除外）。

### 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录 |
| POST | `/api/auth/register` | 注册 |
| GET | `/api/auth/me` | 当前用户 |

### 题目 / 比赛

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/problems` | 题目列表 |
| GET | `/api/problems/:id` | 题目详情 |
| GET | `/api/contests` | 比赛列表 |
| GET | `/api/contests/:id` | 比赛详情 |
| GET | `/api/contests/:id/rank` | 比赛排行榜 |

### 提交（核心）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/submissions/upload-json` | multipart 上传 JSON 文件（默认模式） |
| POST | `/api/submissions` | 直接 POST JSON body（降级模式） |
| GET | `/api/submissions` | 提交记录列表 |
| GET | `/api/submissions/:id` | 提交详情 |
| GET | `/api/submissions/:id/status` | 评测状态（轮询用） |
| GET | `/api/submissions/:id/result-file` | 评测结果文件（文件流） |

### 文件 / 排行

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/files/:fileId` | 通用文件下载 |
| GET | `/api/rankings` | 排行榜 |

### 管理后台

题目、比赛、公告、用户、提交记录的 CRUD 接口（具体路径后续与后端对齐，先按 Mock 实现）。

---

## 统一响应与文件接口约定

### 统一响应

```json
{ "code": 0, "message": "ok", "data": {} }
```

### 文件接口例外

- 文件接口成功时**直接返回文件流**，失败时尽量返回 JSON 错误。
- 前端必须兼容 **Blob 错误**：错误响应也可能是 Blob，需读取 Blob 文本并尝试解析 JSON 错误信息。

---

## JSON 文件上传与结果文件获取时序

### 上传提交（默认 `file` 模式）

1. 前端将提交数据组装为 JSON 对象，生成 `.json` 文件（`File`/`Blob`，UTF-8，MIME `application/json`）。
2. 使用 `multipart/form-data` 上传：
   - 字段 `file`：JSON 文件
   - 字段 `meta`（可选 JSON 字符串）：`contestId`、`problemId`、`language` 等
   - **由 axios 自动设置 multipart boundary**，不手动硬编码 `Content-Type` boundary。
3. 返回：`{ code, message, data: { submissionId, status, resultFileUrl?, statusUrl? } }`

### 降级模式（`json` 模式）

```
POST /api/submissions
Content-Type: application/json
```

由 `VITE_UPLOAD_MODE=file|json` 切换。

### 获取结果文件

上传成功后**不能假设 POST 响应已包含最终结果**，必须自行 GET：

- 优先 GET `data.resultFileUrl`；无则 GET `/api/submissions/{submissionId}/result-file`
- 若后端异步评测，先 GET `data.statusUrl` 或 `/api/submissions/{submissionId}/status` 轮询，状态为 `finished` 后再 GET 结果文件

### 时序图

```mermaid
sequenceDiagram
    participant U as 前端
    participant A as Flask 后端

    U->>U: 组装 SubmissionUploadPayload → 生成 .json File
    U->>A: POST /api/submissions/upload-json (multipart: file + meta)
    A-->>U: { code, message, data:{ submissionId, status, resultFileUrl?, statusUrl? } }

    alt 有 statusUrl / 异步评测
        loop 轮询直到 finished 或超时
            U->>A: GET statusUrl 或 /api/submissions/:id/status
            A-->>U: { status: Pending|Judging|finished }
        end
    end

    U->>A: GET resultFileUrl 或 /api/submissions/:id/result-file (responseType: blob, 带鉴权)
    A-->>U: 文件流 (Content-Type + Content-Disposition)

    alt Content-Type 为 application/json / text/json
        U->>U: blob.text() → UTF-8 解码 → JSON.parse → 评测结果展示
    else Content-Type 为 octet-stream/zip/text/plain 等
        U->>U: 解析 Content-Disposition 文件名 → 触发文件下载
    else 错误响应（Blob）
        U->>U: 读取 Blob 文本 → 尝试解析 JSON 错误信息 → Toast 提示
    end
```

### 文件交互核心能力（必须实现）

- 文件选择 / 拖拽
- 文件类型与大小校验（仅体验层，非安全边界）
- 上传进度
- 取消上传（`AbortController`）
- 失败重试
- 结果文件下载
- 解析后的结果展示
- 轮询超时
- 组件卸载清理（取消请求 / 清理定时器）

### Content-Disposition 文件名解析

- 兼容 `filename="xxx"` 与 `filename*=UTF-8''xxx`。
- 跨域读不到该响应头时使用默认文件名并给出提示。
- Flask 后端需配置 `Access-Control-Expose-Headers: Content-Disposition`。

---

## TypeScript 类型草案

```ts
export type Role = 'guest' | 'student' | 'admin'

export interface User {
  id: string
  username: string
  nickname: string
  email: string
  avatar?: string
  role: Role
  createdAt: string
}

export interface Problem {
  id: string
  title: string
  description: string // Markdown
  inputDescription: string
  outputDescription: string
  samples: Array<{ input: string; output: string }>
  hint?: string
  timeLimit: number // ms
  memoryLimit: number // MB
  difficulty: 'easy' | 'medium' | 'hard'
  tags: string[]
  languages: Language[]
  createdAt: string
  updatedAt: string
}

export type Language = 'cpp14' | 'python3'

export interface Contest {
  id: string
  title: string
  description: string
  startAt: string
  endAt: string
  status: 'upcoming' | 'running' | 'ended'
  problems: Array<{ problemId: string; order: number; title: string }>
  createdAt: string
}

export type JudgeStatus =
  | 'Pending'
  | 'Judging'
  | 'Accepted'
  | 'Wrong Answer'
  | 'Time Limit Exceeded'
  | 'Memory Limit Exceeded'
  | 'Runtime Error'
  | 'Compile Error'
  | 'System Error'

export interface Submission {
  id: string
  userId: string
  problemId: string
  contestId?: string
  language: Language
  status: JudgeStatus
  score: number
  timeUsed?: number // ms
  memoryUsed?: number // KB
  submittedAt: string
}

export interface SubmissionUploadPayload {
  problemId: string
  contestId?: string
  language: Language
  code: string
  clientTime: string
  clientVersion: string
}

export interface JudgeResult {
  submissionId: string
  status: JudgeStatus
  score: number
  timeUsed: number
  memoryUsed: number
  message: string
  cases?: Array<{
    name: string
    status: JudgeStatus
    timeUsed: number
    memoryUsed: number
    score: number
    message?: string
  }>
}

export interface RankingItem {
  rank: number
  userId: string
  username: string
  nickname: string
  solved: number
  score: number
  timePenalty: number
}

export interface Announcement {
  id: string
  title: string
  content: string
  createdAt: string
  updatedAt: string
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface ApiResponse<T> {
  code: number
  message: string
  data: T
}

export interface FileResult<T> {
  data: T
  blob: Blob
  contentType: string
  filename: string
}
```

---

## Mock 数据计划

- 使用 `VITE_USE_MOCK` 切换真实/Mock 模式。
- Mock 必须模拟完整流程：**上传 JSON 文件 → 返回 `submissionId` → GET 状态 → GET 结果文件**。
- 使用 `public/mock/results/*.json` 模拟 GET 文件，并模拟 `Content-Disposition`。
- 覆盖所有评测状态（`Accepted`、`Wrong Answer`、`TLE`、`MLE`、`Runtime Error`、`Compile Error`、`System Error`）的样例结果。
- Mock 用户、题目、比赛、公告、提交记录、排行榜数据。
- 保留清晰的真实 API 替换点：`src/api` 层通过统一的请求适配器，Mock 与真实实现同构接口。

---

## UI/UX 设计规范

- **界面语言**：中文。
- **品牌**：QWOJ。
- **风格**：校园科技感、简洁专业；深蓝 / 青色 / 紫色渐变，保证对比度。
- **题目详情布局**：左右布局（左侧题面，右侧 Monaco 编辑器与提交区），移动端上下布局。
- **统一**：按钮、标签、表格、弹窗、Toast、骨架屏、空状态。
- **响应式**：桌面 / 移动端适配。
- **可访问性**：语义化标签、键盘可达、合理焦点与对比度。
- **路由懒加载 + Monaco 懒加载**。

---

## 工程规范

- 所有页面具备 `loading`、空状态、错误状态。
- 所有表单具备校验和反馈。
- 所有列表具备分页或加载更多。
- 类型完整，禁止滥用 `any`。
- 代码完整可运行，不出现「省略」「同上」「自行补充」式关键代码占位。
- 每次输出标明文件路径，过长时分段并标注「下一段继续」。

---

## 开发计划

| 阶段 | 内容 |
| --- | --- |
| 阶段 1 | 需求确认清单、信息架构、路由表、页面清单、组件树、Flask 文件交互时序图、API 清单、TypeScript 类型草案、Mock 数据计划、目录结构、开发计划 |
| 阶段 2 | 脚手架、设计系统、全局布局、路由与权限守卫、axios 封装 |
| 阶段 3 | 文件传输核心 composable、JSON 文件生成/上传、状态轮询、GET 结果文件解析/下载、Mock 文件流程 |
| 阶段 4 | 首页、比赛、题目列表/详情、代码编辑器、提交页、结果页 |
| 阶段 5 | 提交记录、排行榜、个人中心、登录注册 |
| 阶段 6 | 管理后台、联调、自测清单、优化建议 |

---

## 假设与待确认问题

> 信息不足时采用合理默认方案并标注假设，不阻塞推进。

| # | 假设 / 待确认 | 当前默认方案 |
| --- | --- | --- |
| 1 | UI 组件库 | 采用 Element Plus + Tailwind CSS（团队可统一替换） |
| 2 | Mock 方案 | 优先本地 mock 模块 + `public/mock/results/*.json`，支持 Blob/File 模拟 |
| 3 | 管理后台接口路径 | 尚未与后端对齐，先按 Mock 实现，预留替换点 |
| 4 | 结果文件默认文件名 | 跨域读不到 `Content-Disposition` 时使用 `result-{submissionId}.json` 并提示 |
| 5 | 题目详情提交权限 | 学生及以上可提交；访客只读 |
| 6 | 排行榜 | 比赛排行榜与全局排行榜分列，MVP 先支持比赛排行榜 |
| 7 | 结果文件是否带鉴权 | 假设必须鉴权，GET 文件统一带 `Authorization` 头 |

---

*本文档为临时 README，随阶段 2–6 的落地持续更新。*
