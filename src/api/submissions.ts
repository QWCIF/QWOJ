import { request } from './http'
import type {
  PageQuery,
  PageResult,
  Submission,
  SubmissionStatusData,
  SubmissionUploadData,
  SubmissionUploadPayload,
} from '@/types'

/**
 * 降级模式：直接 POST JSON body 提交（VITE_UPLOAD_MODE=json 时使用）
 */
export function uploadSubmissionJson(payload: SubmissionUploadPayload): Promise<SubmissionUploadData> {
  return request<SubmissionUploadData>({ url: '/submissions', method: 'POST', data: payload })
}

/** 提交记录列表 */
export function getSubmissions(params: PageQuery): Promise<PageResult<Submission>> {
  return request<PageResult<Submission>>({ url: '/submissions', method: 'GET', params })
}

/** 提交详情 */
export function getSubmission(id: number): Promise<Submission> {
  return request<Submission>({ url: `/submissions/${id}`, method: 'GET' })
}

/** 提交评测状态（轮询用） */
export function getSubmissionStatus(id: number): Promise<SubmissionStatusData> {
  return request<SubmissionStatusData>({ url: `/submissions/${id}/status`, method: 'GET' })
}
