import { request } from './http'
import type { AuthData, LoginPayload, RegisterPayload, User } from '@/types'

/** 登录 */
export function login(payload: LoginPayload): Promise<AuthData> {
  return request<AuthData>({ url: '/auth/login', method: 'POST', data: payload })
}

/** 注册 */
export function register(payload: RegisterPayload): Promise<AuthData> {
  return request<AuthData>({ url: '/auth/register', method: 'POST', data: payload })
}

/** 获取当前登录用户 */
export function getMe(): Promise<User> {
  return request<User>({ url: '/auth/me', method: 'GET' })
}
