/**
 * 资源类接口 Mock（题目/比赛/提交列表/排行/公告/用户/认证）
 * 通过 axios 请求拦截器短路请求，支持分页与增删改查。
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
  mockAnnouncements,
  mockContests,
  mockProblems,
  mockRankings,
  mockSubmissions,
  mockUsers,
} from './data'

/**
 * axios 请求拦截器类型签名要求返回 InternalAxiosRequestConfig，
 * 但 Mock 需要在运行时短路并直接返回 AxiosResponse，此处做显式适配（避免使用 any）。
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

function getToken(config: InternalAxiosRequestConfig): string | null {
  const auth = (config.headers as unknown as Record<string, string>).Authorization ?? ''
  return auth.startsWith('Bearer ') ? auth.slice(7) : null
}

function parseTokenUserId(token: string | null): number | null {
  if (!token) return null
  const match = /mock-token-(\d+)/.exec(token)
  return match ? Number(match[1]) : null
}

/** 注册资源类 Mock 拦截器 */
export function setupResourceMock(http: AxiosInstance): void {
  http.interceptors.request.use((async (config: InternalAxiosRequestConfig) => {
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
      return ok(config, contest, '创建成功')
    }

    const contestRankMatch = /^\/contests\/(\d+)\/rank$/.exec(url)
    if (contestRankMatch && method === 'get') {
      return ok(config, paginate(mockRankings, Number(params.page ?? 1), Number(params.pageSize ?? 20)))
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
  }) as unknown as MockRequestHandler)
}
