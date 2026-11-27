/**
 * 环境变量统一访问封装
 * 全站禁止直接散落 import.meta.env，统一从这里读取。
 */

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api'

export const UPLOAD_MODE: 'file' | 'json' =
  import.meta.env.VITE_UPLOAD_MODE === 'json' ? 'json' : 'file'

export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK === 'true'

export const TOKEN_KEY: string = import.meta.env.VITE_TOKEN_KEY || 'qwoj_token'

export const APP_TITLE: string = import.meta.env.VITE_APP_TITLE || 'QWOJ'

export const CLIENT_VERSION: string = '0.1.0'
