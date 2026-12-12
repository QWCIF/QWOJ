# 私有题库接入（已实现）

题目唯一权威来源是私有仓库 [`QWCIF/qwoi-problems`](https://github.com/QWCIF/qwoi-problems)。
浏览器**不直接访问 GitHub**，也不持有任何 GitHub 凭据；QWOJ 后端负责读取、解析和缓存题目。

## 数据流

```
管理员点「同步题库」
        │
        ▼
POST /api/problems/sync（需 admin）
        │
        ├── 有 QWOJ_PROBLEMS_DIR：直接读本地克隆目录
        └── 否则：GitHub Contents API（QWOJ_GITHUB_TOKEN，Contents: Read）
        │
        ▼
解析 meta.yml + <TASK>.md → 写入 SQLite（problems 表）
        │
        ▼
GET /api/problems、/api/problem-source/problems 从数据库返回
```

同步是**显式操作**，不会在每次页面请求时打 GitHub；题目列表/详情接口只读本地缓存，
因此现场断网也能浏览题面（但不能评测）。

## 对外接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/problems` | 公开 | 分页列表，支持 `keyword` / `difficulty` |
| GET | `/api/problems/{id}` | 公开 | 题面详情（含样例、输入输出格式、SPJ 标记） |
| GET | `/api/problem-source/problems` | 公开 | 与 `/api/problems` 等价（前端题目页使用） |
| GET | `/api/problem-source/problems/{id}` | 公开 | 与 `/api/problems/{id}` 等价 |
| POST | `/api/problems/sync` | admin | 同步题库 |
| GET | `/api/problems/sync-state` | admin | 最近同步时间、来源与统计 |
| POST/PUT/DELETE | `/api/problems...` | admin | 固定返回 409：请改题库仓库后重新同步 |

## 目录与解析规则

```
<TASK>/                  所有语言共用（C++14 + Python 3）
cpp/<TASK>/              仅 C++14
py/<TASK>/               仅 Python 3
```

- `meta.yml`：`title / points / difficulty / tags / limits / judge_mode / checker / source / hint`；
  `difficulty` 支持 `entry/popularize/improve/provincial/noi` 或中文；
- 题面 `<TASK>.md`：按 Markdown 标题拆出「输入格式」「输出格式」「样例输入 N / 样例输出 N」「提示」，
  其余章节（题目描述、数据范围、评分说明等）保留为 `description`；
- `checker` / `spj`：题目启用 SPJ 时记录，前端显示标记；实际判定由 QWOI 执行；
- 题目的数据库 `id` 稳定：按 `task_key` upsert，重新同步不变；
- 题库中已删除且没有任何提交引用的题目会在同步时清理。

## 安全边界

- `tests/`、`*.in`、`*.ans` **不会被读取**，也不会出现在任何 API 响应里；
- 同步只允许读取 `meta.yml` 与题面 Markdown；
- GitHub token 只存在于服务端环境变量，前端拿不到；
- 题库接口对匿名用户开放题面，但提交必须登录并通过比赛/名单校验。
