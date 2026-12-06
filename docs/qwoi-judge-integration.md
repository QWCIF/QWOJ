# QWOI 评测接入与 IOI 排名后端契约

前端已将提交发到 QWOJ 同源后端的 `/judge/submissions`，并轮询结果；浏览器不得直接访问 GitHub repository_dispatch，也不得保存 GitHub token。QWOI 是 GitHub Actions 评测器，不提供可由浏览器直接调用的 HTTP 上传服务。QWOJ 后端需要持有最小权限 GitHub 凭据并作为安全代理。

## 提交流程

1. 前端 POST `/judge/submissions`，请求体为 `{ problemId, language, source_content, contestId? }`。`source_content` 是 UTF-8 源码 base64；语言传 `cpp14` 或 `py`（前端的 `python3` 在客户端映射为 `py`）。认证用户由 QWOJ 后端从会话/token 解析，不能信任客户端传入的 player。
2. 后端从权威题库映射 `problemId` 至 QWOI task 目录名，校验该题支持的语言、比赛时间及用户提交权限；不能将数据库 ID 当作 task 名猜测。
3. 后端生成内部数值 `submissionId` 和独立的安全随机外部 `submission_id`，持久化提交记录，再调用 `POST https://api.github.com/repos/QWCIF/qwoi/dispatches`：

   ```json
   {
     "event_type": "judge",
     "client_payload": {
       "lang": "cpp14",
       "task": "C1",
       "player": "safe-user-slug",
       "source_content": "<base64>...",
       "submission_id": "<unique-id>"
     }
   }
   ```

   使用 `Accept: application/vnd.github+json`、`X-GitHub-Api-Version: 2022-11-28` 和仅服务端持有的 token。QWOI 文档要求触发 dispatch 的凭据有该仓库 `Contents: Read and write`；读取运行和 artifact 还需 `Actions: Read-only`。
4. 触发成功返回 `204`，这只表示工作流已被触发，不代表评测完成。前端接口应返回 `{ code:0, message:"ok", data:{ submissionId, status:"pending", statusUrl:"/api/judge/submissions/<id>/status", resultFileUrl:"/api/judge/submissions/<id>/result" } }`。
5. 后端按持久化的外部 `submission_id` 找到对应 Actions run，不要以“最新 run”匹配并发提交。将 Actions `queued` / `in_progress` 映射为 `pending` / `judging`；完成后下载 `result-<player>-<task>-<run_number>` artifact 中的 `result.json`，保存原始结果并更新提交记录。
6. `GET /judge/submissions/:id/status` 返回 `{ code:0, message:"ok", data:{ submissionId, status, progress? } }`。`GET /judge/submissions/:id/result` 返回 `application/json` 的 QWOI `result.json`，并验证当前用户有权查看该提交。完成评测但无 artifact、workflow 失败或 QWOI verdict=`IE` 都应作为明确错误/系统错误记录，而不是永远轮询。

结果中的 `verdict` (`AC/WA/TLE/MLE/RE/CE/IE`)、`score`、`total_score`、`tests[]`、`subtasks[]`、`time_ms`、`max_time_ms`、`max_mem_kb` 和 `compile_msg` 会由前端转换成当前结果展示格式。子任务分数是 IOI 题目的权威得分；测试点 `score` 在定义 subtasks 时只是信息字段，可能恒为 0。

## IOI 排名

QWOI 只评测单次提交并产出分数，不实现比赛注册、存储或排行榜。QWOJ 必须按已完成的比赛提交记录计算 `/contests/:contestId/rank`：

- 仅统计属于该比赛、比赛允许的提交及有效参赛用户；每个用户/题目取最高已完成 `result.json.score`，未提交记 0。
- 总分为比赛题目最高分之和；`solvedCount` 按满分题数计算。相同总分时应使用稳定且文档化的规则（目前前端已有表格展示 rank/总分/逐题分数，不依赖特定 tie-break 算法）。
- 每个逐题单元格返回 `problemId`、最高 `score`、状态、达成该最高分的提交时间和提交次数；总分排序、名次、匿名/昵称信息由后端统一产生，不能只在当前浏览器端计算。
- 建议每次新评测结束后触发/失效该比赛排行榜缓存；页面现有逻辑每 5 秒读取一次排行榜。

现有前端排行榜期望 `ContestRankData`，参见 `src/types/index.ts`。请保持该接口响应结构不变，使比赛排行榜页面可直接展示 QWOI 结果。

## 安全及部署

GitHub token 只放在 QWOJ 服务端 secret，scope 尽量限定到 `QWCIF/qwoi`。校验 task、语言、源码大小、比赛权限；对 dispatch 做速率限制和幂等处理；不要记录 token 或完整源码到普通日志。不能把 GitHub token 放到 `VITE_*` 环境变量，因为这些变量会进入浏览器 bundle。

本仓库只包含 Vue 前端，不包含 QWOJ Flask 后端，因此以上代理、Actions run/artifact 查询、持久化和 IOI 汇总需要在后端实现后才能真实评测。接口上线前，前端提交将显示后端错误，不会直接使用 Mock 模拟实际 QWOI 结果。
