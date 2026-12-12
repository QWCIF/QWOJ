import type {
  AxiosInstance,
  AxiosProgressEvent,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios'
import { AxiosHeaders } from 'axios'
import type { JudgeStatus, SubmissionUploadData } from '@/types'

/** 请求拦截器短路返回 AxiosResponse 所需的显式类型适配（避免使用 any） */
type MockRequestHandler = (
  config: InternalAxiosRequestConfig,
) => Promise<InternalAxiosRequestConfig>

/**
 * 提交评测 Mock
 * 通过 axios 请求拦截器短路请求，完整模拟：
 * 上传 JSON 文件 → 返回 submissionId → GET 状态（pending/judging/终态）→ GET 结果文件（Blob）。
 * 真实模式（VITE_USE_MOCK=false）不会注册，此处保留清晰替换点。
 */

let nextSubmissionId = 1001
const pollCountMap = new Map<number, number>()

const BASE_URL = import.meta.env.BASE_URL

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function createHeaders(init?: Record<string, string>): AxiosHeaders {
  const headers = new AxiosHeaders()
  headers.set('content-type', 'application/json')
  if (init) {
    Object.entries(init).forEach(([key, value]) => headers.set(key, value))
  }
  return headers
}

function createResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
  headers?: AxiosHeaders,
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: 'OK',
    headers: headers ?? createHeaders(),
    config,
  }
}

/** 根据 submissionId 模拟不同终态（覆盖全部 7 种终态展示） */
function mockFinalStatus(submissionId: number): JudgeStatus {
  switch (submissionId % 7) {
    case 0:
      return 'accepted'
    case 1:
      return 'wrong_answer'
    case 2:
      return 'time_limit_exceeded'
    case 3:
      return 'memory_limit_exceeded'
    case 4:
      return 'runtime_error'
    case 5:
      return 'compile_error'
    default:
      return 'system_error'
  }
}

function emitProgress(config: InternalAxiosRequestConfig, percent: number): void {
  const event = { loaded: percent, total: 100, bytes: percent } as AxiosProgressEvent
  config.onUploadProgress?.(event)
}

/** 模拟上传：file 模式与 json 降级模式共用 */
async function handleUpload(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  emitProgress(config, 30)
  await delay(400)
  emitProgress(config, 100)

  const submissionId = nextSubmissionId++
  pollCountMap.set(submissionId, 0)

  const data: SubmissionUploadData = {
    submissionId,
    status: 'pending',
    statusUrl: `/api/submissions/${submissionId}/status`,
    resultFileUrl: `/api/submissions/${submissionId}/result-file`,
  }
  return createResponse(config, { code: 0, message: '上传成功', data })
}

/** 模拟状态轮询：pending → judging → 终态 */
async function handleStatus(
  config: InternalAxiosRequestConfig,
  submissionId: number,
): Promise<AxiosResponse> {
  await delay(300)
  const count = (pollCountMap.get(submissionId) ?? 0) + 1
  pollCountMap.set(submissionId, count)

  let status: JudgeStatus
  if (count < 2) status = 'pending'
  else if (count < 3) status = 'judging'
  else status = mockFinalStatus(submissionId)

  const progress = count < 3 ? count * 30 : 100
  return createResponse(config, {
    code: 0,
    message: 'ok',
    data: { submissionId, status, progress },
  })
}

/** 模拟结果文件：部分返回 JSON 评测结果，部分返回 octet-stream 下载文件 */
async function handleResultFile(
  config: InternalAxiosRequestConfig,
  submissionId: number,
): Promise<AxiosResponse> {
  await delay(200)
  const finalStatus = mockFinalStatus(submissionId)
  const isRawDownload = submissionId % 3 === 0

  if (isRawDownload) {
    // 非 JSON：模拟文件下载（octet-stream + Content-Disposition）
    const text = `QWOJ 评测输出文件\nsubmissionId: ${submissionId}\nstatus: ${finalStatus}\n（模拟原始输出）\n`
    const blob = new Blob([text], { type: 'application/octet-stream' })
    return createResponse(
      config,
      blob,
      200,
      createHeaders({
        'content-type': 'application/octet-stream',
        'content-disposition': `attachment; filename="submission-${submissionId}.out"; filename*=UTF-8''submission-${submissionId}.out`,
      }),
    )
  }

  // JSON 评测结果：读取本地 public 文件模拟 GET 结果文件
  const fileName = `${finalStatus}.json`
  const res = await fetch(`${BASE_URL}mock/results/${fileName}`)
  const json = await res.json()
  const blob = new Blob([JSON.stringify(json)], { type: 'application/json' })
  return createResponse(
    config,
    blob,
    200,
    createHeaders({
      'content-type': 'application/json',
      'content-disposition': `attachment; filename="result-${submissionId}.json"; filename*=UTF-8''result-${submissionId}.json`,
    }),
  )
}

/**
 * 提交相关 Mock 路由。
 * 返回 null 表示不处理，继续走真实请求。
 */
async function handleSubmissionRequest(
  config: InternalAxiosRequestConfig,
): Promise<AxiosResponse | null> {
  const url = config.url ?? ''
  const method = (config.method ?? 'get').toLowerCase()

  // 上传（file 模式 + json 降级模式）
  if (method === 'post' && (url.includes('/submissions/upload-json') || /\/submissions$/.test(url))) {
    return handleUpload(config)
  }

  // 状态轮询
  const statusMatch = /\/submissions\/(\d+)\/status/.exec(url)
  if (method === 'get' && statusMatch) {
    return handleStatus(config, Number(statusMatch[1]))
  }

  // 结果文件
  const resultMatch = /\/submissions\/(\d+)\/result-file/.exec(url)
  if (method === 'get' && resultMatch) {
    return handleResultFile(config, Number(resultMatch[1]))
  }

  return null
}

/** 注册提交相关 Mock 拦截器 */
export function setupSubmissionMock(http: AxiosInstance): void {
  http.interceptors.request.use((async (config: InternalAxiosRequestConfig) => {
    const response = await handleSubmissionRequest(config)
    if (!response) return config
    // 挂到自定义 adapter 上让 axios 真正短路（axios 1.x 不允许拦截器直接返回响应对象）
    config.adapter = () => Promise.resolve(response)
    return config
  }) as unknown as MockRequestHandler)
}
