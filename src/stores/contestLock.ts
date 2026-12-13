import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { getContestLock } from '@/api'
import { getToken } from '@/utils/token'
import { useAuthStore } from './auth'
import {
  CONTEST_LOCK_RESOURCE_LABELS,
  type ContestAccessLock,
  type ContestLockResource,
} from '@/types'

/**
 * 比赛锁缓存有效期
 * 比赛的开始/结束是「分钟级」事件，60s 足够准确；
 * 而加入比赛、提交成功等会立即改变锁定状态的动作，调用方会主动 refresh()。
 */
const CACHE_TTL = 60_000

/** 请求失败后的静默重试间隔：避免守卫在接口抖动时每次导航都打一次请求 */
const RETRY_DELAY = 10_000

function createUnlocked(): ContestAccessLock {
  return { active: false, allowProblemBank: true, allowSubmissionRecords: true }
}

/**
 * 全局比赛锁
 *
 * 语义：用户「已加入且正在进行」的比赛，若比赛关闭了题库 / 做题记录，
 * 则在比赛期间禁止访问对应功能。锁定由后端下发，本 store 只做缓存与查询。
 *
 * 管理员（admin / 教师）豁免：不拉取、不缓存、不拦截，见下方 adminExempt。
 *
 * ⚠️ 前端拦截用于体验与引导；真正的权限边界在后端接口（题库/提交记录在锁定期间会返回 403）。
 */
export const useContestLockStore = defineStore('contestLock', () => {
  /**
   * 管理员豁免
   *
   * 管理员/教师可能同时是某场比赛的参与者，但后台维护题库、比赛、提交记录
   * 不应被自己的比赛策略锁住。这里从源头豁免：不请求、不缓存、不拦截。
   * 真正的权限边界仍在后端，后端同样必须对 admin 角色返回未锁定状态。
   */
  const authStore = useAuthStore()

  const lock = ref<ContestAccessLock>(createUnlocked())
  const loading = ref(false)

  /** 上次加载时间与所属 token：用于缓存失效与「切换账号自动重取」 */
  let loadedAt = 0
  let loadedToken: string | null = null

  const adminExempt = computed(() => authStore.isAdmin)
  const isActive = computed(() => !adminExempt.value && lock.value.active)
  const lockedContestId = computed<number | null>(() => lock.value.contestId ?? null)
  const canUseProblemBank = computed(
    () => adminExempt.value || !lock.value.active || lock.value.allowProblemBank,
  )
  const canViewSubmissionRecords = computed(
    () => adminExempt.value || !lock.value.active || lock.value.allowSubmissionRecords,
  )

  /** 某类资源当前是否被锁（管理员恒为 false） */
  function isResourceBlocked(resource: ContestLockResource): boolean {
    if (adminExempt.value || !lock.value.active) return false
    return resource === 'problem-bank'
      ? !lock.value.allowProblemBank
      : !lock.value.allowSubmissionRecords
  }

  /** 拦截提示文案：说明「哪场比赛 + 哪个功能 + 何时恢复」 */
  function blockMessage(resource: ContestLockResource): string {
    const title = lock.value.contestTitle ?? '比赛'
    return `比赛「${title}」进行中，${CONTEST_LOCK_RESOURCE_LABELS[resource]}暂不可用，比赛结束后恢复`
  }

  function reset(): void {
    lock.value = createUnlocked()
    loadedAt = 0
    loadedToken = null
  }

  /**
   * 刷新比赛锁
   *
   * 失败降级为「未锁定」（fail-open）：宁可放过一次前端拦截（后端仍会拒绝），
   * 也不能因为接口抖动把用户永久挡在题库外。
   */
  async function refresh(): Promise<ContestAccessLock> {
    const token = getToken()
    // 管理员豁免：不发请求，直接按未锁定处理，避免后端返回 active 时仍影响后台操作
    if (!token || adminExempt.value) {
      reset()
      return lock.value
    }

    loading.value = true
    try {
      const data = await getContestLock()
      lock.value = data
      loadedAt = Date.now()
      loadedToken = token
      return data
    } catch {
      lock.value = createUnlocked()
      // 让缓存提前 RETRY_DELAY 毫秒失效，即「10s 后重试」
      loadedAt = Date.now() - CACHE_TTL + RETRY_DELAY
      loadedToken = token
      return lock.value
    } finally {
      loading.value = false
    }
  }

  /** 按需加载（路由守卫调用）：命中缓存直接返回，避免每次导航都请求 */
  async function ensureLoaded(): Promise<ContestAccessLock> {
    const token = getToken()
    if (!token || adminExempt.value) {
      reset()
      return lock.value
    }
    if (loadedToken === token && Date.now() - loadedAt < CACHE_TTL) {
      return lock.value
    }
    return refresh()
  }

  return {
    lock,
    loading,
    adminExempt,
    isActive,
    lockedContestId,
    canUseProblemBank,
    canViewSubmissionRecords,
    isResourceBlocked,
    blockMessage,
    ensureLoaded,
    refresh,
    reset,
  }
})
