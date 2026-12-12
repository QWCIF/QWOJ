import { request, requestBlob } from './http'
import { downloadBlob } from '@/utils/file'
import type {
  Contest,
  ContestDetail,
  ContestRankData,
  ContestUpsertPayload,
  PageQuery,
  PageResult,
  User,
} from '@/types'

/** 比赛列表 */
export function getContests(params: PageQuery): Promise<PageResult<Contest>> {
  return request<PageResult<Contest>>({ url: '/contests', method: 'GET', params })
}

/** 比赛详情 */
export function getContest(id: number): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'GET' })
}

/** 比赛排行榜（IOI：含每题得分与达成时间） */
export function getContestRank(id: number): Promise<ContestRankData> {
  return request<ContestRankData>({ url: `/contests/${id}/rank`, method: 'GET' })
}

/** 创建比赛（管理后台） */
export function createContest(payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: '/contests', method: 'POST', data: payload })
}

/** 更新比赛（管理后台） */
export function updateContest(id: number, payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'PUT', data: payload })
}

/** 删除比赛（管理后台） */
export function deleteContest(id: number): Promise<void> {
  return request<void>({ url: `/contests/${id}`, method: 'DELETE' })
}

/** 比赛参赛名单（管理后台） */
export function getContestParticipants(id: number): Promise<User[]> {
  return request<User[]>({
    url: `/contests/${id}/participants`,
    method: 'GET',
    silent: true,
  })
}

/** 批量添加参赛者（管理后台，错误由调用方提示） */
export function addContestParticipants(id: number, userIds: number[]): Promise<{ added: number }> {
  return request<{ added: number }>({
    url: `/contests/${id}/participants`,
    method: 'POST',
    data: { userIds },
    silent: true,
  })
}

/** 移除参赛者（管理后台，错误由调用方提示） */
export function removeContestParticipant(contestId: number, userId: number): Promise<void> {
  return request<void>({
    url: `/contests/${contestId}/participants/${userId}`,
    method: 'DELETE',
    silent: true,
  })
}

/** 报名参赛（错误由调用方提示） */
export function registerContest(id: number): Promise<{ registered: boolean }> {
  return request<{ registered: boolean }>({
    url: `/contests/${id}/register`,
    method: 'POST',
    silent: true,
  })
}

/** 导出比赛成绩 CSV（GET /contests/{id}/export.csv） */
export async function exportContestScores(id: number, title: string): Promise<void> {
  const response = await requestBlob({ url: `/contests/${id}/export.csv`, method: 'GET' })
  downloadBlob(response.data, `${title}.csv`)
}
