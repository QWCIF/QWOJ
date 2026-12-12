/**
 * 资源类接口 Mock（题目/比赛/提交列表/排行/公告/用户/认证）
 * 通过 axios 请求拦截器 + 自定义 adapter 短路请求，支持分页与增删改查。
 * 提交评测流程（上传/轮询/结果文件）由 submissionMock.ts 单独处理。
 */
import type {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios'
import { AxiosHeaders } from 'axios'
import type {
  AnnouncementUpsertPayload,
  ContestUpsertPayload,
  LoginPayload,
  PageResult,
  ProblemUpsertPayload,
  RegisterPayload,
  UserUpsertPayload,
} from '@/types'
import {
  getMockContestRank,
  mockAnnouncements,
  mockContestParticipants,
  mockContests,
  mockProblems,
  mockRankings,
  mockSubmissions,
  mockUsers,
} from './data'
import { getToken as readStoredToken } from '@/utils/token'

/**
 * axios 请求拦截器类型签名要求返回 InternalAxiosRequestConfig，
 * 但 Mock 需要短路并直接返回 AxiosResponse，此处做显式适配（避免使用 any）。
 */
type MockRequestHandler = (
  config: InternalAxiosRequestConfig,
) => Promise<InternalAxiosRequestConfig>

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function createHeaders(init?: Record<string, string>): AxiosHeaders {
  const headers = new AxiosHeaders()
  headers.set('content-type', 'application/json')
  if (init) Object.entries(init).forEach(([k, v]) => headers.set(k, v))
  return headers
}

function createResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
  headers?: AxiosHeaders,
): AxiosResponse<T> {
  return { data, status, statusText: 'OK', headers: headers ?? createHeaders(), config }
}

function ok<T>(config: InternalAxiosRequestConfig, data: T, message = 'ok'): AxiosResponse {
  return createResponse(config, { code: 0, message, data })
}

function fail(config: InternalAxiosRequestConfig, code: number, message: string): AxiosResponse {
  return createResponse(config, { code, message, data: null })
}

function paginate<T>(items: T[], page = 1, pageSize = 10): PageResult<T> {
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize }
}

/**
 * 读取 Mock 场景下的 token。
 * Mock 拦截器先于 http.ts 的鉴权拦截器执行，请求头里通常还没有 Authorization，
 * 因此优先读请求头，取不到时回退到本地存储。
 */
function getToken(config: InternalAxiosRequestConfig): string | null {
  const headers = config.headers as unknown as { get?: (name: string) => unknown } | undefined
  const raw = typeof headers?.get === 'function' ? headers.get('Authorization') : undefined
  if (typeof raw === 'string' && raw.startsWith('Bearer ')) return raw.slice(7)
  return readStoredToken()
}

function parseTokenUserId(token: string | null): number | null {
  if (!token) return null
  const match = /mock-token-(\d+)/.exec(token)
  return match ? Number(match[1]) : null
}

/** 取（或初始化）某场比赛的参赛者 id 列表 */
function getParticipantIds(contestId: number): number[] {
  let ids = mockContestParticipants.get(contestId)
  if (!ids) {
    ids = []
    mockContestParticipants.set(contestId, ids)
  }
  return ids
}

/** 参赛名单变化后同步比赛的参与人数 */
function syncParticipantCount(contestId: number): void {
  const contest = mockContests.find((c) => c.id === contestId)
  if (contest) contest.participantCount = getParticipantIds(contestId).length
}

/**
 * 把 Mock 响应挂到自定义 adapter 上，
 * 让 axios 真正短路（axios 1.x 不允许请求拦截器直接返回响应对象）。
 */
function withMockAdapter(
  config: InternalAxiosRequestConfig,
  response: AxiosResponse,
): InternalAxiosRequestConfig {
  config.adapter = () => Promise.resolve(response)
  return config
}

/**
 * 资源类 Mock 路由。
 * 返回 AxiosResponse 表示命中 Mock；返回 null 表示不处理，继续走真实请求。
 */
async function handleResourceRequest(
  config: InternalAxiosRequestConfig,
): Promise<AxiosResponse | null> {
  const url = (config.url ?? '').replace(/^\/api/, '')
  const method = (config.method ?? 'get').toLowerCase()
  const params = (config.params ?? {}) as Record<string, string | number>

  await delay(180)

  /* ===== 认证 ===== */
  if (method === 'post' && url === '/auth/login') {
    const body = config.data as LoginPayload
    const user = mockUsers.find((u) => u.username === body.username) ?? mockUsers[2]
    return ok(config, { token: `mock-token-${user.id}`, user }, '登录成功')
  }

  if (method === 'post' && url === '/auth/register') {
    const body = config.data as RegisterPayload
    const user = {
      id: mockUsers.length + 1,
      username: body.username,
      nickname: body.nickname,
      email: body.email,
      role: 'student' as const,
      createdAt: new Date().toISOString(),
    }
    mockUsers.push(user)
    return ok(config, { token: `mock-token-${user.id}`, user }, '注册成功')
  }

  if (method === 'get' && url === '/auth/me') {
    const userId = parseTokenUserId(getToken(config))
    const user = mockUsers.find((u) => u.id === userId) ?? mockUsers[2]
    return ok(config, user)
  }

  /* ===== 题目 ===== */
  if (method === 'get' && url === '/problems') {
    const keyword = String(params.keyword ?? '').trim()
    let list = [...mockProblems]
    if (keyword) {
      list = list.filter(
        (p) => p.title.includes(keyword) || p.tags.some((t) => t.includes(keyword)),
      )
    }
    return ok(config, paginate(list, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
  }

  // 题库同步：题库以 QWCIF/qwoi-problems 为唯一权威，前端只能触发同步
  if (method === 'post' && url === '/problems/sync') {
    return ok(
      config,
      {
        created: 0,
        updated: mockProblems.length,
        removed: 0,
        total: mockProblems.length,
        syncedAt: new Date().toISOString(),
        tasks: mockProblems.map((p) => String(p.id)),
      },
      '同步完成',
    )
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

    if (method === 'get') return ok(config, mockProblems[index])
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

  /* ===== 题库仓库代理（题目列表 / 详情，由后端从 qwoi-problems 读取）===== */
  if (method === 'get' && url === '/problem-source/problems') {
    const keyword = String(params.keyword ?? '').trim()
    let list = [...mockProblems]
    if (keyword) {
      list = list.filter(
        (p) => p.title.includes(keyword) || p.tags.some((t) => t.includes(keyword)),
      )
    }
    return ok(config, paginate(list, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
  }

  const repositoryProblemMatch = /^\/problem-source\/problems\/(\d+)$/.exec(url)
  if (repositoryProblemMatch && method === 'get') {
    const id = Number(repositoryProblemMatch[1])
    const problem = mockProblems.find((p) => p.id === id)
    if (!problem) return fail(config, 404, '题目不存在')
    return ok(config, problem)
  }

  /* ===== 比赛 ===== */
  if (method === 'get' && url === '/contests') {
    return ok(config, paginate(mockContests, Number(params.page ?? 1), Number(params.pageSize ?? 10)))
  }

  if (method === 'post' && url === '/contests') {
    const payload = config.data as ContestUpsertPayload
    const id = Math.max(...mockContests.map((c) => c.id)) + 1
    const contest = {
      id,
      ...payload,
      status: 'upcoming' as const,
      participantCount: 0,
      problems: mockProblems.filter((p) => payload.problemIds.includes(p.id)),
    }
    mockContests.unshift(contest)
    mockContestParticipants.set(id, [])
    return ok(config, contest, '创建成功')
  }

  // 比赛成绩导出（Blob，Content-Type: text/csv）
  const contestExportMatch = /^\/contests\/(\d+)\/export\.csv$/.exec(url)
  if (contestExportMatch && method === 'get') {
    const id = Number(contestExportMatch[1])
    const csv = '排名,用户名,昵称,总分\n1,alice,Alice,300\n2,bob,Bob,200\n'
    return createResponse(
      config,
      new Blob([csv], { type: 'text/csv' }),
      200,
      createHeaders({
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="contest-${id}-scores.csv"`,
      }),
    )
  }

  const contestRankMatch = /^\/contests\/(\d+)\/rank$/.exec(url)
  if (contestRankMatch && method === 'get') {
    return ok(config, getMockContestRank(Number(contestRankMatch[1])))
  }

  // 报名参赛
  const contestRegisterMatch = /^\/contests\/(\d+)\/register$/.exec(url)
  if (contestRegisterMatch && method === 'post') {
    const id = Number(contestRegisterMatch[1])
    const contest = mockContests.find((c) => c.id === id)
    if (!contest) return fail(config, 404, '比赛不存在')
    if (contest.status !== 'running') return fail(config, 400, '当前不在报名时间')
    if (contest.registered) return fail(config, 409, '你已报名该比赛')

    contest.registered = true
    const ids = getParticipantIds(id)
    const userId = parseTokenUserId(getToken(config))
    if (userId !== null && !ids.includes(userId)) ids.push(userId)
    syncParticipantCount(id)
    return ok(config, { registered: true }, '报名成功')
  }

  // 参赛名单（GET 列表 / POST 批量添加）
  const contestParticipantsMatch = /^\/contests\/(\d+)\/participants$/.exec(url)
  if (contestParticipantsMatch) {
    const id = Number(contestParticipantsMatch[1])
    if (!mockContests.some((c) => c.id === id)) return fail(config, 404, '比赛不存在')
    const ids = getParticipantIds(id)

    if (method === 'get') {
      return ok(config, mockUsers.filter((u) => ids.includes(u.id)))
    }
    if (method === 'post') {
      const body = config.data as { userIds?: number[] } | undefined
      const userIds = Array.isArray(body?.userIds) ? body.userIds : []
      if (!userIds.length) return fail(config, 400, '请选择要添加的用户')
      let added = 0
      userIds.forEach((userId) => {
        if (!ids.includes(userId) && mockUsers.some((u) => u.id === userId)) {
          ids.push(userId)
          added += 1
        }
      })
      syncParticipantCount(id)
      return ok(config, { added }, '添加成功')
    }
  }

  // 移除单个参赛者
  const contestParticipantMatch = /^\/contests\/(\d+)\/participants\/(\d+)$/.exec(url)
  if (contestParticipantMatch && method === 'delete') {
    const id = Number(contestParticipantMatch[1])
    const userId = Number(contestParticipantMatch[2])
    if (!mockContests.some((c) => c.id === id)) return fail(config, 404, '比赛不存在')
    const ids = getParticipantIds(id)
    const index = ids.indexOf(userId)
    if (index === -1) return fail(config, 404, '该用户不在参赛名单中')
    if (parseTokenUserId(getToken(config)) === userId) {
      return fail(config, 409, '不能移除自己')
    }
    ids.splice(index, 1)
    syncParticipantCount(id)
    return ok(config, null, '移除成功')
  }

  const contestMatch = /^\/contests\/(\d+)$/.exec(url)
  if (contestMatch) {
    const id = Number(contestMatch[1])
    const index = mockContests.findIndex((c) => c.id === id)
    if (index === -1) return fail(config, 404, '比赛不存在')

    if (method === 'get') return ok(config, mockContests[index])
    if (method === 'put') {
      const payload = config.data as ContestUpsertPayload
      mockContests[index] = {
        ...mockContests[index],
        ...payload,
        problems: mockProblems.filter((p) => payload.problemIds.includes(p.id)),
      }
      return ok(config, mockContests[index], '更新成功')
    }
    if (method === 'delete') {
      mockContests.splice(index, 1)
      mockContestParticipants.delete(id)
      return ok(config, null, '删除成功')
    }
  }

  /* ===== 提交记录 ===== */
  if (method === 'get' && url === '/submissions') {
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
    if (method === 'get') return ok(config, submission)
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

  // 用户 CSV 导入（multipart，字段名 file）
  if (method === 'post' && url === '/users/import') {
    return ok(config, { created: 1, skipped: 0, errors: [] }, '导入完成')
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

  return null
}

/** 注册资源类 Mock 拦截器 */
export function setupResourceMock(http: AxiosInstance): void {
  http.interceptors.request.use((async (config: InternalAxiosRequestConfig) => {
    const response = await handleResourceRequest(config)
    return response ? withMockAdapter(config, response) : config
  }) as unknown as MockRequestHandler)
}
