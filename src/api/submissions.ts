import { request } from './http'
import type {
  JudgeStatus,
  PageQuery,
  PageResult,
  Submission,
  SubmissionStatusData,
} from '@/types'

/** 提交记录查询参数 */
export interface SubmissionQuery extends PageQuery {
  problemId?: number
  username?: string
  status?: JudgeStatus
}

/** 提交评测状态（由 QWOJ 后端映射 QWOI Actions 状态） */
export function getSubmissionStatus(id: number): Promise<SubmissionStatusData> {
  return request<SubmissionStatusData>({
    url: `/judge/submissions/${id}/status`,
    method: 'GET',
    silent: true,
  })
}

/** 按后端返回的 statusUrl 轮询评测状态。 */
export function getSubmissionStatusByUrl(url: string): Promise<SubmissionStatusData> {
  return request<SubmissionStatusData>({ url, method: 'GET', silent: true })
}

/** 提交记录列表 */
export function getSubmissions(params: SubmissionQuery): Promise<PageResult<Submission>> {
  return request<PageResult<Submission>>({ url: '/submissions', method: 'GET', params })
}

/** 提交详情 */
export function getSubmission(id: number): Promise<Submission> {
  return request<Submission>({ url: `/submissions/${id}`, method: 'GET' })
}

/** 删除提交记录（管理后台） */
export function deleteSubmission(id: number): Promise<void> {
  return request<void>({ url: `/submissions/${id}`, method: 'DELETE' })
}
