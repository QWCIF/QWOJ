<template>
  <div class="page-container">
    <div v-if="loading" class="qwoj-card">
      <PageLoading :rows="6" />
    </div>

    <ErrorState v-else-if="error" :description="error" @retry="fetchContest" />

    <template v-else-if="contest">
      <div class="qwoj-card contest-header">
        <div class="contest-header__top">
          <h1 class="contest-header__title">{{ contest.title }}</h1>
          <div class="contest-header__tags">
            <ContestFormatTag :format="contest.format" />
            <ContestStatusTag :status="contest.status" />
          </div>
        </div>
        <p class="contest-header__desc">{{ contest.description }}</p>
        <div class="contest-header__meta">
          <span>开始 {{ formatDateTime(contest.startTime) }}</span>
          <span>结束 {{ formatDateTime(contest.endTime) }}</span>
          <span v-if="contest.status === 'running'" class="is-countdown">
            剩余 {{ formatCountdown(contest.endTime) }}
          </span>
          <span>{{ contest.participantCount ?? 0 }} 人参与</span>
        </div>
        <div class="contest-header__actions">
          <el-button
            v-if="contest.status === 'running'"
            plain
            type="primary"
            :loading="registering"
            :disabled="contest.registered === true"
            @click="handleRegister"
          >
            {{ contest.registered === true ? '已报名' : '报名参赛' }}
          </el-button>
          <el-button type="primary" @click="router.push(`/contests/${contest.id}/rank`)">
            查看排行榜
          </el-button>
        </div>
      </div>

      <div v-if="contest.announcement" class="qwoj-card contest-announcement">
        <h2 class="block-title">比赛公告</h2>
        <p class="contest-announcement__text">{{ contest.announcement }}</p>
      </div>

      <div class="qwoj-card">
        <h2 class="block-title">题目列表</h2>
        <el-table :data="contest.problems" class="contest-problem-table" @row-click="goProblem">
          <el-table-column prop="id" label="题号" width="100" />
          <el-table-column prop="title" label="题目" min-width="220" />
          <el-table-column label="难度" width="120">
            <template #default="{ row }"><DifficultyTag :difficulty="row.difficulty" /></template>
          </el-table-column>
          <el-table-column label="通过率" width="110">
            <template #default="{ row }">{{ formatPercent(row.passRate) }}</template>
          </el-table-column>
        </el-table>
        <EmptyState v-if="!contest.problems.length" description="暂无题目" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getApiErrorMessage, getContest, registerContest } from '@/api'
import ContestFormatTag from '@/components/ContestFormatTag.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import DifficultyTag from '@/components/DifficultyTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import PageLoading from '@/components/PageLoading.vue'
import ErrorState from '@/components/ErrorState.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCountdown, formatDateTime, formatPercent } from '@/utils/format'
import type { ContestDetail, Problem } from '@/types'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const contestId = Number(route.params.id)

const loading = ref(false)
const registering = ref(false)
const error = ref('')
const contest = ref<ContestDetail | null>(null)

async function fetchContest() {
  loading.value = true
  error.value = ''
  try {
    contest.value = await getContest(contestId)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '比赛加载失败'
  } finally {
    loading.value = false
  }
}

function goProblem(row: Problem) {
  router.push(`/problems/${row.id}?contestId=${contestId}`)
}

async function handleRegister() {
  // 未登录先去登录，登录后回到当前比赛详情
  if (!authStore.isLoggedIn) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  registering.value = true
  try {
    await registerContest(contestId)
    ElMessage.success('报名成功')
    await fetchContest()
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '报名失败'))
  } finally {
    registering.value = false
  }
}

onMounted(fetchContest)
</script>

<style scoped>
.contest-header__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.contest-header__title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.contest-header__tags {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.contest-header__desc {
  color: var(--qwoj-text-secondary);
  margin: 12px 0;
}

.contest-header__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
  margin-bottom: 16px;
}

.is-countdown {
  color: var(--qwoj-primary);
  font-weight: 500;
}

.contest-announcement {
  margin-top: 16px;
}

.contest-header__actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.contest-announcement__text {
  margin: 0;
  color: var(--qwoj-text-secondary);
  line-height: 1.7;
}

.block-title {
  font-size: 17px;
  font-weight: 600;
  margin: 0 0 16px;
}

.contest-problem-table {
  cursor: pointer;
}
</style>
