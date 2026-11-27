import http from '@/api/http'
import { USE_MOCK } from '@/utils/env'
import { setupSubmissionMock } from './submissionMock'

/**
 * Mock 入口
 * VITE_USE_MOCK=true 时注册各模块 Mock；false 时直接跳过，走真实 Flask 接口。
 * 后续新增题目/比赛/公告等 Mock 时，在此处追加对应 setup 函数即可。
 */
export function setupMocks(): void {
  if (!USE_MOCK) return
  setupSubmissionMock(http)
}
