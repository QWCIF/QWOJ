/**
 * 资源类接口 Mock（题目/比赛/提交列表/排行/公告/用户）
 * 由 Mock adapter 调用（见 ./adapter.ts），支持分页与增删改查。
 * 认证接口（登录/注册/当前用户/登出/改密/改资料）由 authMock.ts 单独处理，
 * 提交评测流程（上传/轮询/结果文件）由 submissionMock.ts 单独处理，
 * 题库题面（/problem-source/**）由 problemSourceMock.ts 单独处理。
 *
 * 比赛权限相关约定（与真实后端保持一致，便于零改动切换）：
 * - GET  /contests/:id          返回体按当前用户裁剪 problems，并附带 joined / canViewProblems 等访问态
 * - POST /contests/:id/join     加入比赛（报名截止 = 比赛开始时间）
 * - DEL  /contests/:id/join     退出比赛（仅未开始时允许）
 * - GET  /contests/:id/rank     未加入且比赛进行中时拒绝
 * - GET  /me/contest-lock       当前用户的比赛锁（进行中且已加入的比赛对题库/做题记录的限制）
 * - 题库与做题记录接口在锁生效时返回 403，前端守卫只是体验层，权限判断以接口为准
 */
import type { InternalAxiosRequestConfig } from 'axios'
import type { MockHandler } from './adapter'
import { resolveMockIdentity } from './authMock'
import { delay, fail, ok } from './response'
import type {
  AnnouncementUpsertPayload,
  ContestAccessLock,
  ContestDetail,
  ContestJoinData,
  ContestLockReason,
  ContestUpsertPayload,
  PageResult,
  ProblemUpsertPayload,
  StatsOverview,
  UserUpsertPayload,
} from '@/types'
import type { MockContest } from './data'
import {
  getMockContestAccess,
  getMockContestLock,
  getMockContestRank,
  isMockContestJoined,
  isMockContestProblemAccessible,
  joinMockContest,
  leaveMockContest,
  mockAnnouncements,
  mockContests,
  mockProblems,
  mockRankings,
  mockSubmissions,
  mockUsers,
} from './data'

function paginate<T>(items: T[], page = 1, pageSize = 10): PageResult<T> {
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize }
}

/*
 * 响应构造（ok / fail / delay）与身份解析（resolveMockIdentity）已抽到
 * ./response.ts 与 ./authMock.ts，本文件不再维护副本，
 * 保证「认证接口」与「资源接口」对 token 的判定完全一致。
 */

/** 比赛内容不可见时的提示文案 */
function contestAccessMessage(reason: ContestLockReason): string {
  if (reason === 'need_login') return '请先登录并加入比赛，才能查看比赛内容'
  if (reason === 'need_join') return '请先加入比赛，才能查看比赛内容'
  if (reason === 'not_started') return '比赛尚未开始，暂不可查看比赛内容'
  return '暂无权限查看该比赛内容'
}

/** 题库锁生效时的提示文案 */
function problemBankLockMessage(lock: ContestAccessLock): string {
  return `比赛「${lock.contestTitle ?? ''}」进行中，题库暂不可用，比赛结束后恢复`
}

/** 做题记录锁生效时的提示文案 */
function submissionRecordsLockMessage(lock: ContestAccessLock): string {
  return `比赛「${lock.contestTitle ?? ''}」进行中，做题记录暂不可查看，比赛结束后恢复`
}

/** 拼装比赛详情（裁剪题目 + 附带当前用户访问态） */
function buildContestDetail(
  contest: MockContest,
  userId: number | null,
  isAdmin: boolean,
): ContestDetail {
  const access = getMockContestAccess(contest, userId, isAdmin)
  return {
    ...contest,
    ...access,
    // 不可见时不下发题目标题，避免未加入者从响应里看到赛题
    problems: access.canViewProblems ? contest.problems : [],
  }
}

/**
 * 创建资源类 Mock 处理器
 *
 * ⚠️ 必须由 Mock adapter 调用，不能注册为请求拦截器：
 * axios 1.x 的请求拦截器返回值会被当作 config 传给 dispatchRequest，
 * 直接返回 AxiosResponse 不会被识别为响应，请求仍会真实发出（打到 /api）。
 */
export function createResourceMockHandler(): MockHandler {
  return (async (config: InternalAxiosRequestConfig) => {
    const url = (config.url ?? '').replace(/^\/api/, '')
    const method = (config.method ?? 'get').toLowerCase()
    const params = (config.params ?? {}) as Record<string, string | number>
    // 身份解析与认证 Mock 共用同一套 token 规则（见 ./authMock.ts）
    const { userId, isAdmin } = resolveMockIdentity(config)

    await delay(180)

    /* ===== 站点统计（首页数据卡片，避免用排行榜接口取总数） ===== */
    if (method === 'get' && url === '/stats/overview') {
      const stats: StatsOverview = {
        problemTotal: mockProblems.length,
        contestTotal: mockContests.length,
        userTotal: mockUsers.length,
        submissionTotal: mockSubmissions.length,
      }
      return ok(config, stats)
    }

    /* ===== 当前用户的比赛锁 ===== */
    if (method === 'get' && url === '/me/contest-lock') {
      if (!userId) return fail(config, 401, '请先登录')
      return ok(config, getMockContestLock(userId, isAdmin))
    }

    /* ===== 题目 ===== */
    if (method === 'get' && url === '/problems') {
      const lock = getMockContestLock(userId, isAdmin)
      if (lock.active && !lock.allowProblemBank) {
        return fail(config, 403, problemBankLockMessage(lock))
      }

      const keyword = String(params.keyword ?? '').trim()
      let list = [...mockProblems]
      if (keyword) {
        list = list.filter(
          (p) => p.title.includes(keyword) || p.tags.some((t) => t.includes(keyword)),
        )
      }
      return ok(config, paginate(list, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
    }

    if (method === 'post' && url === '/problems') {
      const payload = config.data as ProblemUpsertPayload
      const id = Math.max(...mockProblems.map((p) => p.id)) + 1
      const problem = { id, ...payload, acceptedCount: 0, submittedCount: 0, passRate: 0 }
      mockProblems.unshift(problem)
      return ok(config, problem, '创建成功')
    }

    const problemMatch = /^\/problems\/(\d+)$/.exec(url)
    if (problemMatch) {
      const id = Number(problemMatch[1])
      const index = mockProblems.findIndex((p) => p.id === id)
      if (index === -1) return fail(config, 404, '题目不存在')

      if (method === 'get') {
        const lock = getMockContestLock(userId, isAdmin)
        if (lock.active && !lock.allowProblemBank) {
          // 例外：比赛题目（带 contestId 且该题属于该场、且当前用户可看该场题目）允许访问
          const contestId = Number(params.contestId ?? 0)
          const allowedByContest =
            contestId > 0 && isMockContestProblemAccessible(contestId, id, userId, isAdmin)
          if (!allowedByContest) return fail(config, 403, problemBankLockMessage(lock))
        }
        return ok(config, mockProblems[index])
      }
      if (method === 'put') {
        const payload = config.data as ProblemUpsertPayload
        mockProblems[index] = { ...mockProblems[index], ...payload }
        return ok(config, mockProblems[index], '更新成功')
      }
      if (method === 'delete') {
        mockProblems.splice(index, 1)
        return ok(config, null, '删除成功')
      }
    }

    /* ===== 比赛 ===== */
    if (method === 'get' && url === '/contests') {
      return ok(config, paginate(mockContests, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
    }

    if (method === 'post' && url === '/contests') {
      const payload = config.data as ContestUpsertPayload
      const id = Math.max(...mockContests.map((c) => c.id)) + 1
      const contest: MockContest = {
        id,
        ...payload,
        // 后端应保证策略字段有默认值；这里兜底为「允许」，避免老数据缺失时误锁
        allowProblemBank: payload.allowProblemBank ?? true,
        allowSubmissionRecords: payload.allowSubmissionRecords ?? true,
        status: 'upcoming',
        participantCount: 0,
        problems: mockProblems.filter((p) => payload.problemIds.includes(p.id)),
      }
      mockContests.unshift(contest)
      return ok(config, buildContestDetail(contest, userId, isAdmin), '创建成功')
    }

    const contestJoinMatch = /^\/contests\/(\d+)\/join$/.exec(url)
    if (contestJoinMatch) {
      const id = Number(contestJoinMatch[1])
      const contest = mockContests.find((c) => c.id === id)
      if (!contest) return fail(config, 404, '比赛不存在')
      if (!userId) return fail(config, 401, '请先登录后再加入比赛')

      if (method === 'post') {
        if (isMockContestJoined(userId, id)) {
          return ok(config, {
            contestId: id,
            joined: true,
            participantCount: contest.participantCount ?? 0,
          } satisfies ContestJoinData)
        }
        if (contest.status !== 'upcoming') {
          return fail(config, 400, '比赛已开始，无法加入')
        }
        joinMockContest(userId, id)
        contest.participantCount = (contest.participantCount ?? 0) + 1
        return ok(
          config,
          {
            contestId: id,
            joined: true,
            participantCount: contest.participantCount,
          } satisfies ContestJoinData,
          '加入成功',
        )
      }

      if (method === 'delete') {
        if (!isMockContestJoined(userId, id)) {
          return ok(config, {
            contestId: id,
            joined: false,
            participantCount: contest.participantCount ?? 0,
          } satisfies ContestJoinData)
        }
        if (contest.status !== 'upcoming') {
          return fail(config, 400, '比赛已开始，无法退出比赛')
        }
        leaveMockContest(userId, id)
        contest.participantCount = Math.max(0, (contest.participantCount ?? 1) - 1)
        return ok(
          config,
          {
            contestId: id,
            joined: false,
            participantCount: contest.participantCount,
          } satisfies ContestJoinData,
          '已退出比赛',
        )
      }
    }

    const contestRankMatch = /^\/contests\/(\d+)\/rank$/.exec(url)
    if (contestRankMatch && method === 'get') {
      const id = Number(contestRankMatch[1])
      const contest = mockContests.find((c) => c.id === id)
      if (!contest) return fail(config, 404, '比赛不存在')

      const access = getMockContestAccess(contest, userId, isAdmin)
      if (!access.canViewRank) {
        return fail(config, 403, contestAccessMessage(access.lockReason))
      }
      return ok(config, getMockContestRank(id))
    }

    const contestMatch = /^\/contests\/(\d+)$/.exec(url)
    if (contestMatch) {
      const id = Number(contestMatch[1])
      const index = mockContests.findIndex((c) => c.id === id)
      const existing = mockContests[index]
      if (index === -1 || !existing) return fail(config, 404, '比赛不存在')

      if (method === 'get') {
        return ok(config, buildContestDetail(existing, userId, isAdmin))
      }
      if (method === 'put') {
        const payload = config.data as ContestUpsertPayload
        const updated: MockContest = {
          ...existing,
          ...payload,
          allowProblemBank: payload.allowProblemBank ?? true,
          allowSubmissionRecords: payload.allowSubmissionRecords ?? true,
          problems: mockProblems.filter((p) => payload.problemIds.includes(p.id)),
        }
        mockContests[index] = updated
        return ok(config, buildContestDetail(updated, userId, isAdmin), '更新成功')
      }
      if (method === 'delete') {
        mockContests.splice(index, 1)
        return ok(config, null, '删除成功')
      }
    }

    /* ===== 提交记录 ===== */
    if (method === 'get' && url === '/submissions') {
      const lock = getMockContestLock(userId, isAdmin)
      if (lock.active && !lock.allowSubmissionRecords) {
        return fail(config, 403, submissionRecordsLockMessage(lock))
      }

      let list = [...mockSubmissions]
      if (params.problemId) list = list.filter((s) => s.problemId === Number(params.problemId))
      if (params.username) list = list.filter((s) => (s.username ?? '').includes(String(params.username)))
      if (params.status) list = list.filter((s) => s.status === params.status)
      return ok(config, paginate(list, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
    }

    const submissionMatch = /^\/submissions\/(\d+)$/.exec(url)
    if (submissionMatch) {
      const id = Number(submissionMatch[1])
      const submission = mockSubmissions.find((s) => s.id === id)
      if (!submission) return fail(config, 404, '提交记录不存在')
      if (method === 'get') {
        const lock = getMockContestLock(userId, isAdmin)
        if (lock.active && !lock.allowSubmissionRecords) {
          return fail(config, 403, submissionRecordsLockMessage(lock))
        }
        return ok(config, submission)
      }
      if (method === 'delete') {
        const index = mockSubmissions.findIndex((s) => s.id === id)
        mockSubmissions.splice(index, 1)
        return ok(config, null, '删除成功')
      }
    }

    /* ===== 排行榜 ===== */
    if (method === 'get' && url === '/rankings') {
      return ok(config, paginate(mockRankings, Number(params.page ?? 1), Number(params.pageSize ?? 20)))
    }

    /* ===== 公告 ===== */
    if (method === 'get' && url === '/announcements') {
      return ok(config, mockAnnouncements)
    }

    if (method === 'post' && url === '/announcements') {
      const payload = config.data as AnnouncementUpsertPayload
      const id = Math.max(...mockAnnouncements.map((a) => a.id)) + 1
      const announcement = { id, ...payload, createdAt: new Date().toISOString() }
      mockAnnouncements.unshift(announcement)
      return ok(config, announcement, '创建成功')
    }

    const announcementMatch = /^\/announcements\/(\d+)$/.exec(url)
    if (announcementMatch) {
      const id = Number(announcementMatch[1])
      const index = mockAnnouncements.findIndex((a) => a.id === id)
      if (index === -1) return fail(config, 404, '公告不存在')
      if (method === 'get') return ok(config, mockAnnouncements[index])
      if (method === 'put') {
        const payload = config.data as AnnouncementUpsertPayload
        mockAnnouncements[index] = { ...mockAnnouncements[index], ...payload }
        return ok(config, mockAnnouncements[index], '更新成功')
      }
      if (method === 'delete') {
        mockAnnouncements.splice(index, 1)
        return ok(config, null, '删除成功')
      }
    }

    /* ===== 用户管理 ===== */
    if (method === 'get' && url === '/users') {
      const keyword = String(params.keyword ?? '').trim()
      let list = [...mockUsers]
      if (keyword) {
        list = list.filter(
          (u) => u.username.includes(keyword) || u.nickname.includes(keyword),
        )
      }
      return ok(config, paginate(list, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
    }

    if (method === 'post' && url === '/users') {
      const payload = config.data as UserUpsertPayload
      const user = {
        id: mockUsers.length + 1,
        username: payload.username,
        nickname: payload.nickname,
        email: payload.email,
        role: payload.role,
        createdAt: new Date().toISOString(),
      }
      mockUsers.push(user)
      return ok(config, user, '创建成功')
    }

    const userMatch = /^\/users\/(\d+)$/.exec(url)
    if (userMatch) {
      const id = Number(userMatch[1])
      const index = mockUsers.findIndex((u) => u.id === id)
      if (index === -1) return fail(config, 404, '用户不存在')
      if (method === 'put') {
        const payload = config.data as UserUpsertPayload
        mockUsers[index] = { ...mockUsers[index], ...payload }
        return ok(config, mockUsers[index], '更新成功')
      }
      if (method === 'delete') {
        mockUsers.splice(index, 1)
        return ok(config, null, '删除成功')
      }
    }

    return config
  }) as unknown as MockHandler
}
