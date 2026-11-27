import http from '@/api/http'
import { USE_MOCK } from '@/utils/env'
import { setupSubmissionMock } from './submissionMock'
import { setupResourceMock } from './resourceMock'

/**
 * Mock 入口
 * VITE_USE_MOCK=true 时注册各模块 Mock；false 时直接跳过，走真实 Flask 接口。
 */
export function setupMocks(): void {
  if (!USE_MOCK) return
  setupSubmissionMock(http)
  setupResourceMock(http)
}
