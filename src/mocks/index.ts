import http from '@/api/http'
import { USE_MOCK } from '@/utils/env'
import { createMockAdapter } from './adapter'
import { createProblemSourceMockHandler } from './problemSourceMock'
import { createResourceMockHandler } from './resourceMock'
import { createSubmissionMockHandler } from './submissionMock'

/**
 * Mock 入口
 * VITE_USE_MOCK=true 时把 Mock adapter 挂到 axios 实例上；
 * false 时完全不注册，直接走真实 Flask 接口。
 *
 * 注意：必须挂 adapter，不能挂请求拦截器 —— 原因见 ./adapter.ts 顶部说明。
 */
export function setupMocks(): void {
  if (!USE_MOCK) return

  http.defaults.adapter = createMockAdapter([
    createSubmissionMockHandler(),
    createProblemSourceMockHandler(),
    createResourceMockHandler(),
  ])
}
