import { request } from './http'
import type { PageQuery, PageResult, User, UserUpsertPayload } from '@/types'

/** 用户列表（管理后台） */
export function getUsers(params: PageQuery): Promise<PageResult<User>> {
  return request<PageResult<User>>({ url: '/users', method: 'GET', params })
}

/** 创建用户（管理后台） */
export function createUser(payload: UserUpsertPayload): Promise<User> {
  return request<User>({ url: '/users', method: 'POST', data: payload })
}

/** 更新用户（管理后台） */
export function updateUser(id: number, payload: UserUpsertPayload): Promise<User> {
  return request<User>({ url: `/users/${id}`, method: 'PUT', data: payload })
}

/** 删除用户（管理后台） */
export function deleteUser(id: number): Promise<void> {
  return request<void>({ url: `/users/${id}`, method: 'DELETE' })
}
