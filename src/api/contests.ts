import { request } from './http'
import type { Contest, ContestDetail, PageQuery, PageResult, RankingItem } from '@/types'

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
