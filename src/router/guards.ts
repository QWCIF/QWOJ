import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import { ElMessage } from 'element-plus'

import { getContest } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useContestLockStore } from '@/stores/contestLock'
import { APP_TITLE } from '@/utils/env'
import { CONTEST_LOCK_REASON_LABELS } from '@/types'

/**
 * 比赛锁拦截
 *
 * 命中 meta.contestLockResource 且当前用户被锁时：
 * - 题库：放行「比赛题目」（带 ?contestId=），由接口再校验该题是否属于该场比赛
 * - 其他：提示原因并引导到对应比赛详情页
 *
 * 注意：这里只是体验层拦截，接口仍会独立校验；接口异常时一律放行（fail-open）。
 */
async function resolveContestLockRedirect(
  to: RouteLocationNormalized,
): Promise<RouteLocationRaw | null> {
  const resource = to.meta.contestLockResource
  if (!resource) return null

  const lockStore = useContestLockStore()
  try {
    await lockStore.ensureLoaded()
  } catch {
    // ensureLoaded 内部已降级，这里双保险：任何异常都不阻断导航
    return null
  }

  if (!lockStore.isResourceBlocked(resource)) return null

  // 比赛题目例外：从比赛内进入题目页会带 contestId，由接口判断是否放行
  if (resource === 'problem-bank' && to.name === 'problem-detail' && to.query.contestId) {
    return null
  }

  ElMessage.warning(lockStore.blockMessage(resource))

  const contestId = lockStore.lockedContestId
  if (!contestId) return { name: 'home' }
  return {
    name: 'contest-detail',
    params: { id: contestId },
    // 回跳地址：比赛结束后可一键回到原页面
    query: { from: to.fullPath },
  }
}

/**
 * 「需加入比赛」拦截（如比赛排行榜）
 * 未登录 → 登录页；已登录未加入 → 回比赛详情并提示。
 */
async function resolveContestJoinRedirect(
  to: RouteLocationNormalized,
  isLoggedIn: boolean,
): Promise<RouteLocationRaw | null> {
  if (!to.meta.requiresContestJoin) return null

  const rawId = to.params.id
  const id = Number(Array.isArray(rawId) ? rawId[0] : rawId)
  if (!Number.isFinite(id) || id <= 0) return null

  if (!isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  try {
    const contest = await getContest(id)
    if (contest.canViewRank) return null

    const reason = contest.lockReason ? CONTEST_LOCK_REASON_LABELS[contest.lockReason] : null
    ElMessage.warning(reason ? `暂不可查看排行榜：${reason}` : '暂不可查看该比赛排行榜')
    return { name: 'contest-detail', params: { id }, query: { needJoin: '1' } }
  } catch {
    // 接口异常时不阻断，由页面展示错误态
    return null
  }
}

/**
 * 安装全局路由守卫
 * 1. 恢复登录态（刷新后按需拉取用户信息）
 * 2. 设置页面标题
 * 3. 登录鉴权与角色鉴权
 * 4. 比赛锁 / 加入比赛鉴权（管理员豁免）
 */
export function setupRouterGuards(router: Router): void {
  router.beforeEach(async (to) => {
    const authStore = useAuthStore()

    // 已登录但用户信息缺失（如刷新页面）时尝试恢复
    if (authStore.isLoggedIn && !authStore.user) {
      try {
        await authStore.fetchMe()
      } catch {
        authStore.logout()
      }
    }

    // 页面标题
    document.title = to.meta.title ? `${to.meta.title} - ${APP_TITLE}` : APP_TITLE

    // 登录鉴权
    if (to.meta.requiresAuth && !authStore.isLoggedIn) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }

    // 角色鉴权
    const roles = to.meta.roles ?? []
    if (roles.length > 0 && !roles.includes(authStore.role)) {
      return { name: 'forbidden' }
    }

    // 比赛相关鉴权：管理员豁免，避免后台维护比赛时被自身限制锁住
    if (!authStore.isAdmin) {
      const lockRedirect = await resolveContestLockRedirect(to)
      if (lockRedirect) return lockRedirect

      const joinRedirect = await resolveContestJoinRedirect(to, authStore.isLoggedIn)
      if (joinRedirect) return joinRedirect
    }

    return true
  })
}
