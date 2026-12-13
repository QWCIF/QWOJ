# 首页统计接口与比赛锁管理员豁免

本文补充前端首页与比赛锁相关的两个后端契约。前端实现见 `src/pages/HomePage.vue`、`src/stores/contestLock.ts`。

## GET /stats/overview

首页四个数据卡片的首选数据源。该接口必须：

- **公开可读**，不要求登录；
- **不受比赛锁影响**：用户参加进行中的比赛后，即使该场比赛关闭了题库/做题记录，也必须正常返回全站统计，否则首页会退化为兜底数据；
- 返回统一响应结构 `{ code: 0, message: "ok", data: StatsOverview }`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "problemTotal": 10,
    "contestTotal": 4,
    "userTotal": 10,
    "submissionTotal": 15
  }
}
```

字段定义见 `src/types/index.ts` 的 `StatsOverview`。

### 前端降级策略

- 公告、比赛列表、统计三组请求使用 `Promise.allSettled` 独立处理，任一失败不影响其他区块；
- `/stats/overview` 失败时不弹全局错误提示（静默请求），题目总数改用不受比赛锁影响的题库代理 `GET /problem-source/problems` 的 `total`，比赛场次复用比赛列表的 `total`，注册用户数退回排行榜 `total`，提交总数显示 `—`；
- 首页不再请求 `/problems`。该接口属于题目管理/题库接口，在比赛锁生效时会返回 403，不能用于公开首页的统计。

## 比赛锁与管理员

比赛锁的语义：用户已加入且正在进行的比赛关闭了「题库」或「做题记录」时，比赛期间禁止访问对应功能。管理员（`role === "admin"`，含教师账号）**必须豁免**：

1. `GET /me/contest-lock` 对管理员应返回 `{ active: false, allowProblemBank: true, allowSubmissionRecords: true }`，不要下发其他用户的锁定状态；
2. 所有受锁保护的接口（`/problems`、`/problems/:id`、`/submissions`、`/submissions/:id` 等）在请求者为管理员时不得返回 403；
3. 比赛详情中的 `canViewProblems` / `canViewRank` 对管理员恒为 `true`（后端已按管理员豁免时，前端无需再判断）。

前端侧已做两道豁免：

- 路由守卫命中 `requiresAuth` / `roles` / 比赛锁时直接跳过管理员（`src/router/guards.ts`）；
- `useContestLockStore` 对管理员不请求 `/me/contest-lock`、不缓存锁定状态，`isResourceBlocked` 恒为 `false`（`src/stores/contestLock.ts`）。

> **边界说明**：浏览器的路由/状态拦截只是体验层。若后端仍对管理员返回 403，前端无法绕过（也不应绕过）。管理员豁免必须由后端在接口内实现。
