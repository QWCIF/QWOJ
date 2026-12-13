import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'

import { API_BASE_URL } from '@/utils/env'
import { clearSession, getToken } from '@/utils/token'
import { AUTH_ERROR_CODES, type ApiResponse } from '@/types'

// 扩展 AxiosRequestConfig：
// - silent：静默错误（轮询、结果文件获取等场景由调用方自行处理，不弹全局提示）
// - skipAuthRedirect：401 不触发全局「登录已过期」流程（登录/注册/改密等表单自行处理错误）
declare module 'axios' {
  export interface AxiosRequestConfig {
    /** 为 true 时，网络/HTTP 错误不弹全局 Message */
    silent?: boolean
    /** 为 true 时，401 / 会话失效不触发全局登出与跳转 */
    skipAuthRedirect?: boolean
  }
}

/** 业务错误 */
export class ApiError extends Error {
  code: number
  status?: number

  constructor(code: number, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/** 约定业务成功码 */
const SUCCESS_CODE = 0

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
})

// 请求拦截器：自动附加 Bearer Token（GET 文件请求同样携带）
http.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

/* ===== 会话失效统一处置 ===== */

/** 401 / 会话失效回调：由 router/authBridge.ts 注入，避免 http 层直接依赖 store 与 router */
type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

/**
 * 注册会话失效处理器（全局唯一）
 *
 * 为什么用回调而不是在这里直接 import store / router：
 * http → store → api/http 会形成循环依赖，Vite ESM 下表现为运行时 undefined。
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

/** 触发会话失效流程（未注册处理器时退化为「清会话 + 提示」） */
function notifyUnauthorized(): void {
  if (unauthorizedHandler) {
    unauthorizedHandler()
    return
  }
  clearSession()
  ElMessage.error('登录已过期，请重新登录')
}

/** 是否「会话失效」类错误（业务码 40105 / HTTP 401 / 业务码 401） */
export function isSessionExpiredError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return (
      error.code === AUTH_ERROR_CODES.SESSION_EXPIRED || error.code === 401 || error.status === 401
    )
  }
  if (error instanceof AxiosError) {
    return error.response?.status === 401
  }
  return false
}

/** 判断任意错误是否为 HTTP 401（供调用方区分「密码错误」与「登录过期」） */
export function isUnauthorizedError(error: unknown): boolean {
  return isSessionExpiredError(error)
}

/**
 * 提取可直接展示给用户的中文错误文案
 * 统一入口，避免页面里各写一份 `error?.response?.data?.message`。
 */
export function getApiErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: string } | undefined
    if (data?.message) return data.message
    return resolveErrorMessage(error)
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/**
 * 把 axios 的英文错误翻译成可执行的中文提示。
 * 尤其是「后端没启动」这类问题：默认只会显示 Network Error，排查成本极高。
 */
function resolveErrorMessage(error: AxiosError): string {
  const data = error.response?.data as { message?: string } | undefined
  if (data?.message) return data.message

  if (!error.response) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return '请求超时，请检查网络后重试'
    }
    return `网络连接失败：无法访问 ${API_BASE_URL}，请确认后端服务已启动`
  }

  const status = error.response.status
  if (status === 401) return '登录已过期，请重新登录'
  if (status === 403) return '没有权限执行该操作'
  if (status === 404) return '接口不存在（404），请确认后端路由是否已实现'
  if (status === 429) return '请求过于频繁，请稍后重试'
  return error.message || '网络请求失败'
}

// 响应拦截器：统一处理传输层错误；业务错误由 request() 解包时抛出
http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // 主动取消（AbortController）属于正常流程，由调用方处理，不弹全局提示
    if (error.code === 'ERR_CANCELED') return Promise.reject(error)

    const config = error.config
    const silent = config?.silent === true
    const skipAuthRedirect = config?.skipAuthRedirect === true
    const status = error.response?.status

    // 401：会话失效（与 silent 无关 —— 静默请求同样需要登出）
    if (status === 401) {
      if (!skipAuthRedirect) notifyUnauthorized()
      return Promise.reject(error)
    }

    if (silent) return Promise.reject(error)

    if (status === 403) {
      ElMessage.error('没有权限执行该操作')
    } else if (status && status >= 500) {
      ElMessage.error('服务器繁忙，请稍后重试')
    } else {
      ElMessage.error(resolveErrorMessage(error))
    }
    return Promise.reject(error)
  },
)

/**
 * 发起请求并解包统一响应结构 { code, message, data }
 * 业务 code !== 0 时抛出 ApiError。
 */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await http.request<ApiResponse<T> | T>(config)
  const body = response.data

  if (body && typeof body === 'object' && 'code' in (body as ApiResponse<T>)) {
    const res = body as ApiResponse<T>
    if (res.code !== SUCCESS_CODE) {
      // 业务层「会话失效」（Mock / 部分后端用 200 + code 表达）：同样走全局登出流程
      if (res.code === AUTH_ERROR_CODES.SESSION_EXPIRED && config.skipAuthRedirect !== true) {
        notifyUnauthorized()
      }
      throw new ApiError(res.code, res.message || '请求失败', response.status)
    }
    return res.data
  }

  // 兼容非标准结构，原样返回
  return body as T
}

/**
 * 以 Blob 形式请求文件（结果文件下载）
 * 返回完整响应，便于读取 Content-Type 与 Content-Disposition 响应头。
 */
export async function requestBlob(config: AxiosRequestConfig): Promise<AxiosResponse<Blob>> {
  return http.request<Blob>({ ...config, responseType: 'blob' })
}

/**
 * 归一化后端返回的 URL，避免与 axios baseURL 重复拼接。
 * 后端返回的 statusUrl / resultFileUrl 通常是挂载点下的绝对路径（如 /api/submissions/1/status），
 * 而 axios 实例已配置 baseURL=/api，直接传入会拼成 /api/api/...。
 * 仅当 URL 以 baseURL 开头时剥离该前缀；完整 URL（http/https）或相对路径原样返回。
 */
export function normalizeApiUrl(url: string): string {
  if (!url) return url
  const base = API_BASE_URL.replace(/\/+$/, '')
  if (!base) return url
  if (url === base) return '/'
  if (url.startsWith(`${base}/`)) return url.slice(base.length) || '/'
  return url
}

export default http
