# 私有题库接入说明

题目列表和详情页面通过同源 API 代理读取私有仓库 `QWCIF/qwoi-problems`。浏览器不直接访问 GitHub，也不持有 GitHub token；GitHub 凭据必须只配置在受信任的后端服务中，并只授予该仓库的 Contents: Read 权限。

## 前端代理接口契约

前端请求会经现有 `VITE_API_BASE_URL`（默认 `/api`）发出：

- `GET /problem-source/problems?page=1&pageSize=10&keyword=...` 返回 `{ code: 0, message: "ok", data: { items, total, page, pageSize } }`。
- `GET /problem-source/problems/:id` 返回 `{ code: 0, message: "ok", data: ProblemDetail }`。

`Problem` 和 `ProblemDetail` 字段定义见 `src/types/index.ts`。代理服务负责把仓库的目录、`meta.yml` 和题面 Markdown 转成该格式；同一题目的 `id` 必须稳定，供详情路由、比赛和提交记录引用。题目目录按仓库约定可能位于根目录、`cpp/<TASK>/` 或 `py/<TASK>/`。题目内容可用 README 中的清单作为默认分类与限制来源，详情中的题目描述、输入/输出格式和样例从对应 `<TASK>.md` 解析。

仓库的 `tests/` 目录、`.in`、`.ans` 文件以及其他评测数据**不得通过此代理返回给浏览器**。代理应对路径做仓库内限制，只允许读取预期的 `meta.yml` 和题面 Markdown，并对不可用的题目返回 404。不要将 PAT、GitHub App 私钥或含凭据的 GitHub URL 放入 `VITE_*` 环境变量：Vite 会把这些值打包进公开的前端代码。

## 部署

需要在 QWOJ 的服务端实现上述两个只读代理接口，并在服务端配置有 `QWCIF/qwoi-problems` 读取权限的 GitHub App 安装令牌或细粒度 token。前端开发服务器的 `/api` 代理仍指向 QWOJ 后端；本仓库目前只包含前端，不能安全地直接读取私有 GitHub 仓库，因此代理端点上线前，题目列表/详情请求会显示加载错误。
