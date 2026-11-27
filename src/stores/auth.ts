import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { getMe, login as loginApi, register as registerApi } from '@/api/auth'
import { getToken, removeToken, setToken } from '@/utils/token'
import type { AuthData, LoginPayload, RegisterPayload, User } from '@/types'

/**
 * 认证状态：token、当前用户、登录/注册/登出
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(getToken())
  const user = ref<User | null>(null)
  const loading = ref(false)

  const isLoggedIn = computed(() => !!token.value)
  const isAdmin = computed(() => user.value?.role === 'admin')
  const role = computed<User['role']>(() => user.value?.role ?? 'guest')

  async function login(payload: LoginPayload): Promise<AuthData> {
    loading.value = true
    try {
      const data = await loginApi(payload)
      token.value = data.token
      user.value = data.user
      setToken(data.token)
      return data
    } finally {
      loading.value = false
    }
  }

  async function register(payload: RegisterPayload): Promise<AuthData> {
    loading.value = true
    try {
      const data = await registerApi(payload)
      token.value = data.token
      user.value = data.user
      setToken(data.token)
      return data
    } finally {
      loading.value = false
    }
  }

  /** 拉取当前用户信息（刷新页面后恢复登录态） */
  async function fetchMe(): Promise<void> {
    if (!token.value) return
    const me = await getMe()
    user.value = me
  }

  function logout(): void {
    token.value = null
    user.value = null
    removeToken()
  }

  return {
    token,
    user,
    loading,
    isLoggedIn,
    isAdmin,
    role,
    login,
    register,
    fetchMe,
    logout,
  }
})
