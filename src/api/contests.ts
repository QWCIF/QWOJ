import { request } from './http'
import type {
  Contest,
  ContestDetail,
  ContestUpsertPayload,
  PageQuery,
  PageResult,
  RankingItem,
} from '@/types'

/** 比赛列表 */
export function getContests(params: PageQuery): Promise<PageResult<Contest>> {
  return request<PageResult<Contest>>({ url: '/contests', method: 'GET', params })
}

/** 比赛详情 */
export function getContest(id: number): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'GET' })
}

/** 比赛排行榜 */
export function getContestRank(id: number, params: PageQuery): Promise<PageResult<RankingItem>> {
  return request<PageResult<RankingItem>>({ url: `/contests/${id}/rank`, method: 'GET', params })
}

/** 创建比赛（管理后台） */
export function createContest(payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: '/contests', method: 'POST', data: payload })
}

/** 更新比赛（管理后台） */
export function updateContest(id: number, payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'PUT', data: payload })
}

/** 删除比赛（管理后台） */
export function deleteContest(id: number): Promise<void> {
  return request<void>({ url: `/contests/${id}`, method: 'DELETE' })
}
