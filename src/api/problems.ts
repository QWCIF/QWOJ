import { request } from './http'
import type {
  PageQuery,
  PageResult,
  Problem,
  ProblemDetail,
  ProblemUpsertPayload,
  SyncResult,
} from '@/types'

/** 题目列表 */
export function getProblems(params: PageQuery): Promise<PageResult<Problem>> {
  return request<PageResult<Problem>>({ url: '/problems', method: 'GET', params })
}

/** 题目详情 */
export function getProblem(id: number): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: `/problems/${id}`, method: 'GET' })
}

/**
 * 同步题库（管理后台）
 * 题库以 QWCIF/qwoi-problems 为唯一权威，后端拉取后重建题目索引；
 * 此处由调用方自行提示错误，避免与全局拦截器重复弹窗。
 */
export function syncProblems(): Promise<SyncResult> {
  return request<SyncResult>({ url: '/problems/sync', method: 'POST', silent: true })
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
