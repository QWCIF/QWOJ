# QWOI 评测接入与 IOI 排名（已实现）

QWOJ 前端只把提交发给同源后端，**浏览器不接触 GitHub token，也不直接调用 Actions**。
后端持有最小权限的 GitHub 凭据，负责触发 QWOI、跟踪 Actions run、读取 artifact，并把结果落库。

## 提交契约

前端：

```ts
POST /api/judge/submissions
{ problemId, language: 'cpp14' | 'python3', source_content: <base64>, contestId? }
```

后端校验：登录态、题目存在、题目支持该语言、比赛进行中、题目属于比赛、用户在参赛名单内、
比赛允许该语言、源码 base64/大小/UTF-8、提交频率。通过后创建提交记录，
`language` 映射 QWOI 语言：`cpp14 → cpp14`、`python3 → py`。

响应：

```json
{
  "code": 0,
  "message": "提交成功",
  "data": {
    "submissionId": 12,
    "status": "pending",
    "statusUrl": "/api/judge/submissions/12/status",
    "resultFileUrl": "/api/judge/submissions/12/result"
  }
}
```

## 触发 QWOI（github 模式）

```http
POST https://api.github.com/repos/QWCIF/qwoi/dispatches
{
  "event_type": "judge",
  "client_payload": {
    "lang": "cpp14",
    "task": "C1",
    "player": "u7",
    "source_content": "<base64>",
    "submission_id": "<32 位随机 hex>",
    "problem_repo": "QWCIF/qwoi-problems",
    "problem_ref": "main"
  }
}
```

`QWCIF/qwoi` 的 `judge.yml` 会：

- 用 `submission_id` 写入 run-name：`评测 <player> - <task> - sub <id> (#N)`；
- checkout 指定题库到 `problems-source/`，断网后执行 `scripts/run_tests.py`；
- 上传 artifact：`result-u<userId>-<task>-<runNumber>`，内含 `result.json`。

> `repository_dispatch` 的 JSON 总大小上限为 64KB，base64 放大 4/3，所以后端默认源码上限 40KB。

## 状态轮询与结果

- worker 每 5 秒（可配）扫描未完成的提交；
- 用 run-name 里的 `sub <submission_id> (` 精确绑定 run，**不按「最新 run」匹配并发提交**；
- Actions 状态映射：`queued/waiting/requested → pending`，`in_progress → judging`；
  `completed` 后按 `conclusion` 判成功或失败；
- 成功时下载 artifact，校验文件名前缀 `result-u<userId>-<task>-`，解压 `result.json`；
- 结果字段：`verdict / score / total_score / tests[] / subtasks[] / max_time_ms / max_mem_kb / compile_msg`；
- `verdict` 映射到前端状态：

| QWOI | 前端 |
| --- | --- |
| AC | accepted |
| WA | wrong_answer |
| TLE | time_limit_exceeded |
| MLE | memory_limit_exceeded |
| RE | runtime_error |
| CE | compile_error |
| IE | system_error |

- workflow 失败、artifact 缺失、读取异常、超时（默认 900s）都会落 `system_error`，
  并保存一条可展示的 IE 结果，避免前端无限轮询。

轮询接口：

```
GET /api/judge/submissions/:id/status  -> { submissionId, status, progress }
GET /api/judge/submissions/:id/result  -> QWOI result.json（application/json）
```

同一个提交只有本人和管理员可见。

## local 模式

`QWOJ_JUDGE_MODE=local` 时，worker 直接执行
`qwoi/scripts/run_tests.py --lang <qwoi 语言> --task <task> --player u<id> ... --problems <题库>`，
把生成的 `result.json` 按同一套逻辑落库。用于 Linux 开发/自测；Windows 现场使用 github 模式。

## IOI 排名

`GET /api/contests/:id/rank` 由后端实时计算，前端每 5 秒刷新一次：

- 只统计该比赛、已到终态、且创建时间落在 `[startTime, endTime)` 的提交；
- 封榜期间（`freezeAt ≤ now < endTime`）忽略封榜后的提交，返回 `frozen: true`；
- 每人每题取最高分；同分取更早达成的时间；
- 总分为各题最高分之和；`solvedCount` 按满分题数；
- 同分排序：最后得分时间更早者靠前，再按用户 ID；
- 返回结构：

```json
{
  "contestId": 1,
  "format": "ioi",
  "problems": [{ "id": 3, "title": "C1 ...", "points": 100 }],
  "rows": [{
    "rank": 1, "userId": 7, "username": "alice", "nickname": "Alice",
    "totalScore": 100, "solvedCount": 1,
    "cells": [{ "problemId": 3, "score": 100, "status": "accepted",
                "submitTime": "2026-12-12T01:00:00Z", "attempts": 2 }]
  }],
  "updatedAt": "2026-12-12T01:05:00Z",
  "frozen": false
}
```

成绩导出：`GET /api/contests/:id/export.csv`（管理员，UTF-8 BOM）。
