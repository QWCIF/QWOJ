<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-header__title">
        <h2 class="page-title">比赛排行榜</h2>
        <ContestFormatTag v-if="rankData" :format="rankData.format" />
      </div>
      <el-button text @click="router.push(`/contests/${contestId}`)">← 返回比赛详情</el-button>
    </div>

    <div class="qwoj-card">
      <div class="rank-toolbar">
        <div class="rank-toolbar__meta">
          <span class="rank-toolbar__live" :class="{ 'is-paused': !autoRefresh }">
            <i class="live-dot" />
            {{ autoRefresh ? '实时刷新中' : '已暂停自动刷新' }}
          </span>
          <span>每 {{ refreshInterval / 1000 }} 秒自动刷新</span>
          <span v-if="updatedAtText">最后更新 {{ updatedAtText }}</span>
        </div>
        <div class="rank-toolbar__actions">
          <el-switch v-model="autoRefresh" active-text="自动刷新" @change="handleToggleAuto" />
          <el-button :loading="loading" @click="fetchRank">立即刷新</el-button>
        </div>
      </div>

      <ErrorState v-if="error" :description="error" @retry="fetchRank" />

      <template v-else>
        <el-table
          v-loading="loading"
          :data="rankData?.rows ?? []"
          :row-class-name="rowClassName"
          class="rank-table"
          border
        >
          <el-table-column label="排名" width="72" align="center" fixed>
            <template #default="{ row }">
              <span :class="rankClass(row.rank)">{{ row.rank }}</span>
            </template>
          </el-table-column>
          <el-table-column label="用户" min-width="140" fixed>
            <template #default="{ row }">
              <span class="rank-nickname">{{ row.nickname }}</span>
            </template>
          </el-table-column>

          <el-table-column
            v-for="(p, index) in rankData?.problems ?? []"
            :key="p.id"
            :min-width="96"
            align="center"
          >
            <template #header>
              <div class="rank-problem">
                <router-link
                  :to="`/problems/${p.id}?contestId=${contestId}`"
                  class="rank-problem-link"
                  :title="p.title"
                >
                  {{ String.fromCharCode(65 + index) }}
                </router-link>
                <span class="rank-problem__points">{{ p.points }} 分</span>
              </div>
            </template>
            <template #default="{ row }">
              <div class="rank-cell" :class="cellClass(row.cells[index], p.points)">
                <span class="rank-cell__score">{{ row.cells[index].score }}</span>
                <span class="rank-cell__time">{{ formatTime(row.cells[index].submitTime) }}</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="总分" width="96" align="center" fixed="right">
            <template #default="{ row }">
              <strong class="rank-total">{{ row.totalScore }}</strong>
            </template>
          </el-table-column>
        </el-table>

        <EmptyState
          v-if="!loading && !(rankData?.rows.length)"
          description="暂无排行数据，比赛开始后自动更新"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getContestRank } from '@/api'
import ContestFormatTag from '@/components/ContestFormatTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import ErrorState from '@/components/ErrorState.vue'
import { formatTime } from '@/utils/format'
import type { ContestRankCell, ContestRankData, ContestRankRow } from '@/types'

const route = useRoute()
const router = useRouter()
const contestId = Number(route.params.id)

const loading = ref(false)
const error = ref('')
const rankData = ref<ContestRankData | null>(null)
const autoRefresh = ref(true)
const refreshInterval = 5000

let timer: number | null = null

const updatedAtText = computed(() => (rankData.value ? formatTime(rankData.value.updatedAt) : ''))

async function fetchRank() {
  loading.value = true
  error.value = ''
  try {
    rankData.value = await getContestRank(contestId)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '排行榜加载失败'
  } finally {
    loading.value = false
  }
}

function startTimer() {
  stopTimer()
  timer = window.setInterval(() => {
    // 页面不可见时跳过，避免后台无谓请求
    if (document.hidden) return
    fetchRank()
  }, refreshInterval)
}

function stopTimer() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function handleToggleAuto(value: string | number | boolean) {
  if (value === true) startTimer()
  else stopTimer()
}

function handleVisibility() {
  // 切回前台时立即补一次最新榜单
  if (document.hidden) return
  if (autoRefresh.value) fetchRank()
}

function rankClass(rank: number): string {
  return rank <= 3 ? `rank-top rank-top--${rank}` : ''
}

function rowClassName({ row }: { row: ContestRankRow }): string {
  return row.rank <= 3 ? `row-top row-top--${row.rank}` : ''
}

function cellClass(cell: ContestRankCell, points: number): string {
  if (cell.status === 'none') return 'is-empty'
  // 达到该题分值即为满分，使用满分样式
  if (points > 0 && cell.score >= points) return 'is-full'
  if (cell.score > 0) return 'is-partial'
  return 'is-zero'
}

onMounted(() => {
  fetchRank()
  startTimer()
  document.addEventListener('visibilitychange', handleVisibility)
})

onBeforeUnmount(() => {
  stopTimer()
  document.removeEventListener('visibilitychange', handleVisibility)
})
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.page-header__title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.rank-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.rank-toolbar__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
}

.rank-toolbar__live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-color-success);
  font-weight: 500;
}

.rank-toolbar__live.is-paused {
  color: var(--qwoj-text-tertiary);
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  animation: live-pulse 1.4s ease-in-out infinite;
}

.rank-toolbar__live.is-paused .live-dot {
  animation: none;
}

@keyframes live-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.35;
    transform: scale(0.7);
  }
}

.rank-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rank-problem-link {
  color: var(--qwoj-primary);
  font-weight: 600;
  text-decoration: none;
}

.rank-problem-link:hover {
  text-decoration: underline;
}

.rank-problem {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.3;
}

.rank-problem__points {
  color: var(--qwoj-text-tertiary);
  font-size: 11px;
  font-weight: 400;
}

.rank-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.25;
  padding: 2px 0;
}

.rank-cell__score {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.rank-cell__time {
  font-size: 11px;
  color: var(--qwoj-text-tertiary);
  font-variant-numeric: tabular-nums;
}

.rank-cell.is-full .rank-cell__score {
  color: var(--el-color-success);
}

.rank-cell.is-partial .rank-cell__score {
  color: var(--el-color-warning);
}

.rank-cell.is-zero .rank-cell__score {
  color: var(--el-color-danger);
}

.rank-cell.is-empty .rank-cell__score,
.rank-cell.is-empty .rank-cell__time {
  color: var(--qwoj-text-tertiary);
}

.rank-total {
  font-size: 15px;
  color: var(--qwoj-primary);
  font-variant-numeric: tabular-nums;
}

.rank-top {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  font-weight: 600;
  color: #fff;
}

.rank-top--1 {
  background: #e6a23c;
}
.rank-top--2 {
  background: #8a919f;
}
.rank-top--3 {
  background: #b7791f;
}

.rank-nickname {
  font-weight: 500;
}

:deep(.row-top--1) {
  background: rgba(230, 162, 60, 0.08);
}
:deep(.row-top--2) {
  background: rgba(138, 145, 159, 0.08);
}
:deep(.row-top--3) {
  background: rgba(183, 121, 31, 0.08);
}
</style>
