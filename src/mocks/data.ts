/**
 * QWOJ Mock 内存数据
 * 真实模式（VITE_USE_MOCK=false）不会加载此模块，此处为清晰的替换点。
 * 数据覆盖不同难度、比赛状态、评测状态，便于前端完整展示。
 */
import type {
  Announcement,
  ContestAccessLock,
  ContestDetail,
  ContestLockReason,
  ContestRankCell,
  ContestRankData,
  ContestRankRow,
  ProblemDetail,
  RankingItem,
  Submission,
  User,
} from '@/types'

function daysFromNow(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

/** 用户 */
export const mockUsers: User[] = [
  { id: 1, username: 'admin', nickname: '系统管理员', role: 'admin', email: 'admin@qwoj.local', createdAt: '2024-09-01T08:00:00Z' },
  { id: 2, username: 'teacher', nickname: '张老师', role: 'admin', email: 'zhang@qwoj.local', createdAt: '2024-09-01T08:00:00Z' },
  { id: 3, username: 'alice', nickname: 'Alice', role: 'student', email: 'alice@qwoj.local', createdAt: '2024-09-05T08:00:00Z' },
  { id: 4, username: 'bob', nickname: 'Bob', role: 'student', email: 'bob@qwoj.local', createdAt: '2024-09-06T08:00:00Z' },
  { id: 5, username: 'carol', nickname: 'Carol', role: 'student', email: 'carol@qwoj.local', createdAt: '2024-09-08T08:00:00Z' },
  { id: 6, username: 'david', nickname: 'David', role: 'student', email: 'david@qwoj.local', createdAt: '2024-09-10T08:00:00Z' },
  { id: 7, username: 'eve', nickname: 'Eve', role: 'student', email: 'eve@qwoj.local', createdAt: '2024-09-12T08:00:00Z' },
  { id: 8, username: 'frank', nickname: 'Frank', role: 'student', email: 'frank@qwoj.local', createdAt: '2024-09-15T08:00:00Z' },
  { id: 9, username: 'grace', nickname: 'Grace', role: 'student', email: 'grace@qwoj.local', createdAt: '2024-09-18T08:00:00Z' },
  { id: 10, username: 'henry', nickname: 'Henry', role: 'student', email: 'henry@qwoj.local', createdAt: '2024-09-20T08:00:00Z' },
]

/**
 * Mock 账号密码表（用户名 → 密码）
 *
 * 仅 Mock 模式下使用，真实后端不会加载此文件。
 * 约定：管理员/教师见下，学生账号统一为 `<username>123`，方便演示时随手登录。
 * 注册的新账号会写入这里，因此注册后可以立即用新密码登录（页面刷新后失效）。
 *
 * admin / admin123     —— 管理员（可进后台）
 * teacher / teacher123 —— 教师（题库、比赛管理）
 * alice / alice123     —— 学生（有历史提交）
 * bob / bob123         —— 学生（无提交，用于验证空态）
 */
export const mockAccounts: Record<string, string> = {
  admin: 'admin123',
  teacher: 'teacher123',
  alice: 'alice123',
  bob: 'bob123',
  carol: 'carol123',
  david: 'david123',
  eve: 'eve123',
  frank: 'frank123',
  grace: 'grace123',
  henry: 'henry123',
}

/** 题目 */
export const mockProblems: ProblemDetail[] = [
  {
    id: 1001,
    title: 'A+B Problem',
    difficulty: 'entry',
    tags: ['入门', '模拟'],
    timeLimit: 1000,
    memoryLimit: 128,
    acceptedCount: 156,
    submittedCount: 200,
    passRate: 0.78,
    myStatus: 'accepted',
    languages: ['cpp14', 'python3'],
    description: '输入两个整数 $a$ 和 $b$，输出它们的和 $a+b$。\n\n这是一道经典的入门题，考察最基本的输入输出与整数运算。',
    inputFormat: '一行两个整数 $a,b$，以空格分隔。\n\n$0 \\le a,b \\le 10^9$',
    outputFormat: '一个整数，表示 $a+b$ 的结果。',
    samples: [
      { input: '1 2', output: '3' },
      { input: '100 200', output: '300' },
    ],
    hint: '注意使用 64 位整数类型（C++ 的 `long long` / Python 的 `int`）。',
    source: '经典入门题',
  },
  {
    id: 1002,
    title: '阶乘之和',
    difficulty: 'entry',
    tags: ['循环', '数学'],
    timeLimit: 1000,
    memoryLimit: 128,
    acceptedCount: 120,
    submittedCount: 180,
    passRate: 0.67,
    myStatus: 'attempted',
    languages: ['cpp14', 'python3'],
    description: '给定整数 $n$，求 $1! + 2! + \\cdots + n!$ 的值。\n\n其中 $k!$ 表示 $k$ 的阶乘。',
    inputFormat: '一个整数 $n$。\n\n$1 \\le n \\le 20$',
    outputFormat: '一个整数，表示阶乘之和。',
    samples: [{ input: '5', output: '153' }],
  },
  {
    id: 1003,
    title: '斐波那契数列',
    difficulty: 'popularize',
    tags: ['递推', '动态规划'],
    timeLimit: 1000,
    memoryLimit: 128,
    acceptedCount: 98,
    submittedCount: 160,
    passRate: 0.61,
    languages: ['cpp14', 'python3'],
    description: '斐波那契数列定义如下：\n\n$$F_0 = 0,\\quad F_1 = 1,\\quad F_n = F_{n-1} + F_{n-2}$$\n\n给定 $n$，求 $F_n \\bmod 10^9+7$。',
    inputFormat: '一个整数 $n$。\n\n$0 \\le n \\le 10^6$',
    outputFormat: '一个整数，表示 $F_n \\bmod 10^9+7$。',
    samples: [
      { input: '0', output: '0' },
      { input: '10', output: '55' },
    ],
    hint: '使用递推而非递归，注意取模。',
  },
  {
    id: 1004,
    title: '最长上升子序列',
    difficulty: 'popularize',
    tags: ['动态规划', '二分'],
    timeLimit: 1000,
    memoryLimit: 256,
    acceptedCount: 76,
    submittedCount: 140,
    passRate: 0.54,
    languages: ['cpp14', 'python3'],
    description: '给定长度为 $n$ 的序列 $a_1, a_2, \\cdots, a_n$，求其最长严格上升子序列的长度。',
    inputFormat: '第一行一个整数 $n$，第二行 $n$ 个整数。\n\n$1 \\le n \\le 10^5$',
    outputFormat: '一个整数，表示最长上升子序列长度。',
    samples: [{ input: '6\n3 1 4 1 5 9', output: '4' }],
  },
  {
    id: 1005,
    title: '01 背包问题',
    difficulty: 'improve',
    tags: ['动态规划', '背包'],
    timeLimit: 1000,
    memoryLimit: 256,
    acceptedCount: 54,
    submittedCount: 120,
    passRate: 0.45,
    languages: ['cpp14', 'python3'],
    description: '有 $n$ 件物品和一个容量为 $W$ 的背包。第 $i$ 件物品重量为 $w_i$、价值为 $v_i$。\n\n求在不超过背包容量的前提下，能装入的最大价值。',
    inputFormat: '第一行两个整数 $n, W$。接下来 $n$ 行，每行两个整数 $w_i, v_i$。',
    outputFormat: '一个整数，表示最大价值。',
    samples: [{ input: '3 5\n2 3\n3 4\n4 5', output: '7' }],
  },
  {
    id: 1006,
    title: '二分查找',
    difficulty: 'entry',
    tags: ['二分', '查找'],
    timeLimit: 1000,
    memoryLimit: 128,
    acceptedCount: 110,
    submittedCount: 150,
    passRate: 0.73,
    languages: ['cpp14', 'python3'],
    description: '给定一个升序数组与目标值 $x$，求 $x$ 第一次出现的位置（下标从 1 开始），不存在则输出 $-1$。',
    inputFormat: '第一行两个整数 $n, x$，第二行 $n$ 个升序整数。',
    outputFormat: '一个整数表示位置或 $-1$。',
    samples: [{ input: '5 3\n1 2 3 3 5', output: '3' }],
  },
  {
    id: 1007,
    title: '快速幂',
    difficulty: 'popularize',
    tags: ['数学', '分治'],
    timeLimit: 1000,
    memoryLimit: 128,
    acceptedCount: 88,
    submittedCount: 130,
    passRate: 0.68,
    languages: ['cpp14', 'python3'],
    description: '求 $a^b \\bmod p$。\n\n使用快速幂算法在 $O(\\log b)$ 时间内求解。',
    inputFormat: '一行三个整数 $a, b, p$。\n\n$0 \\le a,b \\le 10^9$，$1 \\le p \\le 10^9$',
    outputFormat: '一个整数表示结果。',
    samples: [{ input: '2 10 1000', output: '24' }],
  },
  {
    id: 1008,
    title: '线段树区间和',
    difficulty: 'improve',
    tags: ['数据结构', '线段树'],
    timeLimit: 2000,
    memoryLimit: 256,
    acceptedCount: 32,
    submittedCount: 90,
    passRate: 0.36,
    languages: ['cpp14'],
    description: '维护一个长度为 $n$ 的数列，支持两种操作：\n\n1. 将某个位置加上一个值\n2. 查询区间 $[l,r]$ 的和',
    inputFormat: '第一行两个整数 $n, m$，第二行 $n$ 个整数，接下来 $m$ 行操作。',
    outputFormat: '对每个查询输出一行结果。',
    samples: [{ input: '5 3\n1 2 3 4 5\n2 1 3\n1 2 10\n2 1 3', output: '6\n16' }],
  },
  {
    id: 1009,
    title: '单源最短路',
    difficulty: 'provincial',
    tags: ['图论', '最短路'],
    timeLimit: 2000,
    memoryLimit: 256,
    acceptedCount: 21,
    submittedCount: 70,
    passRate: 0.3,
    languages: ['cpp14'],
    description: '给定带权有向图，求从源点 $s$ 到各点的最短距离。\n\n使用 Dijkstra 算法（边权非负）。',
    inputFormat: '第一行三个整数 $n, m, s$，接下来 $m$ 行每行三个整数 $u, v, w$。',
    outputFormat: '一行 $n$ 个整数，表示 $s$ 到各点的最短距离，不可达输出 $-1$。',
    samples: [{ input: '4 4 1\n1 2 2\n2 3 1\n1 3 5\n3 4 2', output: '0 2 3 5' }],
  },
  {
    id: 1010,
    title: '最大流',
    difficulty: 'noi',
    tags: ['图论', '网络流'],
    timeLimit: 3000,
    memoryLimit: 512,
    acceptedCount: 8,
    submittedCount: 40,
    passRate: 0.2,
    languages: ['cpp14'],
    description: '给定网络与源汇点 $s,t$，求最大流。',
    inputFormat: '第一行四个整数 $n, m, s, t$，接下来 $m$ 行每条边 $u, v, c$。',
    outputFormat: '一个整数表示最大流。',
    samples: [{ input: '4 5 1 4\n1 2 2\n1 3 1\n2 3 1\n2 4 1\n3 4 2', output: '3' }],
  },
]

/**
 * Mock 内部比赛存储结构
 *
 * 不含「当前用户访问态」（joined / canViewProblems / ...）：
 * 访问态依赖请求者身份，由 resourceMock 每次请求时按 token 拼装，
 * 与后端「返回体按用户裁剪」的行为保持一致。
 */
export type MockContest = Omit<
  ContestDetail,
  'joined' | 'joinClosed' | 'canViewProblems' | 'canViewRank' | 'lockReason'
>

/**
 * 比赛
 *
 * 策略字段说明（管理后台可配置）：
 * - allowProblemBank：比赛进行期间是否允许访问题库
 * - allowSubmissionRecords：比赛进行期间是否允许查看做题记录
 * 演示数据刻意让「进行中」的比赛 1 两项都关闭，便于本地验证锁定逻辑。
 */
export const mockContests: MockContest[] = [
  {
    id: 1,
    title: '2025 春季程序设计竞赛',
    description: '面向全校学生的年度程序设计竞赛，考察算法与数据结构综合能力。',
    startTime: daysFromNow(-1),
    endTime: daysFromNow(2),
    status: 'running',
    format: 'ioi',
    problemIds: [1001, 1002, 1003, 1004, 1005],
    participantCount: 86,
    allowProblemBank: false,
    allowSubmissionRecords: false,
    announcement: '比赛期间请勿相互讨论，遇到问题请在公告区反馈。',
    problems: mockProblems.slice(0, 5),
  },
  {
    id: 2,
    title: '算法训练赛 #1',
    description: '日常算法训练赛，帮助巩固动态规划基础。',
    startTime: daysFromNow(-20),
    endTime: daysFromNow(-19),
    status: 'ended',
    format: 'ioi',
    problemIds: [1003, 1004, 1005],
    participantCount: 45,
    allowProblemBank: true,
    allowSubmissionRecords: true,
    problems: mockProblems.slice(2, 5),
  },
  {
    id: 3,
    title: '新生入学赛',
    description: '面向新生开放的入门赛，题目难度友好，欢迎踊跃报名。',
    startTime: daysFromNow(7),
    endTime: daysFromNow(9),
    status: 'upcoming',
    format: 'ioi',
    problemIds: [1001, 1002, 1006],
    participantCount: 0,
    allowProblemBank: false,
    allowSubmissionRecords: true,
    problems: [mockProblems[0], mockProblems[1], mockProblems[5]],
  },
  {
    id: 4,
    title: '数据结构专题赛',
    description: '线段树、树状数组等数据结构专项练习。',
    startTime: daysFromNow(-10),
    endTime: daysFromNow(-8),
    status: 'ended',
    format: 'ioi',
    problemIds: [1007, 1008],
    participantCount: 32,
    allowProblemBank: true,
    allowSubmissionRecords: true,
    problems: [mockProblems[6], mockProblems[7]],
  },
]

/**
 * 比赛参与关系（Mock）
 *
 * key 为 userId，value 为该用户已加入的比赛 id 集合。默认：
 * - admin(1)、alice(3) 已加入进行中的比赛 1  → 可验证「参赛期间题库/做题记录被关闭」
 * - alice(3) 已加入未开始的比赛 3            → 可验证「已加入但未开始不可看题」
 * - bob(4) 未加入任何比赛                    → 可验证「加入比赛」流程与未加入锁定态
 * 内存态，刷新页面重置（与真实后端行为无关）。
 */
export const mockContestJoins = new Map<number, Set<number>>([
  [1, new Set([1])],
  [3, new Set([1, 3])],
])

/** 用户是否已加入某场比赛（Mock） */
export function isMockContestJoined(userId: number | null, contestId: number): boolean {
  if (!userId) return false
  return mockContestJoins.get(userId)?.has(contestId) ?? false
}

/** 加入比赛（幂等）；返回是否为新加入 */
export function joinMockContest(userId: number, contestId: number): boolean {
  const joined = mockContestJoins.get(userId) ?? new Set<number>()
  if (joined.has(contestId)) return false
  joined.add(contestId)
  mockContestJoins.set(userId, joined)
  return true
}

/** 退出比赛；返回是否真的退出 */
export function leaveMockContest(userId: number, contestId: number): boolean {
  const joined = mockContestJoins.get(userId)
  if (!joined?.has(contestId)) return false
  joined.delete(contestId)
  return true
}

/** 当前用户对某场比赛的可见性推导结果 */
export interface MockContestAccess {
  joined: boolean
  joinClosed: boolean
  canViewProblems: boolean
  canViewRank: boolean
  lockReason: ContestLockReason
}

/**
 * 推导当前用户对某场比赛的访问态（Mock）
 *
 * 规则（与后端约定保持一致）：
 * - 已结束：所有人可看题目与榜单（只读）
 * - 未开始：普通用户（含已报名者）看不到题目与榜单；管理员可预览，便于赛前检查
 * - 进行中：需已加入（管理员豁免）
 * - 报名截止时间 = 开始时间
 */
export function getMockContestAccess(
  contest: MockContest,
  userId: number | null,
  isAdmin: boolean,
): MockContestAccess {
  const joined = isMockContestJoined(userId, contest.id)
  const privileged = isAdmin || joined
  const joinClosed = Date.now() >= new Date(contest.startTime).getTime()

  if (contest.status === 'ended') {
    return {
      joined,
      joinClosed: true,
      canViewProblems: true,
      canViewRank: true,
      lockReason: null,
    }
  }

  if (contest.status === 'upcoming') {
    return {
      joined,
      joinClosed,
      canViewProblems: isAdmin,
      canViewRank: isAdmin,
      lockReason: isAdmin ? null : 'not_started',
    }
  }

  return {
    joined,
    joinClosed,
    canViewProblems: privileged,
    canViewRank: privileged,
    lockReason: privileged ? null : userId ? 'need_join' : 'need_login',
  }
}

/**
 * 合成当前用户的全局比赛锁（Mock）
 *
 * 口径：取「所有进行中且已加入」比赛的最严限制——任一场关闭即关闭；
 * active 仅在至少一项资源被禁用时为 true（两项都放开则不构成锁定）。
 * 管理员豁免，方便后台调试。
 */
export function getMockContestLock(userId: number | null, isAdmin: boolean): ContestAccessLock {
  const unlocked: ContestAccessLock = {
    active: false,
    allowProblemBank: true,
    allowSubmissionRecords: true,
  }
  if (!userId || isAdmin) return unlocked

  const running = mockContests.filter(
    (c) => c.status === 'running' && isMockContestJoined(userId, c.id),
  )
  if (running.length === 0) return unlocked

  const allowProblemBank = running.every((c) => c.allowProblemBank)
  const allowSubmissionRecords = running.every((c) => c.allowSubmissionRecords)
  if (allowProblemBank && allowSubmissionRecords) return unlocked

  // 展示用：取「最早结束」的受限比赛作为提示对象，避免提示已过期场次
  const restricting = running
    .filter((c) => !c.allowProblemBank || !c.allowSubmissionRecords)
    .sort((a, b) => new Date(a.endTime).getTime() - new Date(b.endTime).getTime())

  const target = restricting[0] ?? running[0]
  if (!target) return unlocked

  return {
    active: true,
    contestId: target.id,
    contestTitle: target.title,
    startTime: target.startTime,
    endTime: target.endTime,
    allowProblemBank,
    allowSubmissionRecords,
  }
}

/** 题目是否属于某场比赛且当前用户此时可访问（用于比赛题目的放行判断） */
export function isMockContestProblemAccessible(
  contestId: number,
  problemId: number,
  userId: number | null,
  isAdmin: boolean,
): boolean {
  const contest = mockContests.find((c) => c.id === contestId)
  if (!contest) return false
  if (!contest.problemIds.includes(problemId)) return false
  return getMockContestAccess(contest, userId, isAdmin).canViewProblems
}

/** 提交记录 */
export const mockSubmissions: Submission[] = [
  { id: 1001, problemId: 1001, problemTitle: 'A+B Problem', userId: 3, username: 'alice', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 12, memoryUsed: 3.2, createdAt: daysFromNow(-1) },
  { id: 1002, problemId: 1001, problemTitle: 'A+B Problem', userId: 4, username: 'bob', language: 'python3', status: 'accepted', score: 100, timeUsed: 28, memoryUsed: 8.5, createdAt: daysFromNow(-1) },
  { id: 1003, problemId: 1002, problemTitle: '阶乘之和', userId: 3, username: 'alice', language: 'cpp14', status: 'wrong_answer', score: 0, timeUsed: 8, memoryUsed: 2.1, createdAt: daysFromNow(-1) },
  { id: 1004, problemId: 1003, problemTitle: '斐波那契数列', userId: 5, username: 'carol', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 15, memoryUsed: 3.0, createdAt: daysFromNow(-2) },
  { id: 1005, problemId: 1003, problemTitle: '斐波那契数列', userId: 6, username: 'david', language: 'python3', status: 'time_limit_exceeded', score: 30, timeUsed: 1000, memoryUsed: 12.0, createdAt: daysFromNow(-2) },
  { id: 1006, problemId: 1004, problemTitle: '最长上升子序列', userId: 4, username: 'bob', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 45, memoryUsed: 5.1, createdAt: daysFromNow(-2) },
  { id: 1007, problemId: 1004, problemTitle: '最长上升子序列', userId: 7, username: 'eve', language: 'cpp14', status: 'memory_limit_exceeded', score: 40, timeUsed: 80, memoryUsed: 256, createdAt: daysFromNow(-3) },
  { id: 1008, problemId: 1005, problemTitle: '01 背包问题', userId: 3, username: 'alice', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 22, memoryUsed: 4.3, createdAt: daysFromNow(-3) },
  { id: 1009, problemId: 1005, problemTitle: '01 背包问题', userId: 8, username: 'frank', language: 'python3', status: 'runtime_error', score: 0, timeUsed: 30, memoryUsed: 6.0, createdAt: daysFromNow(-3) },
  { id: 1010, problemId: 1006, problemTitle: '二分查找', userId: 5, username: 'carol', language: 'cpp14', status: 'compile_error', score: 0, timeUsed: 0, memoryUsed: 0, createdAt: daysFromNow(-4) },
  { id: 1011, problemId: 1006, problemTitle: '二分查找', userId: 9, username: 'grace', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 9, memoryUsed: 2.0, createdAt: daysFromNow(-4) },
  { id: 1012, problemId: 1007, problemTitle: '快速幂', userId: 6, username: 'david', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 5, memoryUsed: 1.8, createdAt: daysFromNow(-5) },
  { id: 1013, problemId: 1008, problemTitle: '线段树区间和', userId: 4, username: 'bob', language: 'cpp14', status: 'wrong_answer', score: 60, timeUsed: 120, memoryUsed: 20.0, createdAt: daysFromNow(-5) },
  { id: 1014, problemId: 1009, problemTitle: '单源最短路', userId: 7, username: 'eve', language: 'cpp14', status: 'accepted', score: 100, timeUsed: 200, memoryUsed: 15.0, createdAt: daysFromNow(-6) },
  { id: 1015, problemId: 1010, problemTitle: '最大流', userId: 10, username: 'henry', language: 'cpp14', status: 'system_error', score: 0, timeUsed: 0, memoryUsed: 0, createdAt: daysFromNow(-6) },
]

/** 排行榜 */
export const mockRankings: RankingItem[] = [
  { rank: 1, userId: 3, username: 'alice', nickname: 'Alice', solvedCount: 7, acceptedCount: 9, submittedCount: 12, totalScore: 700, penalty: 320 },
  { rank: 2, userId: 4, username: 'bob', nickname: 'Bob', solvedCount: 6, acceptedCount: 8, submittedCount: 11, totalScore: 600, penalty: 410 },
  { rank: 3, userId: 5, username: 'carol', nickname: 'Carol', solvedCount: 5, acceptedCount: 6, submittedCount: 9, totalScore: 500, penalty: 280 },
  { rank: 4, userId: 6, username: 'david', nickname: 'David', solvedCount: 4, acceptedCount: 5, submittedCount: 8, totalScore: 400, penalty: 350 },
  { rank: 5, userId: 7, username: 'eve', nickname: 'Eve', solvedCount: 4, acceptedCount: 4, submittedCount: 7, totalScore: 400, penalty: 390 },
  { rank: 6, userId: 8, username: 'frank', nickname: 'Frank', solvedCount: 3, acceptedCount: 4, submittedCount: 6, totalScore: 300, penalty: 260 },
  { rank: 7, userId: 9, username: 'grace', nickname: 'Grace', solvedCount: 3, acceptedCount: 3, submittedCount: 5, totalScore: 300, penalty: 300 },
  { rank: 8, userId: 10, username: 'henry', nickname: 'Henry', solvedCount: 2, acceptedCount: 2, submittedCount: 4, totalScore: 200, penalty: 180 },
  { rank: 9, userId: 1, username: 'admin', nickname: '系统管理员', solvedCount: 2, acceptedCount: 2, submittedCount: 2, totalScore: 200, penalty: 90 },
  { rank: 10, userId: 2, username: 'teacher', nickname: '张老师', solvedCount: 1, acceptedCount: 1, submittedCount: 1, totalScore: 100, penalty: 45 },
]

/** 公告 */
export const mockAnnouncements: Announcement[] = [
  { id: 1, title: '欢迎使用 QWOJ 在线评测平台', content: '欢迎各位同学使用 QWOJ！平台支持 C++14 与 Python 3，请大家遵守比赛规则，诚信参赛。', pinned: true, createdAt: daysFromNow(-30) },
  { id: 2, title: '2025 春季程序设计竞赛报名开启', content: '春季程序设计竞赛现已开启报名，请有意参赛的同学在比赛开始前完成报名。', pinned: true, createdAt: daysFromNow(-5) },
  { id: 3, title: '系统维护通知', content: '本周六 22:00 - 24:00 将进行系统升级维护，期间评测服务可能短暂不可用。', pinned: false, createdAt: daysFromNow(-2) },
]

/** 确定性伪随机（0~1），同一 seed 结果稳定，保证榜单在多次刷新间不跳变 */
function seeded(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/** 榜单请求计数：用于模拟“比赛中仍有人提交”的实时变化 */
let rankTick = 0

/** 分数档位（IOI 部分分） */
function normalizeScore(raw: number): number {
  return Math.max(0, Math.min(100, Math.round(raw / 20) * 20))
}

/**
 * 生成某场比赛的 IOI 赛制排行榜（Mock）。
 * - 每题取历史最高分作为当前得分
 * - submitTime 为该题达成当前最高分的提交时间，用于分数下方标注
 * - 每次请求推进 rankTick，让榜单“最近一次提交时间”贴近当前时间，体现实时刷新
 */
export function getMockContestRank(contestId: number): ContestRankData {
  rankTick += 1
  const contest = mockContests.find((c) => c.id === contestId)
  const now = new Date()

  if (!contest) {
    return { contestId, format: 'ioi', problems: [], rows: [], updatedAt: now.toISOString() }
  }

  const problems = contest.problems.map((p) => ({ id: p.id, title: p.title }))

  // 未开始的比赛不生成虚假榜单：管理员可打开页面预览表头，但不应看到未来的提交时间
  if (contest.status === 'upcoming') {
    return { contestId, format: contest.format, problems, rows: [], updatedAt: now.toISOString() }
  }

  const start = new Date(contest.startTime).getTime()
  const participants = mockUsers.filter((u) => u.role === 'student').slice(0, 8)

  const rows: ContestRankRow[] = participants.map((user) => {
    const cells: ContestRankCell[] = problems.map((p) => {
      const r = seeded(user.id * 131 + p.id)
      const hasSubmit = r > 0.4
      const score = hasSubmit ? normalizeScore(((r - 0.4) / 0.6) * 100) : 0
      const attempts = hasSubmit ? 1 + Math.floor(r * 3) : 0
      const status: ContestRankCell['status'] =
        score >= 100 ? 'accepted' : hasSubmit ? 'wrong_answer' : 'none'
      const submitTime =
        hasSubmit || attempts > 0
          ? new Date(start + (5 + r * 175) * 60000).toISOString()
          : undefined
      return { problemId: p.id, score, status, submitTime, attempts }
    })
    return {
      rank: 0,
      userId: user.id,
      username: user.username,
      nickname: user.nickname,
      totalScore: cells.reduce((sum, c) => sum + c.score, 0),
      solvedCount: cells.filter((c) => c.score >= 100).length,
      cells,
    }
  })

  // 实时感：进行中的比赛，每次刷新让某位选手某题得分 +20 并把时间推到刚刚
  if (contest.status === 'running' && rows.length) {
    const row = rows[rankTick % rows.length]
    const cell = row?.cells[rankTick % row.cells.length]
    if (row && cell) {
      cell.score = cell.score >= 100 ? 100 : Math.min(100, cell.score + 20)
      cell.status = cell.score >= 100 ? 'accepted' : 'wrong_answer'
      cell.attempts += 1
      cell.submitTime = new Date(now.getTime() - 1000).toISOString()
      row.totalScore = row.cells.reduce((sum, c) => sum + c.score, 0)
      row.solvedCount = row.cells.filter((c) => c.score >= 100).length
    }
  }

  rows.sort(
    (a, b) => b.totalScore - a.totalScore || b.solvedCount - a.solvedCount || a.userId - b.userId,
  )
  rows.forEach((row, index) => {
    row.rank = index + 1
  })

  return { contestId, format: contest.format, problems, rows, updatedAt: now.toISOString() }
}
