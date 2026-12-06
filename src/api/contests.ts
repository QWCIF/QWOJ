import { request, requestBlob } from './http'
import { downloadBlob } from '@/utils/file'
import type { Contest, ContestDetail, ContestRankData, ContestUpsertPayload, PageQuery, PageResult, User } from '@/types'

export function getContests(params: PageQuery): Promise<PageResult<Contest>> {
  return request<PageResult<Contest>>({ url: '/contests', method: 'GET', params })
}

export function getContest(id: number): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'GET' })
}

export function getContestRank(id: number): Promise<ContestRankData> {
  return request<ContestRankData>({ url: `/contests/${id}/rank`, method: 'GET' })
}

export function createContest(payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: '/contests', method: 'POST', data: payload })
}

export function updateContest(id: number, payload: ContestUpsertPayload): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'PUT', data: payload })
}

export function deleteContest(id: number): Promise<void> {
  return request<void>({ url: `/contests/${id}`, method: 'DELETE' })
}

export function getContestParticipants(id: number): Promise<User[]> {
  return request<User[]>({ url: `/contests/${id}/participants`, method: 'GET' })
}

export function addContestParticipants(id: number, userIds: number[]): Promise<{ added: number }> {
  return request<{ added: number }>({ url: `/contests/${id}/participants`, method: 'POST', data: { userIds } })
}

export function removeContestParticipant(contestId: number, userId: number): Promise<void> {
  return request<void>({ url: `/contests/${contestId}/participants/${userId}`, method: 'DELETE' })
}

export async function exportContestScores(id: number, title: string): Promise<void> {
  const response = await requestBlob({ url: `/contests/${id}/export.csv`, method: 'GET' })
  downloadBlob(response.data, `${title || `contest-${id}`}.csv`)
}
