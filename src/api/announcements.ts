import { request } from './http'
import type { Announcement, AnnouncementUpsertPayload } from '@/types'

/** 公告列表 */
export function getAnnouncements(): Promise<Announcement[]> {
  return request<Announcement[]>({ url: '/announcements', method: 'GET' })
}

/** 公告详情（首页/公告列表点击进入详情页） */
export function getAnnouncement(id: number): Promise<Announcement> {
  return request<Announcement>({ url: `/announcements/${id}`, method: 'GET' })
}

/** 创建公告（管理后台） */
export function createAnnouncement(payload: AnnouncementUpsertPayload): Promise<Announcement> {
  return request<Announcement>({ url: '/announcements', method: 'POST', data: payload })
}

/** 更新公告（管理后台） */
export function updateAnnouncement(
  id: number,
  payload: AnnouncementUpsertPayload,
): Promise<Announcement> {
  return request<Announcement>({ url: `/announcements/${id}`, method: 'PUT', data: payload })
}

/** 删除公告（管理后台） */
export function deleteAnnouncement(id: number): Promise<void> {
  return request<void>({ url: `/announcements/${id}`, method: 'DELETE' })
}
