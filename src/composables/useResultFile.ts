import { ref, onScopeDispose } from 'vue'
import type { AxiosResponse } from 'axios'
import { normalizeApiUrl, requestBlob } from '@/api/http'
import { getSubmissionStatus, getSubmissionStatusByUrl } from '@/api/submissions'
import {
  downloadBlob,
  extractBlobError,
  isJsonContentType,
  parseContentDispositionFileName,
  readBlobAsJson,
} from '@/utils/file'
import type { FileResult, JudgeCase, JudgeResult, JudgeStatus } from '@/types'

export interface ResultFileOptions {
  submissionId: number
  statusUrl?: string
  resultFileUrl?: string
  pollInterval?: number
  pollTimeout?: number
  onStatusChange?: (status: JudgeStatus, progress?: number) => void
}

const TERMINAL_STATUSES: JudgeStatus[] = [
  'accepted',
  'wrong_answer',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'runtime_error',
  'compile_error',
  'system_error',
]

const QWOI_VERDICTS: Record<string, JudgeStatus> = {
  AC: 'accepted',
  WA: 'wrong_answer',
  TLE: 'time_limit_exceeded',
  MLE: 'memory_limit_exceeded',
  RE: 'runtime_error',
  CE: 'compile_error',
  IE: 'system_error',
  pending: 'pending',
  judging: 'judging',
  accepted: 'accepted',
  wrong_answer: 'wrong_answer',
  time_limit_exceeded: 'time_limit_exceeded',
  memory_limit_exceeded: 'memory_limit_exceeded',
  runtime_error: 'runtime_error',
  compile_error: 'compile_error',
  system_error: 'system_error',
}

function mapStatus(value: unknown): JudgeStatus {
  return typeof value === 'string' ? QWOI_VERDICTS[value] ?? 'system_error' : 'system_error'
}

/** 将 QWOI result.json 转为现有结果组件使用的数据结构。 */
function normalizeJudgeResult(value: unknown): JudgeResult {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const rawTests = Array.isArray(raw.tests) ? raw.tests : []
  const cases: JudgeCase[] = rawTests.map((item, index) => {
    const test = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    return {
      name: String(test.name ?? `test-${index + 1}`),
      status: mapStatus(test.verdict ?? test.status),
      timeUsed: Number(test.time_ms ?? test.timeUsed ?? 0),
      memoryUsed: Number(test.mem_kb ?? 0) / 1024 || Number(test.memoryUsed ?? 0),
      score: Number(test.score ?? 0),
    }
  })

  return {
    submissionId: Number(raw.submissionId ?? raw.submission_id ?? 0),
    status: mapStatus(raw.verdict ?? raw.status),
    score: Number(raw.score ?? 0),
    timeUsed: Number(raw.max_time_ms ?? raw.timeUsed ?? raw.time_ms ?? 0),
    memoryUsed: Number(raw.max_mem_kb ?? 0) / 1024 || Number(raw.memoryUsed ?? 0),
    message: String(raw.message ?? raw.compile_msg ?? raw.verdict ?? ''),
    cases,
    compileOutput: typeof raw.compile_msg === 'string' ? raw.compile_msg : undefined,
  }
}

export function isTerminalStatus(status: JudgeStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

export function useResultFile() {
  const loading = ref(false)
  const polling = ref(false)
  const status = ref<JudgeStatus | null>(null)
  const progress = ref(0)
  const judgeResult = ref<JudgeResult | null>(null)
  const fileResult = ref<FileResult<JudgeResult> | null>(null)
  const error = ref<string | null>(null)

  let timer: number | null = null
  let disposed = false
  let resolveSleep: (() => void) | null = null

  function clearTimer(): void {
    if (timer !== null) {
      window.clearTimeout(timer)
      timer = null
    }
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      resolveSleep = resolve
      timer = window.setTimeout(() => {
        timer = null
        resolveSleep = null
        resolve()
      }, ms)
    })
  }

  function wake(): void {
    resolveSleep?.()
    resolveSleep = null
  }

  async function pollStatus(options: ResultFileOptions): Promise<boolean> {
    polling.value = true
    error.value = null
    const interval = options.pollInterval ?? 1500
    const timeout = options.pollTimeout ?? 15 * 60_000
    const start = Date.now()

    while (!disposed) {
      if (Date.now() - start > timeout) {
        error.value = '评测仍未完成，请稍后刷新提交结果'
        polling.value = false
        return false
      }
      try {
        const data = options.statusUrl
          ? await getSubmissionStatusByUrl(normalizeApiUrl(options.statusUrl))
          : await getSubmissionStatus(options.submissionId)
        status.value = data.status
        progress.value = data.progress ?? progress.value
        options.onStatusChange?.(data.status, data.progress)
        if (isTerminalStatus(data.status)) {
          polling.value = false
          return true
        }
      } catch {
        // 暂时性 GitHub Actions/API 错误静默重试。
      }
      await sleep(interval)
    }
    polling.value = false
    return false
  }

  async function fetchResult(submissionId: number, resultFileUrl?: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const url = resultFileUrl
        ? normalizeApiUrl(resultFileUrl)
        : `/judge/submissions/${submissionId}/result`
      const response: AxiosResponse<Blob> = await requestBlob({ url, method: 'GET', silent: true })
      await handleResultBlob(response, submissionId)
    } catch (e) {
      await handleResultError(e)
    } finally {
      loading.value = false
    }
  }

  async function handleResultBlob(response: AxiosResponse<Blob>, submissionId: number): Promise<void> {
    const blob = response.data
    const rawContentType = response.headers['content-type']
    const rawDisposition = response.headers['content-disposition']
    const contentType = typeof rawContentType === 'string' ? rawContentType : blob.type ?? ''
    const disposition = typeof rawDisposition === 'string' ? rawDisposition : ''

    if (isJsonContentType(contentType)) {
      const json = await readBlobAsJson<unknown>(blob)
      judgeResult.value = normalizeJudgeResult(json)
      status.value = judgeResult.value.status
      progress.value = 100
      fileResult.value = null
      return
    }

    const fileName =
      parseContentDispositionFileName(disposition) ?? `submission-${submissionId}.out`
    if (!disposition) console.warn('[QWOJ] 未读取到 Content-Disposition 响应头，使用默认文件名')
    fileResult.value = {
      data: null as unknown as JudgeResult,
      fileName,
      contentType,
      blob,
    }
    judgeResult.value = null
  }

  async function handleResultError(e: unknown): Promise<void> {
    const axiosError = e as { response?: { data?: unknown }; message?: string }
    const blob = axiosError.response?.data
    error.value = blob instanceof Blob
      ? await extractBlobError(blob, '获取评测结果失败')
      : axiosError.message ?? '获取评测结果失败'
  }

  async function run(options: ResultFileOptions): Promise<void> {
    reset()
    loading.value = true
    const reachedTerminal = await pollStatus(options)
    if (disposed) {
      loading.value = false
      return
    }
    if (reachedTerminal) await fetchResult(options.submissionId, options.resultFileUrl)
    else loading.value = false
  }

  function download(): void {
    if (fileResult.value) downloadBlob(fileResult.value.blob, fileResult.value.fileName)
  }

  function reset(): void {
    clearTimer()
    disposed = false
    loading.value = false
    polling.value = false
    status.value = null
    progress.value = 0
    judgeResult.value = null
    fileResult.value = null
    error.value = null
  }

  function cancel(): void {
    disposed = true
    clearTimer()
    wake()
    polling.value = false
    loading.value = false
  }

  function dispose(): void {
    disposed = true
    clearTimer()
    wake()
  }

  onScopeDispose(dispose)

  return {
    loading,
    polling,
    status,
    progress,
    judgeResult,
    fileResult,
    error,
    run,
    fetchResult,
    download,
    reset,
    cancel,
    dispose,
  }
}
