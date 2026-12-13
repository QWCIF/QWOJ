/**
 * Mock 适配器（axios adapter 层短路）
 *
 * 为什么不用请求拦截器？
 * axios 1.x 的请求拦截器链执行完仍然会进入 dispatchRequest：
 * 拦截器如果返回 AxiosResponse，会被当作 config 继续交给默认 adapter，
 * 此时 config.url 已丢失 → 真实请求打到 /api/**，Mock 形同虚设。
 * 所以 Mock 必须挂在 adapter 层，这是唯一能真正「拦住」请求的位置。
 */
import axios, {
  type AxiosAdapter,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'

/** Mock 处理器：命中时返回 AxiosResponse，未命中时原样返回 config */
export type MockHandler = (
  config: InternalAxiosRequestConfig,
) => Promise<InternalAxiosRequestConfig | AxiosResponse>

/** 判定处理结果是否为响应（AxiosResponse 有 status/config，InternalAxiosRequestConfig 没有） */
function isAxiosResponse(value: InternalAxiosRequestConfig | AxiosResponse): value is AxiosResponse {
  return 'status' in value && 'config' in value
}

type AdapterResolver = (adapters?: unknown) => AxiosAdapter

/**
 * 取得 axios 内置 adapter 作为兜底（未命中 Mock 的请求仍走真实网络）。
 * axios 1.7 的运行时已暴露 axios.getAdapter；类型声明缺失时用显式断言访问。
 */
function createFallbackAdapter(): AxiosAdapter {
  const resolve = (axios as unknown as { getAdapter?: AdapterResolver }).getAdapter
  if (typeof resolve === 'function') {
    return resolve(axios.defaults.adapter)
  }

  // 兜底方案：用独立实例发真实请求，并清空 adapter 以避开本 Mock adapter（防止递归）
  const real = axios.create()
  return (config: InternalAxiosRequestConfig) =>
    real.request({ ...config, adapter: undefined } as unknown as AxiosRequestConfig)
}

/** 组合多个 Mock 处理器：按注册顺序匹配，全部未命中则交给真实 adapter */
export function createMockAdapter(handlers: MockHandler[]): AxiosAdapter {
  const fallback = createFallbackAdapter()

  return async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    for (const handler of handlers) {
      const result = await handler(config)
      if (isAxiosResponse(result)) return result
    }
    return fallback(config)
  }
}
