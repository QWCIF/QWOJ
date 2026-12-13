import { TOKEN_KEY } from './env'
import type { AuthSession } from '@/types'

/**
 * 会话持久化
 *
 * 双存储策略：
 * - 记住我（remember=true）→ localStorage，关闭浏览器后仍保持登录
 * - 不记住（remember=false）→ sessionStorage，关闭标签页即失效
 *
 * 一致性约束：写入一侧时必须清空另一侧，否则会出现
 * 「上次记住的旧 token」压过「本次会话级 token」的串号问题。
 *
 * 存储结构（两处同名 key）：
 *   qwoj_token            → token 字符串
 *   qwoj_token__expiresAt → 过期时间戳（毫秒）
 *   qwoj_token__remember  → '1' | '0'
 *   qwoj_token__rememberPref → '1' | '0'（「记住我」的用户偏好，独立于会话，用于回填勾选框）
 */

const EXPIRES_KEY = `${TOKEN_KEY}__expiresAt`
const REMEMBER_KEY = `${TOKEN_KEY}__remember`
const REMEMBER_PREF_KEY = `${TOKEN_KEY}__rememberPref`

type StorageLike = Storage

/** 安全访问 storage：隐私模式 / 禁用 Cookie 时 localStorage 可能抛异常 */
function safeGet(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value)
  } catch {
    // 容量超限或隐私模式：降级为内存态（仅当前会话有效）
  }
}

function safeRemove(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key)
  } catch {
    // ignore
  }
}

function clearStorage(storage: StorageLike): void {
  safeRemove(storage, TOKEN_KEY)
  safeRemove(storage, EXPIRES_KEY)
  safeRemove(storage, REMEMBER_KEY)
}

function parseExpiresAt(raw: string | null): number | null {
  if (!raw) return null
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}

/**
 * 读取当前会话（不做过期清理，供需要原始信息的场景使用）
 * 读取顺序：sessionStorage 优先（当前标签页刚登录的会话更新），其次 localStorage。
 */
export function readSession(): AuthSession | null {
  const sources: Array<{ storage: StorageLike; remember: boolean }> = [
    { storage: sessionStorage, remember: false },
    { storage: localStorage, remember: true },
  ]

  for (const { storage, remember } of sources) {
    const token = safeGet(storage, TOKEN_KEY)
    if (!token) continue
    return {
      token,
      expiresAt: parseExpiresAt(safeGet(storage, EXPIRES_KEY)),
      remember,
    }
  }
  return null
}

/** 会话是否已过期（expiresAt 为 null 视为不过期） */
export function isSessionExpired(session: AuthSession, now = Date.now()): boolean {
  return session.expiresAt !== null && session.expiresAt <= now
}

/**
 * 读取有效会话：过期则顺手清理并返回 null。
 * 所有业务代码都应通过它判断登录态，避免使用已过期 token 发请求。
 */
export function getSession(): AuthSession | null {
  const session = readSession()
  if (!session) return null
  if (isSessionExpired(session)) {
    clearSession()
    return null
  }
  return session
}

/** 写入会话（自动清理另一侧存储，防止串号） */
export function setSession(session: AuthSession): void {
  const target = session.remember ? localStorage : sessionStorage
  const stale = session.remember ? sessionStorage : localStorage

  clearStorage(stale)
  safeSet(target, TOKEN_KEY, session.token)
  safeSet(target, REMEMBER_KEY, session.remember ? '1' : '0')
  if (session.expiresAt !== null) {
    safeSet(target, EXPIRES_KEY, String(session.expiresAt))
  } else {
    safeRemove(target, EXPIRES_KEY)
  }
  safeSet(localStorage, REMEMBER_PREF_KEY, session.remember ? '1' : '0')
}

/** 清除会话（不动「记住我」偏好，便于下次登录回填） */
export function clearSession(): void {
  clearStorage(localStorage)
  clearStorage(sessionStorage)
}

/** 当前有效 token；过期或不存在返回 null */
export function getToken(): string | null {
  return getSession()?.token ?? null
}

/** 当前会话是否有效 */
export function hasValidToken(): boolean {
  return getToken() !== null
}

/** 「记住我」的用户偏好（默认 true，首次访问即为持久登录） */
export function getRememberPreference(): boolean {
  return safeGet(localStorage, REMEMBER_PREF_KEY) !== '0'
}

/* ===== 兼容旧调用方的薄封装 ===== */

/** @deprecated 请使用 setSession —— 此处仅供兼容，默认写入持久会话 */
export function setToken(token: string, expiresAt: number | null = null, remember = true): void {
  setSession({ token, expiresAt, remember })
}

/** @deprecated 请使用 clearSession */
export function removeToken(): void {
  clearSession()
}
