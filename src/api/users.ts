import { request } from './http'
import type {
  PageQuery,
  PageResult,
  User,
  UserImportResult,
  UserUpsertPayload,
} from '@/types'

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

/**
 * 批量导入用户（管理后台）
 * multipart 上传 CSV，字段名为 file；错误由调用方提示，避免重复弹窗。
 */
export function importUsers(file: File): Promise<UserImportResult> {
  const formData = new FormData()
  formData.append('file', file)
  return request<UserImportResult>({
    url: '/users/import',
    method: 'POST',
    data: formData,
    silent: true,
  })
}
