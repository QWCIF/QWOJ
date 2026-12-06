import type { AxiosProgressEvent } from 'axios'
import { request } from './http'
import type { Language, SubmissionUploadData } from '@/types'

/**
 * QWOI 使用 repository_dispatch 接收 base64 源码。
 * 此请求只发给 QWOJ 后端代理，GitHub token 绝不能暴露给浏览器。
 */
export interface JudgeDispatchPayload {
  problemId: number
  language: 'cpp14' | 'py'
  source_content: string
  contestId?: number
}

export interface JudgeDispatchCallbacks {
  signal?: AbortSignal
  onUploadProgress?: (percent: number) => void
}

export function dispatchJudgeSubmission(
  payload: JudgeDispatchPayload,
  callbacks?: JudgeDispatchCallbacks,
): Promise<SubmissionUploadData> {
  return request<SubmissionUploadData>({
    url: '/judge/submissions',
    method: 'POST',
    data: payload,
    signal: callbacks?.signal,
    onUploadProgress: (event: AxiosProgressEvent) => {
      if (event.total) callbacks?.onUploadProgress?.(Math.round((event.loaded / event.total) * 100))
    },
  })
}

/** 将源码按 UTF-8 编码为 QWOI 所需的 base64。 */
export function encodeSourceBase64(source: string): string {
  const bytes = new TextEncoder().encode(source)
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

/** 前端语言标识转换为 QWOI lang_spec.py 中使用的名称。 */
export function toQwoiLanguage(language: Language): 'cpp14' | 'py' {
  return language === 'python3' ? 'py' : 'cpp14'
}
