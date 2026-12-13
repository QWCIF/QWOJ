import { request } from './http'
import type {
  Contest,
  ContestDetail,
  ContestJoinData,
  ContestRankData,
  ContestUpsertPayload,
  PageQuery,
  PageResult,
} from '@/types'

/** 比赛列表 */
export function getContests(params: PageQuery): Promise<PageResult<Contest>> {
  return request<PageResult<Contest>>({ url: '/contests', method: 'GET', params })
}

/**
 * 比赛详情
 * 返回体已按当前用户裁剪：未加入进行中的比赛时 problems 为空数组，
 * 并附带 joined / joinClosed / canViewProblems / canViewRank / lockReason 供页面渲染锁定态。
 */
export function getContest(id: number): Promise<ContestDetail> {
  return request<ContestDetail>({ url: `/contests/${id}`, method: 'GET' })
}

/**
 * 加入比赛（报名）
 * 报名截止时间 = 比赛开始时间；开始后后端会拒绝。
 * 成功后可查看比赛题目与排行榜。
 */
export function joinContest(id: number): Promise<ContestJoinData> {
  return request<ContestJoinData>({ url: `/contests/${id}/join`, method: 'POST' })
}

/**
 * 退出比赛
 * 仅未开始时允许；开始后退出会绕过「参赛期间禁止题库/做题记录」的限制，故后端禁止。
 */
export function quitContest(id: number): Promise<ContestJoinData> {
  return request<ContestJoinData>({ url: `/contests/${id}/join`, method: 'DELETE' })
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
