import { ref, onScopeDispose } from 'vue'
import axios from 'axios'
import { CLIENT_VERSION } from '@/utils/env'
import { dispatchJudgeSubmission, encodeSourceBase64, toQwoiLanguage } from '@/api/judge'
import type { SubmissionUploadData } from '@/types'

export interface SubmissionUploadOptions {
  problemId: number
  contestId?: number
  language: 'cpp14' | 'python3'
  code: string
}

/** 将源码提交到 QWOJ 后端，由后端安全触发 QWOI GitHub Actions 评测。 */
export function useSubmissionUpload() {
  const uploading = ref(false)
  const progress = ref(0)
  const error = ref<string | null>(null)
  const lastData = ref<SubmissionUploadData | null>(null)

  let controller: AbortController | null = null

  async function upload(options: SubmissionUploadOptions): Promise<SubmissionUploadData | null> {
    uploading.value = true
    progress.value = 0
    error.value = null
    lastData.value = null
    controller = new AbortController()

    try {
      const payload = {
        problemId: options.problemId,
        language: toQwoiLanguage(options.language),
        source_content: encodeSourceBase64(options.code),
        clientTime: new Date().toISOString(),
        clientVersion: CLIENT_VERSION,
        ...(options.contestId !== undefined ? { contestId: options.contestId } : {}),
      }
      const data = await dispatchJudgeSubmission(payload, {
        signal: controller.signal,
        onUploadProgress: (percent) => {
          progress.value = percent
        },
      })
      progress.value = 100
      lastData.value = data
      return data
    } catch (e) {
      error.value = axios.isCancel(e) ? '已取消上传' : e instanceof Error ? e.message : '提交失败'
      return null
    } finally {
      uploading.value = false
      controller = null
    }
  }

  function cancel(): void {
    controller?.abort()
  }

  function reset(): void {
    controller?.abort()
    uploading.value = false
    progress.value = 0
    error.value = null
    lastData.value = null
  }

  onScopeDispose(() => controller?.abort())

  return { uploading, progress, error, lastData, upload, cancel, reset }
}
