/**
 * 环境变量统一访问封装
 * 全站禁止直接散落 import.meta.env，统一从这里读取。
 */

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api'

export const UPLOAD_MODE: 'file' | 'json' =
  import.meta.env.VITE_UPLOAD_MODE === 'json' ? 'json' : 'file'

export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK === 'true'

export const TOKEN_KEY: string = import.meta.env.VITE_TOKEN_KEY || 'qwoj_token'

/**
 * 会话默认有效期（毫秒）
 *
 * 仅在后端未下发 expiresAt 时兜底；下发时以服务端为准。
 * 注意：这只是「前端的过期判断」，真正的失效由后端 token 校验决定。
 */
export const AUTH_TOKEN_TTL_MS: number = (() => {
  const days = Number(import.meta.env.VITE_AUTH_TTL_DAYS)
  const safeDays = Number.isFinite(days) && days > 0 ? days : 7
  return safeDays * 24 * 60 * 60 * 1000
})()

export const APP_TITLE: string = import.meta.env.VITE_APP_TITLE || 'QWOJ'

export const CLIENT_VERSION: string = '0.1.0'
