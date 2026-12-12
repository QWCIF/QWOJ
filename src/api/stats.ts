import { request } from './http'

/** 首页统计（公开接口） */
export interface SiteStats {
  problems: number
  contests: number
  users: number
  submissions: number
}

export function getStats(): Promise<SiteStats> {
  return request<SiteStats>({ url: '/stats', method: 'GET' })
}
