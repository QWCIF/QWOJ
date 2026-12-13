import { request } from './http'
import type { ContestAccessLock } from '@/types'

/**
 * 查询当前用户的比赛锁
 *
 * 后端合成「所有进行中且已加入的比赛」的最严限制：
 * 任一场关闭题库 → allowProblemBank=false，任一场关闭做题记录 → allowSubmissionRecords=false。
 * active=true 表示当前至少有一项资源被限制。
 *
 * silent=true：路由守卫每次进入受控页面都会调用，失败不应弹全局提示，
 * 由 stores/contestLock 统一降级（失败放行 + 短周期重试），避免网络抖动把用户锁在首页。
 *
 * ⚠️ 前端拦截仅为体验优化，真正的权限校验必须由后端在题库/提交记录接口内完成。
 */
export function getContestLock(): Promise<ContestAccessLock> {
  return request<ContestAccessLock>({ url: '/me/contest-lock', method: 'GET', silent: true })
}
