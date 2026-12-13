/**
 * 私有题库代理 Mock（/problem-source/**）
 *
 * 目标：在不依赖 GitHub、不依赖 Flask 的前提下，完整模拟后端代理的行为：
 *   仓库索引（meta）+ 题面 Markdown  →  解析  →  与真实接口同构的响应
 *
 * 设计要点：
 * 1. 题面 md 通过 Vite 的 ?raw 在构建期读入，等价于「服务端读取仓库文件」；
 * 2. 解析规则集中在 src/utils/problemMarkdown.ts，后端 Python 实现可直接对齐；
 * 3. 未收录 id 返回业务 404（code=404），复刻 GitHub「私有/不存在一律 404」的语义，
 *    避免 Mock 把「数据缺失」掩盖成空列表；
 * 4. 未提供 md 的题目用 data.ts 的完整题面兜底，保证比赛/提交记录中的题目链接可打开。
 */
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { AxiosHeaders } from 'axios'
import type { PageResult, Problem, ProblemDetail, ProblemSourceMeta } from '@/types'
import { toProblemDetail, toProblemSummary } from '@/utils/problemMarkdown'
import type { MockHandler } from './adapter'
import { mockProblems } from './data'
import { PROBLEM_SOURCE_INDEX } from './problems'

/** 构建期读入全部题面 md，key 形如 './problems/P1001.md' */
const STATEMENT_FILES = import.meta.glob('./problems/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as unknown as Record<string, string>

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function createHeaders(): AxiosHeaders {
  const headers = new AxiosHeaders()
  headers.set('content-type', 'application/json')
  return headers
}

function createResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
): AxiosResponse<T> {
  return { data, status, statusText: 'OK', headers: createHeaders(), config }
}

function ok<T>(config: InternalAxiosRequestConfig, data: T, message = 'ok'): AxiosResponse {
  return createResponse(config, { code: 0, message, data })
}

function fail(config: InternalAxiosRequestConfig, code: number, message: string): AxiosResponse {
  return createResponse(config, { code, message, data: null })
}

function readStatement(meta: ProblemSourceMeta): string | undefined {
  if (!meta.path) return undefined
  return STATEMENT_FILES[`./problems/${meta.path}`]
}

/** 演示兜底：仓库中暂无题面 md 的题目，沿用 data.ts 的完整题面 */
function fallbackDetail(meta: ProblemSourceMeta): ProblemDetail | undefined {
  return mockProblems.find((item) => item.id === meta.id)
}

/** 创建 /problem-source 处理器 */
export function createProblemSourceMockHandler(): MockHandler {
  return async (config: InternalAxiosRequestConfig) => {
    const url = (config.url ?? '').replace(/^\/api/, '')
    const method = (config.method ?? 'get').toLowerCase()
    if (method !== 'get') return config

    /* ===== 题目详情：/problem-source/problems/:id ===== */
    const detailMatch = /^\/problem-source\/problems\/(\d+)$/.exec(url)
    if (detailMatch) {
      await delay(160)
      const id = Number(detailMatch[1])
      const meta = PROBLEM_SOURCE_INDEX.find((item) => item.id === id)
      if (!meta) return fail(config, 404, `题目 #${id} 不存在`)

      const markdown = readStatement(meta)
      if (markdown !== undefined) return ok(config, toProblemDetail(meta, markdown))

      const fallback = fallbackDetail(meta)
      if (fallback) return ok(config, fallback)
      return fail(config, 404, `题目 #${id} 缺少题面文件`)
    }

    /* ===== 题目列表：/problem-source/problems ===== */
    if (url === '/problem-source/problems') {
      await delay(160)
      const params = (config.params ?? {}) as Record<string, string | number>
      const keyword = String(params.keyword ?? '').trim().toLowerCase()

      const matched = keyword
        ? PROBLEM_SOURCE_INDEX.filter(
            (meta) =>
              meta.title.toLowerCase().includes(keyword) ||
              meta.task.toLowerCase().includes(keyword) ||
              meta.tags.some((tag) => tag.toLowerCase().includes(keyword)),
          )
        : PROBLEM_SOURCE_INDEX

      const page = Number(params.page ?? 1) || 1
      const pageSize = Number(params.pageSize ?? 10) || 10
      const start = (page - 1) * pageSize

      const data: PageResult<Problem> = {
        items: matched.slice(start, start + pageSize).map((meta) => toProblemSummary(meta)),
        total: matched.length,
        page,
        pageSize,
      }
      return ok(config, data)
    }

    return config
  }
}
