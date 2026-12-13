/**
 * QWOJ 全局 TypeScript 类型草案
 * 与 Flask 后端接口契约对齐，后续可随联调调整。
 */

/** 用户角色 */
export type UserRole = 'guest' | 'student' | 'admin'

/** 统一响应结构（文件接口除外） */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

/** 分页结果 */
export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** 分页查询参数 */
export interface PageQuery {
  page?: number
  pageSize?: number
  keyword?: string
}

/** 用户 */
export interface User {
  id: number
  username: string
  nickname: string
  email?: string
  role: UserRole
  avatarUrl?: string
  createdAt: string
}

/** 登录请求 */
export interface LoginPayload {
  username: string
  password: string
  /** 记住我：true → localStorage 持久会话；false → sessionStorage 会话级（关闭标签页失效） */
  remember?: boolean
}

/** 注册请求 */
export interface RegisterPayload {
  username: string
  password: string
  nickname: string
  email?: string
}

/** 登录响应数据 */
export interface AuthData {
  token: string
  user: User
  /** token 过期时间（ISO 字符串）。后端未下发时由前端按默认 TTL 兜底 */
  expiresAt?: string
}

/** 修改密码请求 */
export interface ChangePasswordPayload {
  oldPassword: string
  newPassword: string
}

/** 更新个人资料请求 */
export interface UpdateProfilePayload {
  nickname: string
  email?: string
}

/**
 * 本地会话
 *
 * 把 token、过期时间与「记住我」策略收敛成一个结构，
 * 避免散落多个 storage key 导致读写不一致（例如清了 token 却留下过期时间）。
 */
export interface AuthSession {
  token: string
  /** 过期时间戳（毫秒）；null 表示无期限（不推荐，后端应下发 expiresAt） */
  expiresAt: number | null
  /** true → localStorage；false → sessionStorage */
  remember: boolean
}

/**
 * 认证业务错误码（前后端约定，Mock 与真实接口共用同一套）
 * 前端只依赖这些码做分支，不依赖 HTTP 状态码，避免传输层差异。
 */
export const AUTH_ERROR_CODES = {
  /** 用户名或密码错误 */
  INVALID_CREDENTIALS: 40101,
  /** 用户名已被占用 */
  USERNAME_TAKEN: 40102,
  /** 账号被禁用 */
  ACCOUNT_DISABLED: 40103,
  /** 原密码不正确 */
  OLD_PASSWORD_MISMATCH: 40104,
  /** 会话已失效，需要重新登录 */
  SESSION_EXPIRED: 40105,
} as const

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES]

/** 题目难度 */
export type ProblemDifficulty = 'entry' | 'popularize' | 'improve' | 'provincial' | 'noi'

/** 题目列表项 */
export interface Problem {
  id: number
  title: string
  difficulty: ProblemDifficulty
  tags: string[]
  timeLimit: number // 单位 ms
  memoryLimit: number // 单位 MB
  acceptedCount: number
  submittedCount: number
  passRate?: number // 0~1
  /** 当前用户对该题的作答状态 */
  myStatus?: 'accepted' | 'attempted' | 'none'
}

/** 题面样例 */
export interface ProblemSample {
  input: string
  output: string
}

/** 题目详情 */
export interface ProblemDetail extends Problem {
  description: string
  inputFormat: string
  outputFormat: string
  samples: ProblemSample[]
  hint?: string
  source?: string
  languages: Language[]
}

/** 比赛状态 */
export type ContestStatus = 'upcoming' | 'running' | 'ended'

/**
 * 比赛赛制
 * - ioi：每题按最高分累计，实时榜单（当前唯一启用）
 * - acm：过题数 + 罚时，无部分分（预留）
 * - oi：赛后统一评测，按总分（预留）
 */
export type ContestFormat = 'ioi' | 'acm' | 'oi'

/** 比赛 */
export interface Contest {
  id: number
  title: string
  description: string
  startTime: string
  endTime: string
  status: ContestStatus
  /** 赛制，默认 ioi */
  format: ContestFormat
  problemIds: number[]
  participantCount?: number
  /**
   * 比赛进行期间是否允许访问题库（题目列表 / 题目详情）
   * 由管理员创建/编辑比赛时设置；false 表示该场比赛期间关闭题库入口
   */
  allowProblemBank: boolean
  /** 比赛进行期间是否允许查看做题记录（提交列表 / 提交详情） */
  allowSubmissionRecords: boolean
}

/**
 * 比赛题目/排行榜不可见的原因
 * - need_login：未登录，需登录后加入
 * - need_join：未加入比赛
 * - not_started：比赛尚未开始
 * - null：可正常访问
 */
export type ContestLockReason = 'need_login' | 'need_join' | 'not_started' | null

/** 比赛详情 */
export interface ContestDetail extends Contest {
  /** 可见时的题目列表；不可见时后端返回空数组，避免泄漏题目标题 */
  problems: Problem[]
  announcement?: string
  /** 当前用户是否已加入该场比赛（访客恒为 false） */
  joined: boolean
  /** 报名是否已截止（到达开始时间后不可再加入/退出） */
  joinClosed: boolean
  /** 当前用户此刻能否查看比赛题目 */
  canViewProblems: boolean
  /** 当前用户此刻能否查看比赛排行榜 */
  canViewRank: boolean
  /** 不可见原因；null 表示可正常访问 */
  lockReason: ContestLockReason
}

/** 加入 / 退出比赛后的返回数据 */
export interface ContestJoinData {
  contestId: number
  joined: boolean
  participantCount: number
}

/** 参赛期间受限制的资源类型 */
export type ContestLockResource = 'problem-bank' | 'submission-records'

/**
 * 全局比赛锁
 *
 * 后端合成「当前用户所有进行中且已加入的比赛」的最严限制后下发：
 * 任一比赛关闭题库则 allowProblemBank=false，任一比赛关闭做题记录则 allowSubmissionRecords=false。
 * active=true 表示至少有一项资源当前被禁用。
 *
 * ⚠️ 前端只做体验层拦截，真正权限校验必须在后端接口内完成。
 */
export interface ContestAccessLock {
  active: boolean
  contestId?: number
  contestTitle?: string
  startTime?: string
  endTime?: string
  allowProblemBank: boolean
  allowSubmissionRecords: boolean
}

/** 站点总览统计（首页数据卡片，替代用排行榜接口取总数） */
export interface StatsOverview {
  problemTotal: number
  contestTotal: number
  userTotal: number
  submissionTotal: number
}

/** 支持语言 */
export type Language = 'cpp14' | 'python3'

/** 评测状态 */
export type JudgeStatus =
  | 'pending'
  | 'judging'
  | 'accepted'
  | 'wrong_answer'
  | 'time_limit_exceeded'
  | 'memory_limit_exceeded'
  | 'runtime_error'
  | 'compile_error'
  | 'system_error'

/** 提交记录 */
export interface Submission {
  id: number
  problemId: number
  problemTitle?: string
  contestId?: number
  userId: number
  username?: string
  language: Language
  status: JudgeStatus
  score: number
  timeUsed?: number
  memoryUsed?: number
  createdAt: string
}

/**
 * 提交上传载荷（将被组装为 JSON 文件或 JSON body 发送给后端）
 */
export interface SubmissionUploadPayload {
  problemId: number
  contestId?: number
  language: Language
  code: string
  clientTime: string
  clientVersion: string
}

/** 单个评测用例 */
export interface JudgeCase {
  name: string
  status: JudgeStatus
  timeUsed: number
  memoryUsed: number
  score: number
  message?: string
}

/** 评测结果 */
export interface JudgeResult {
  submissionId: number
  status: JudgeStatus
  score: number
  timeUsed: number
  memoryUsed: number
  message: string
  cases?: JudgeCase[]
  compileOutput?: string
}

/** 提交上传成功后的响应数据 */
export interface SubmissionUploadData {
  submissionId: number
  status: JudgeStatus
  resultFileUrl?: string
  statusUrl?: string
}

/** 提交状态轮询数据 */
export interface SubmissionStatusData {
  submissionId: number
  status: JudgeStatus
  progress?: number
}

/** 排行榜条目 */
export interface RankingItem {
  rank: number
  userId: number
  username: string
  nickname: string
  solvedCount: number
  acceptedCount: number
  submittedCount: number
  totalScore: number
  penalty?: number
}

/** 比赛排行榜中某题的成绩单元格（IOI：取该题最高分） */
export interface ContestRankCell {
  problemId: number
  /** 该题当前得分（IOI 取历史最高分） */
  score: number
  /** 该题最佳提交状态，无提交为 none */
  status: JudgeStatus | 'none'
  /** 取得该成绩（最高分/首个满分）的提交时间，用于分数下方展示 */
  submitTime?: string
  /** 该题提交次数 */
  attempts: number
}

/** 比赛排行榜行 */
export interface ContestRankRow {
  rank: number
  userId: number
  username: string
  nickname: string
  totalScore: number
  solvedCount: number
  /** 与表头 problems 顺序一一对应 */
  cells: ContestRankCell[]
}

/** 比赛排行榜数据（含赛制、表头题目、刷新时间） */
export interface ContestRankData {
  contestId: number
  format: ContestFormat
  /** 表头题目，按比赛题目顺序 */
  problems: Array<{ id: number; title: string }>
  rows: ContestRankRow[]
  /** 本次榜单生成时间 */
  updatedAt: string
}

/** 公告 */
export interface Announcement {
  id: number
  title: string
  content: string
  pinned: boolean
  createdAt: string
}

/**
 * 文件结果（GET 结果文件解析后的统一结构）
 */
export interface FileResult<T = unknown> {
  data: T
  fileName: string
  contentType: string
  blob: Blob
}

/** 题目创建/更新载荷（管理后台） */
export interface ProblemUpsertPayload {
  title: string
  difficulty: ProblemDifficulty
  tags: string[]
  timeLimit: number
  memoryLimit: number
  description: string
  inputFormat: string
  outputFormat: string
  samples: ProblemSample[]
  hint?: string
  source?: string
  languages: Language[]
}

/** 比赛创建/更新载荷（管理后台） */
export interface ContestUpsertPayload {
  title: string
  description: string
  startTime: string
  endTime: string
  format: ContestFormat
  problemIds: number[]
  /** 比赛进行期间是否允许访问题库 */
  allowProblemBank: boolean
  /** 比赛进行期间是否允许查看做题记录 */
  allowSubmissionRecords: boolean
}

/** 公告创建/更新载荷（管理后台） */
export interface AnnouncementUpsertPayload {
  title: string
  content: string
  pinned: boolean
}

/** 用户创建/更新载荷（管理后台） */
export interface UserUpsertPayload {
  username: string
  nickname: string
  email?: string
  role: UserRole
  password?: string
}

/**
 * 题面 Markdown 解析结果
 * 字段与后端「md → ProblemDetail」转换保持一致，前端 Mock 与后端共用同一套规则。
 */
export interface ParsedProblemStatement {
  description: string
  inputFormat: string
  outputFormat: string
  samples: ProblemSample[]
  hint?: string
}

/**
 * 题库仓库题目索引项（对应 qwoi-problems 仓库中的目录结构 + meta.yml）
 * 由服务端解析仓库后提供；前端只消费，不直接访问 GitHub。
 */
export interface ProblemSourceMeta {
  /** 对外稳定 ID：写入路由、提交记录、比赛题目引用，不可随仓库改名而变更 */
  id: number
  /** 仓库中的任务标识，如 P1001 */
  task: string
  /** 题面 md 相对仓库根目录的路径，如 problems/P1001/P1001.md；为空表示暂无题面 */
  path: string
  title: string
  difficulty: ProblemDifficulty
  tags: string[]
  timeLimit: number // 单位 ms
  memoryLimit: number // 单位 MB
  languages: Language[]
  source?: string
  hint?: string
  acceptedCount?: number
  submittedCount?: number
  /** 当前用户对该题的作答状态 */
  myStatus?: Problem['myStatus']
}

/** 语言显示名映射 */
export const LANGUAGE_LABELS: Record<Language, string> = {
  cpp14: 'C++14',
  python3: 'Python 3',
}

/** 难度显示名映射 */
export const DIFFICULTY_LABELS: Record<ProblemDifficulty, string> = {
  entry: '入门',
  popularize: '普及',
  improve: '提高',
  provincial: '省选',
  noi: 'NOI/CTSC',
}

/** 赛制显示名映射 */
export const CONTEST_FORMAT_LABELS: Record<ContestFormat, string> = {
  ioi: 'IOI 赛制',
  acm: 'ACM 赛制',
  oi: 'OI 赛制',
}

/** 赛制说明（用于后台提示与详情页 tooltip） */
export const CONTEST_FORMAT_DESCRIPTIONS: Record<ContestFormat, string> = {
  ioi: '每题按历史最高分计入总分，实时榜单，分数下标注达成时间',
  acm: '按通过题数与罚时排名，无部分分（暂未开放）',
  oi: '赛后统一评测，按总分排名（暂未开放）',
}

/** 比赛锁定资源显示名（用于提示文案与导航 tooltip） */
export const CONTEST_LOCK_RESOURCE_LABELS: Record<ContestLockResource, string> = {
  'problem-bank': '题库',
  'submission-records': '做题记录',
}

/** 比赛不可见原因显示名（用于锁定态文案） */
export const CONTEST_LOCK_REASON_LABELS: Record<Exclude<ContestLockReason, null>, string> = {
  need_login: '登录并加入比赛后即可查看',
  need_join: '加入比赛后即可查看',
  not_started: '比赛尚未开始，开始后即可查看',
}

/** 评测状态显示名映射 */
export const JUDGE_STATUS_LABELS: Record<JudgeStatus, string> = {
  pending: '等待评测',
  judging: '评测中',
  accepted: '通过',
  wrong_answer: '答案错误',
  time_limit_exceeded: '超时',
  memory_limit_exceeded: '超内存',
  runtime_error: '运行错误',
  compile_error: '编译错误',
  system_error: '系统错误',
}
