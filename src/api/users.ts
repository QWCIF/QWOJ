import { request } from './http'
import type { PageQuery, PageResult, User, UserUpsertPayload } from '@/types'

export function getUsers(params: PageQuery): Promise<PageResult<User>> {
  return request<PageResult<User>>({ url: '/users', method: 'GET', params })
}

export function createUser(payload: UserUpsertPayload): Promise<User> {
  return request<User>({ url: '/users', method: 'POST', data: payload })
}

export function updateUser(id: number, payload: UserUpsertPayload): Promise<User> {
  return request<User>({ url: `/users/${id}`, method: 'PUT', data: payload })
}

export function deleteUser(id: number): Promise<void> {
  return request<void>({ url: `/users/${id}`, method: 'DELETE' })
}

export function importUsers(file: File): Promise<{ created: number; skipped: number }> {
  const form = new FormData()
  form.append('file', file)
  return request<{ created: number; skipped: number }>({ url: '/users/import', method: 'POST', data: form })
}
