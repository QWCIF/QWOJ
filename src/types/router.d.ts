import 'vue-router'
import type { ContestLockResource } from './index'

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题 */
    title?: string
    /** 是否需要登录 */
    requiresAuth?: boolean
    /** 允许访问的角色（为空表示不限制角色） */
    roles?: string[]
    /**
     * 该页面属于「参赛期间受比赛锁保护」的资源
     * 命中且当前用户被锁时，守卫会拦截并引导到对应比赛详情。
     */
    contestLockResource?: ContestLockResource
    /**
     * 需要已加入比赛才能进入（如比赛排行榜）
     * 未加入时守卫会重定向回比赛详情页并提示。
     */
    requiresContestJoin?: boolean
  }
}
