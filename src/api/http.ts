import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'

import { API_BASE_URL } from '@/utils/env'
import { getToken, removeToken } from '@/utils/token'
import type { ApiResponse } from '@/types'

// 扩展 AxiosRequestConfig：支持「静默错误」（轮询、结果文件获取等场景由调用方自行处理，不弹全局提示）
declare module 'axios' {
  export interface AxiosRequestConfig {
    /** 为 true 时，网络/HTTP 错误不弹全局 Message */
    silent?: boolean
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

// 响应拦截器：统一处理网络/HTTP 错误；业务错误由 request() 解包时抛出
http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const silent = error.config?.silent === true
    if (!silent) {
      const status = error.response?.status
      if (status === 401) {
        removeToken()
        ElMessage.error('登录已过期，请重新登录')
      } else if (status === 403) {
        ElMessage.error('没有权限执行该操作')
      } else if (status && status >= 500) {
        ElMessage.error('服务器繁忙，请稍后重试')
      } else {
        const data = error.response?.data as { message?: string } | undefined
        ElMessage.error(data?.message ?? error.message ?? '网络请求失败')
      }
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

export default http
