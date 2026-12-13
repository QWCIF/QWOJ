import { request } from './http'
import type { StatsOverview } from '@/types'

export interface StatsOverviewOptions {
  /** 静默请求：首页把它当可降级数据源，接口未上线时不应弹全局错误提示 */
  silent?: boolean
}

/**
 * 站点总览统计
 *
 * 首页数据卡片专用：此前用「排行榜接口的 total」充当注册用户数，语义错误且多拉一次榜单，
 * 改为独立的轻量统计接口。
 */
export function getStatsOverview(options?: StatsOverviewOptions): Promise<StatsOverview> {
  return request<StatsOverview>({
    url: '/stats/overview',
    method: 'GET',
    silent: options?.silent === true,
  })
}
