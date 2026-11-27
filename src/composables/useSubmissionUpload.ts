import { ref, onScopeDispose } from 'vue'
import axios from 'axios'
import { CLIENT_VERSION, UPLOAD_MODE } from '@/utils/env'
import { buildSubmissionJsonFile } from '@/utils/file'
import { uploadSubmissionFile, uploadSubmissionJson, type UploadCallbacks } from '@/api/submissions'
import type { Language, SubmissionUploadData, SubmissionUploadPayload } from '@/types'

export interface SubmissionUploadOptions {
  problemId: number
  contestId?: number
  language: Language
  code: string
}

/**
 * 提交上传 composable
 * - 组装 SubmissionUploadPayload
 * - 根据 VITE_UPLOAD_MODE 选择 file（JSON 文件上传）或 json（直接 POST body）模式
 * - 提供上传进度、取消上传（AbortController）、失败重试
 */
export function useSubmissionUpload() {
  const uploading = ref(false)
  const progress = ref(0)
  const error = ref<string | null>(null)
  const lastData = ref<SubmissionUploadData | null>(null)

  let controller: AbortController | null = null

  function buildPayload(options: SubmissionUploadOptions): SubmissionUploadPayload {
    const payload: SubmissionUploadPayload = {
      problemId: options.problemId,
      language: options.language,
      code: options.code,
      clientTime: new Date().toISOString(),
      clientVersion: CLIENT_VERSION,
    }
    if (options.contestId !== undefined) {
      payload.contestId = options.contestId
    }
    return payload
  }

  function buildMeta(options: SubmissionUploadOptions): Record<string, unknown> {
    const meta: Record<string, unknown> = {
      problemId: options.problemId,
      language: options.language,
    }
    if (options.contestId !== undefined) {
      meta.contestId = options.contestId
    }
    return meta
  }

  async function upload(options: SubmissionUploadOptions): Promise<SubmissionUploadData | null> {
    const payload = buildPayload(options)

    uploading.value = true
    progress.value = 0
    error.value = null
    lastData.value = null
    controller = new AbortController()

    const callbacks: UploadCallbacks = {
      signal: controller.signal,
      onUploadProgress: (percent) => {
        progress.value = percent
      },
    }

    try {
      let data: SubmissionUploadData
      if (UPLOAD_MODE === 'file') {
        // 生成 JSON 文件并以 multipart/form-data 上传（默认）
        const file = buildSubmissionJsonFile(payload)
        data = await uploadSubmissionFile(file, buildMeta(options), callbacks)
      } else {
        // 降级：直接 POST JSON body
        data = await uploadSubmissionJson(payload, callbacks)
      }
      progress.value = 100
      lastData.value = data
      return data
    } catch (e) {
      if (axios.isCancel(e)) {
        error.value = '已取消上传'
      } else {
        error.value = e instanceof Error ? e.message : '上传失败'
      }
      return null
    } finally {
      uploading.value = false
      controller = null
    }
  }

  /** 取消当前上传 */
  function cancel(): void {
    controller?.abort()
  }

  /** 重置状态（供组件卸载或重新提交前调用） */
  function reset(): void {
    controller?.abort()
    uploading.value = false
    progress.value = 0
    error.value = null
    lastData.value = null
  }

  // 组件卸载时自动取消进行中的上传
  onScopeDispose(() => {
    controller?.abort()
  })

  return {
    uploading,
    progress,
    error,
    lastData,
    upload,
    cancel,
    reset,
  }
}
