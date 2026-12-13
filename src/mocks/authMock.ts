/**
 * 认证类 Mock（登录 / 注册 / 当前用户 / 登出 / 改密 / 改资料）
 *
 * 为什么单独拆文件：
 * 1. 认证是「所有接口的前置条件」，token 解析与身份判定需要被资源类 Mock 复用；
 * 2. 登录必须校验密码，否则前端无法验证失败分支（错误提示、回跳、重试）；
 * 3. token 带过期时间，可以让「会话过期 → 自动登出 → 跳登录」这条链路在 Mock 下可测。
 *
 * token 结构：mock-token-<userId>-<expiresAtMs>
 * - userId 在前，兼容历史 token（mock-token-<userId>，视为永不过期）
 * - expiresAtMs 为毫秒时间戳，过期后由 parseMockToken 判定无效
 *
 * ⚠️ 真实后端替换点：本文件整体删除，接口契约见 docs/ 与各 api 模块注释。
 */
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'

import type { MockHandler } from './adapter'
import { mockAccounts, mockUsers } from './data'
import { delay, fail, getBearerToken, ok } from './response'
import {
  AUTH_ERROR_CODES,
  type AuthData,
  type ChangePasswordPayload,
  type LoginPayload,
  type RegisterPayload,
  type UpdateProfilePayload,
  type User,
} from '@/types'

const TOKEN_PREFIX = 'mock-token'

/** 记住我：7 天（与 VITE_AUTH_TTL_DAYS 默认值一致） */
const PERSIST_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** 不记住我：12 小时（会话级，关闭标签页也会失效） */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000

/** 认证 Mock 负责的路径（其余路径立即放行给后续处理器） */
const AUTH_URLS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/me',
  '/auth/logout',
  '/me/profile',
  '/me/password',
])

export interface MockIdentity {
  userId: number | null
  isAdmin: boolean
}

/** 签发 token（携带过期时间，供前端验证过期逻辑） */
function issueToken(userId: number, ttlMs: number): { token: string; expiresAt: string } {
  const expiresAt = Date.now() + ttlMs
  return {
    token: `${TOKEN_PREFIX}-${userId}-${expiresAt}`,
    expiresAt: new Date(expiresAt).toISOString(),
  }
}

/**
 * 解析并校验 Mock token
 * @returns 有效时返回 userId，无效/过期返回 null
 */
export function parseMockToken(token: string | null): number | null {
  if (!token) return null
  const match = new RegExp(`^${TOKEN_PREFIX}-(\\d+)(?:-(\\d+))?$`).exec(token)
  if (!match) return null

  const [, userIdText, expiresText] = match
  if (expiresText) {
    const expiresAt = Number(expiresText)
    // 过期 → 视为未登录，前端因此能走到「会话失效」分支
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null
  }
  return Number(userIdText)
}

/** 从请求头解析当前身份（供 resourceMock / submissionMock 复用） */
export function resolveMockIdentity(config: InternalAxiosRequestConfig): MockIdentity {
  const userId = parseMockToken(getBearerToken(config))
  const user = userId ? mockUsers.find((u) => u.id === userId) ?? null : null
  return { userId: user?.id ?? null, isAdmin: user?.role === 'admin' }
}

/** 按用户名查库（Mock 不区分大小写，贴近常见后端行为） */
function findUserByUsername(username: string): User | null {
  const target = username.trim().toLowerCase()
  if (!target) return null
  return mockUsers.find((u) => u.username.toLowerCase() === target) ?? null
}

/** 取当前请求者（无效则返回 null） */
function currentUser(config: InternalAxiosRequestConfig): User | null {
  const userId = parseMockToken(getBearerToken(config))
  return userId ? mockUsers.find((u) => u.id === userId) ?? null : null
}

function sessionExpired(config: InternalAxiosRequestConfig): AxiosResponse {
  return fail(config, AUTH_ERROR_CODES.SESSION_EXPIRED, '登录已过期，请重新登录')
}

/**
 * 创建认证 Mock 处理器
 * 命中返回响应，未命中返回 config（交给后续处理器）。
 */
export function createAuthMockHandler(): MockHandler {
  return (async (config: InternalAxiosRequestConfig) => {
    const url = (config.url ?? '').replace(/^\/api/, '')
    if (!AUTH_URLS.has(url)) return config

    const method = (config.method ?? 'get').toLowerCase()
    await delay(240)

    /* ===== 登录 ===== */
    if (method === 'post' && url === '/auth/login') {
      const body = (config.data ?? {}) as LoginPayload
      const user = findUserByUsername(String(body.username ?? ''))
      const expectedPassword = user ? mockAccounts[user.username] : undefined

      // 用户名不存在与密码错误返回同一个错误码，避免账号枚举
      if (!user || !expectedPassword || expectedPassword !== String(body.password ?? '')) {
        return fail(config, AUTH_ERROR_CODES.INVALID_CREDENTIALS, '用户名或密码错误')
      }

      const ttl = body.remember === false ? SESSION_TTL_MS : PERSIST_TTL_MS
      const { token, expiresAt } = issueToken(user.id, ttl)
      const data: AuthData = { token, user, expiresAt }
      return ok(config, data, '登录成功')
    }

    /* ===== 注册 ===== */
    if (method === 'post' && url === '/auth/register') {
      const body = (config.data ?? {}) as RegisterPayload
      const username = String(body.username ?? '').trim()
      const password = String(body.password ?? '')

      if (findUserByUsername(username)) {
        return fail(config, AUTH_ERROR_CODES.USERNAME_TAKEN, '该用户名已被占用')
      }
      if (password.length < 6) {
        return fail(config, 400, '密码至少 6 位')
      }

      const user: User = {
        id: Math.max(0, ...mockUsers.map((u) => u.id)) + 1,
        username,
        nickname: String(body.nickname ?? '').trim() || username,
        email: body.email?.trim() || undefined,
        role: 'student',
        createdAt: new Date().toISOString(),
      }
      mockUsers.push(user)
      // 注册即写入密码表，后续可用新账号正常登录（Mock 重启后失效）
      mockAccounts[user.username] = password

      const { token, expiresAt } = issueToken(user.id, PERSIST_TTL_MS)
      return ok(config, { token, user, expiresAt } satisfies AuthData, '注册成功')
    }

    /* ===== 当前用户 ===== */
    if (method === 'get' && url === '/auth/me') {
      const user = currentUser(config)
      if (!user) return sessionExpired(config)
      return ok(config, user)
    }

    /* ===== 登出 ===== */
    if (method === 'post' && url === '/auth/logout') {
      // 真实后端应在此吊销 token（黑名单/版本号）；Mock 无状态，直接成功
      return ok(config, null, '已退出登录')
    }

    /* ===== 修改个人资料 ===== */
    if (method === 'put' && url === '/me/profile') {
      const user = currentUser(config)
      if (!user) return sessionExpired(config)

      const body = (config.data ?? {}) as UpdateProfilePayload
      const nickname = String(body.nickname ?? '').trim()
      if (!nickname) return fail(config, 400, '昵称不能为空')

      user.nickname = nickname
      user.email = body.email?.trim() || undefined
      return ok(config, user, '资料已更新')
    }

    /* ===== 修改密码 ===== */
    if (method === 'put' && url === '/me/password') {
      const user = currentUser(config)
      if (!user) return sessionExpired(config)

      const body = (config.data ?? {}) as ChangePasswordPayload
      if (mockAccounts[user.username] !== String(body.oldPassword ?? '')) {
        return fail(config, AUTH_ERROR_CODES.OLD_PASSWORD_MISMATCH, '原密码不正确')
      }
      const newPassword = String(body.newPassword ?? '')
      if (newPassword.length < 6) return fail(config, 400, '新密码至少 6 位')
      if (newPassword === String(body.oldPassword ?? '')) {
        return fail(config, 400, '新密码不能与原密码相同')
      }

      mockAccounts[user.username] = newPassword
      return ok(config, null, '密码已修改，请重新登录')
    }

    return config
  }) as unknown as MockHandler
}
