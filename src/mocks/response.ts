/**
 * Mock 响应工具
 *
 * 各 Mock 处理器（认证/资源/提交/题面）共用同一套响应构造逻辑，
 * 避免每个文件各写一份 ok/fail —— 一旦统一响应结构变化（如加 traceId），只改这里。
 */
import { AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

/** 模拟网络延迟，便于验证 loading / 骨架屏 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function createHeaders(init?: Record<string, string>): AxiosHeaders {
  const headers = new AxiosHeaders()
  headers.set('content-type', 'application/json')
  if (init) Object.entries(init).forEach(([k, v]) => headers.set(k, v))
  return headers
}

/**
 * 构造 AxiosResponse
 *
 * 注意：自定义 adapter 返回的响应不会经过 axios 的 validateStatus 校验，
 * 因此这里默认 status=200，错误一律用业务 code 表达（与后端统一响应结构一致）。
 */
export function createResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
  headers?: AxiosHeaders,
): AxiosResponse<T> {
  return { data, status, statusText: 'OK', headers: headers ?? createHeaders(), config }
}

/** 业务成功响应 */
export function ok<T>(config: InternalAxiosRequestConfig, data: T, message = 'ok'): AxiosResponse {
  return createResponse(config, { code: 0, message, data })
}

/** 业务失败响应（code 由调用方给出，见 AUTH_ERROR_CODES 等约定） */
export function fail(
  config: InternalAxiosRequestConfig,
  code: number,
  message: string,
): AxiosResponse {
  return createResponse(config, { code, message, data: null })
}

/**
 * 读取请求头里的 Bearer Token
 * adapter 层拿到的 headers 是 AxiosHeaders 实例，属性名已被规范化，必须用 get() 读取
 */
export function getBearerToken(config: InternalAxiosRequestConfig): string | null {
  const raw = config.headers.get('Authorization')
  const auth = typeof raw === 'string' ? raw : ''
  return auth.startsWith('Bearer ') ? auth.slice(7) : null
}
