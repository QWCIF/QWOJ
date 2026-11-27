import { request } from './http'
import type { PageQuery, PageResult, Problem, ProblemDetail, ProblemUpsertPayload } from '@/types'

/** 题目列表 */
export function getProblems(params: PageQuery): Promise<PageResult<Problem>> {
  return request<PageResult<Problem>>({ url: '/problems', method: 'GET', params })
}

/** 题目详情 */
export function getProblem(id: number): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: `/problems/${id}`, method: 'GET' })
}

/** 创建题目（管理后台） */
export function createProblem(payload: ProblemUpsertPayload): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: '/problems', method: 'POST', data: payload })
}

/** 更新题目（管理后台） */
export function updateProblem(id: number, payload: ProblemUpsertPayload): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: `/problems/${id}`, method: 'PUT', data: payload })
}

/** 删除题目（管理后台） */
export function deleteProblem(id: number): Promise<void> {
  return request<void>({ url: `/problems/${id}`, method: 'DELETE' })
}
