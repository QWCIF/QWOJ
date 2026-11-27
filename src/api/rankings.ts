import { request } from './http'
import type { PageQuery, PageResult, RankingItem } from '@/types'

/** 全站排行榜 */
export function getRankings(params: PageQuery): Promise<PageResult<RankingItem>> {
  return request<PageResult<RankingItem>>({ url: '/rankings', method: 'GET', params })
}
