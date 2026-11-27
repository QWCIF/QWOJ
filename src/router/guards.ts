import type { Router } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import { APP_TITLE } from '@/utils/env'

/**
 * 安装全局路由守卫
 * 1. 恢复登录态（刷新后按需拉取用户信息）
 * 2. 设置页面标题
 * 3. 登录鉴权与角色鉴权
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

    return true
  })
}
