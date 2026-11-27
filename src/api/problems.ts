import { request } from './http'
import type { PageQuery, PageResult, Problem, ProblemDetail } from '@/types'

/** 题目列表 */
export function getProblems(params: PageQuery): Promise<PageResult<Problem>> {
  return request<PageResult<Problem>>({ url: '/problems', method: 'GET', params })
}

/** 题目详情 */
export function getProblem(id: number): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: `/problems/${id}`, method: 'GET' })
}
