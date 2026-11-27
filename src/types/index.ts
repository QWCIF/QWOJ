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
}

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
}

/** 比赛详情 */
export interface ContestDetail extends Contest {
  problems: Problem[]
  announcement?: string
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
