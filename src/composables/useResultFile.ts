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
import type { FileResult, JudgeResult, JudgeStatus } from '@/types'

export interface ResultFileOptions {
  submissionId: number
  /** 后端返回的轮询地址（可选，优先使用；否则走 /submissions/:id/status） */
  statusUrl?: string
  /** 后端返回的结果文件地址（可选，优先使用；否则走 /submissions/:id/result-file） */
  resultFileUrl?: string
  /** 轮询间隔（毫秒） */
  pollInterval?: number
  /** 轮询超时（毫秒） */
  pollTimeout?: number
  /** 状态变化回调（供 UI 更新 Pending/Judging） */
  onStatusChange?: (status: JudgeStatus, progress?: number) => void
}

/** 终态集合（这些状态无需再轮询） */
const TERMINAL_STATUSES: JudgeStatus[] = [
  'accepted',
  'wrong_answer',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'runtime_error',
  'compile_error',
  'system_error',
]

/** 判断是否为评测终态 */
export function isTerminalStatus(status: JudgeStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

/**
 * 结果文件获取 composable
 * 完整流程：轮询状态 → 终态后 GET 结果文件 → 按 Content-Type 解析为 JudgeResult 或触发下载。
 * 支持轮询超时、AbortController 取消、组件卸载清理。
 */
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

  /** 可被 dispose 主动唤醒的延时 */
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

  /** 轮询状态直至终态，返回是否成功进入终态 */
  async function pollStatus(options: ResultFileOptions): Promise<boolean> {
    polling.value = true
    error.value = null

    const interval = options.pollInterval ?? 1500
    const timeout = options.pollTimeout ?? 60_000
    const start = Date.now()

    while (!disposed) {
      if (Date.now() - start > timeout) {
        error.value = '评测超时，请稍后手动刷新查看结果'
        polling.value = false
        return false
      }

      try {
        const data = options.statusUrl
          ? await getSubmissionStatusByUrl(options.statusUrl)
          : await getSubmissionStatus(options.submissionId)
        status.value = data.status
        progress.value = data.progress ?? progress.value
        options.onStatusChange?.(data.status, data.progress)

        if (isTerminalStatus(data.status)) {
          polling.value = false
          return true
        }
      } catch {
        // 轮询失败静默，等待下一轮重试
      }

      await sleep(interval)
    }

    polling.value = false
    return false
  }

  /** 获取并解析结果文件（Blob） */
  async function fetchResult(submissionId: number, resultFileUrl?: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const url = resultFileUrl
        ? normalizeApiUrl(resultFileUrl)
        : `/submissions/${submissionId}/result-file`
      // 统一 responseType: 'blob'；静默错误由本 composable 统一处理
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
      // JSON 评测结果：UTF-8 解码后 JSON.parse 展示
      const json = await readBlobAsJson<JudgeResult>(blob)
      judgeResult.value = json
      status.value = json.status
      progress.value = 100
      fileResult.value = null
      return
    }

    // 非 JSON：作为文件下载，解析文件名
    const fileName =
      parseContentDispositionFileName(disposition) ?? `submission-${submissionId}.out`
    if (!disposition) {
      // 跨域读不到 Content-Disposition 时使用默认文件名并提示（Flask 需配置 Access-Control-Expose-Headers）
      console.warn('[QWOJ] 未读取到 Content-Disposition 响应头，使用默认文件名')
    }
    fileResult.value = {
      data: null as unknown as JudgeResult,
      fileName,
      contentType,
      blob,
    }
    judgeResult.value = null
  }

  async function handleResultError(e: unknown): Promise<void> {
    // 错误响应也可能是 Blob，需读取文本并尝试解析 JSON 错误信息
    const axiosError = e as { response?: { data?: unknown }; message?: string }
    const blob = axiosError.response?.data
    if (blob instanceof Blob) {
      error.value = await extractBlobError(blob, '获取结果文件失败')
    } else {
      error.value = axiosError.message ?? '获取结果文件失败'
    }
  }

  /** 完整流程：轮询 → 获取结果文件 */
  async function run(options: ResultFileOptions): Promise<void> {
    reset()
    loading.value = true
    const reachedTerminal = await pollStatus(options)
    if (disposed) {
      loading.value = false
      return
    }
    if (reachedTerminal) {
      await fetchResult(options.submissionId, options.resultFileUrl)
    } else {
      loading.value = false
    }
  }

  /** 下载当前结果文件（仅 fileResult 场景可用） */
  function download(): void {
    if (fileResult.value) {
      const { blob, fileName } = fileResult.value
      downloadBlob(blob, fileName)
    }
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

  /** 取消当前轮询/获取（可再次 reset 后复用） */
  function cancel(): void {
    disposed = true
    clearTimer()
    wake()
    polling.value = false
    loading.value = false
  }

  /** 组件卸载清理：停止轮询、唤醒挂起的延时 */
  function dispose(): void {
    disposed = true
    clearTimer()
    wake()
  }

  // 在组件 setup 作用域内自动注册卸载清理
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
