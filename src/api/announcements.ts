import { request } from './http'
import type { Announcement } from '@/types'

/** 公告列表 */
export function getAnnouncements(): Promise<Announcement[]> {
  return request<Announcement[]>({ url: '/announcements', method: 'GET' })
}
