import type { AxiosProgressEvent } from 'axios'
import { normalizeApiUrl, request } from './http'
import type {
  JudgeStatus,
  PageQuery,
  PageResult,
  Submission,
  SubmissionStatusData,
  SubmissionUploadData,
  SubmissionUploadPayload,
} from '@/types'

/** 提交记录查询参数 */
export interface SubmissionQuery extends PageQuery {
  problemId?: number
  username?: string
  status?: JudgeStatus
}

/** 上传回调（取消 + 进度） */
export interface UploadCallbacks {
  signal?: AbortSignal
  onUploadProgress?: (percent: number) => void
}

/**
 * 文件模式：multipart/form-data 上传 JSON 文件（默认，VITE_UPLOAD_MODE=file）
 * 字段：file（JSON 文件）、meta（可选 JSON 字符串，含 contestId/problemId/language 等）
 * 注意：不手动设置 Content-Type，由 axios 自动生成 multipart boundary。
 */
export function uploadSubmissionFile(
  file: File,
  meta?: Record<string, unknown>,
  callbacks?: UploadCallbacks,
): Promise<SubmissionUploadData> {
  const formData = new FormData()
  formData.append('file', file)
  if (meta) {
    formData.append('meta', JSON.stringify(meta))
  }
  return request<SubmissionUploadData>({
    url: '/submissions/upload-json',
    method: 'POST',
    data: formData,
    signal: callbacks?.signal,
    onUploadProgress: (e: AxiosProgressEvent) => {
      if (e.total) {
        callbacks?.onUploadProgress?.(Math.round((e.loaded / e.total) * 100))
      }
    },
  })
}

/**
 * 降级模式：直接 POST JSON body 提交（VITE_UPLOAD_MODE=json 时使用）
 */
export function uploadSubmissionJson(
  payload: SubmissionUploadPayload,
  callbacks?: UploadCallbacks,
): Promise<SubmissionUploadData> {
  return request<SubmissionUploadData>({
    url: '/submissions',
    method: 'POST',
    data: payload,
    signal: callbacks?.signal,
  })
}

/** 提交记录列表 */
export function getSubmissions(params: SubmissionQuery): Promise<PageResult<Submission>> {
  return request<PageResult<Submission>>({ url: '/submissions', method: 'GET', params })
}

/** 提交详情 */
export function getSubmission(id: number): Promise<Submission> {
  return request<Submission>({ url: `/submissions/${id}`, method: 'GET' })
}

/** 提交评测状态（轮询用；silent 避免轮询期间频繁弹全局错误） */
export function getSubmissionStatus(id: number): Promise<SubmissionStatusData> {
  return request<SubmissionStatusData>({
    url: `/submissions/${id}/status`,
    method: 'GET',
    silent: true,
  })
}

/** 按后端返回的 statusUrl 轮询状态（优先使用后端地址；silent 避免轮询期间频繁弹全局错误） */
export function getSubmissionStatusByUrl(url: string): Promise<SubmissionStatusData> {
  return request<SubmissionStatusData>({
    url: normalizeApiUrl(url),
    method: 'GET',
    silent: true,
  })
}

/** 删除提交记录（管理后台） */
export function deleteSubmission(id: number): Promise<void> {
  return request<void>({ url: `/submissions/${id}`, method: 'DELETE' })
}
