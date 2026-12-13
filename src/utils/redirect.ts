import type { LocationQueryValue, RouteLocationRaw } from 'vue-router'

/**
 * 登录回跳地址安全校验
 *
 * 为什么要校验：
 * 登录页会读取 ?redirect= 并 router.push(它)。若直接信任外部输入，
 * 攻击者可构造 /login?redirect=https://evil.com 做钓鱼跳转（开放重定向）。
 * 这里只允许「站内绝对路径」，拒绝协议、协议相对地址（//evil.com）与登录页自身（防循环）。
 */

/** 登录/注册页自身路径，回跳时应忽略，避免循环 */
const AUTH_PATHS = ['/login', '/register']

function isAuthPath(path: string): boolean {
  const [pathname = ''] = path.split(/[?#]/)
  return AUTH_PATHS.some((authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`))
}

/** 把 query 里的原始值（可能是数组/空）归一为单个字符串 */
function toSingleString(raw: LocationQueryValue | LocationQueryValue[] | undefined): string {
  if (Array.isArray(raw)) return raw[0] ?? ''
  return raw ?? ''
}

/**
 * 归一化回跳地址
 * @param raw 原始 redirect 值（来自 route.query.redirect，类型不可信）
 * @param fallback 兜底地址，默认首页
 */
export function sanitizeRedirect(raw: unknown, fallback = '/'): string {
  const value = Array.isArray(raw) ? toSingleString(raw) : typeof raw === 'string' ? raw : ''
  const target = value.trim()

  if (!target) return fallback

  // 只接受站内绝对路径：必须以单个 / 开头
  if (!target.startsWith('/')) return fallback
  // 拒绝协议相对地址 //evil.com 与反斜杠变体（部分浏览器把 /\evil.com 当作 //evil.com）
  if (target.startsWith('//') || target.startsWith('/\\')) return fallback
  // 拒绝回到登录/注册页
  if (isAuthPath(target)) return fallback

  return target
}

/** 从路由 query 中取回跳地址 */
export function resolveRedirectQuery(
  query: Record<string, LocationQueryValue | LocationQueryValue[]>,
  fallback = '/',
): string {
  return sanitizeRedirect(toSingleString(query.redirect), fallback)
}

/** 构造登录页跳转目标（携带回跳地址） */
export function buildLoginLocation(redirect?: string): RouteLocationRaw {
  const safe = redirect ? sanitizeRedirect(redirect) : ''
  if (!safe || safe === '/') return { name: 'login' }
  return { name: 'login', query: { redirect: safe } }
}

/** 构造注册页跳转目标（保留回跳地址，注册成功后继续回跳） */
export function buildRegisterLocation(redirect?: string): RouteLocationRaw {
  const safe = redirect ? sanitizeRedirect(redirect) : ''
  if (!safe || safe === '/') return { name: 'register' }
  return { name: 'register', query: { redirect: safe } }
}
