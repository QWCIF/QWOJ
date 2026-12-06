import { request } from './http'
import type { PageQuery, PageResult, Problem, ProblemDetail } from '@/types'

/**
 * QWOI 私有题库的安全代理接口。
 * GitHub 凭据必须由服务端持有，不能放进 Vite 环境变量或浏览器请求。
 */
export function getRepositoryProblems(params: PageQuery): Promise<PageResult<Problem>> {
  return request<PageResult<Problem>>({
    url: '/problem-source/problems',
    method: 'GET',
    params,
  })
}

/** 获取由服务端从 qwoi-problems 读取并转换的题目详情。 */
export function getRepositoryProblem(id: number): Promise<ProblemDetail> {
  return request<ProblemDetail>({ url: `/problem-source/problems/${id}`, method: 'GET' })
}
