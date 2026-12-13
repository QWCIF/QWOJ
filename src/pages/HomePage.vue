<template>
  <div class="home-page">
    <!-- Hero -->
    <section class="home-hero">
      <div class="page-container home-hero__inner">
        <div class="home-hero__text">
          <h1 class="home-hero__title">QWOJ 在线评测平台</h1>
          <p class="home-hero__subtitle">校内编程比赛与日常训练的一站式平台，支持 C++14 与 Python 3</p>
          <div class="home-hero__actions">
            <el-button type="primary" size="large" @click="router.push('/problems')">开始刷题</el-button>
            <el-button size="large" plain @click="router.push('/contests')">查看比赛</el-button>
          </div>
        </div>
        <div class="home-hero__decor" aria-hidden="true">Q</div>
      </div>
    </section>

    <!-- 数据统计 -->
    <section class="page-container">
      <div class="home-stats">
        <div v-for="s in stats" :key="s.label" class="home-stat qwoj-card">
          <div class="home-stat__value">{{ s.value }}</div>
          <div class="home-stat__label">{{ s.label }}</div>
        </div>
      </div>
    </section>

    <!-- 公告 + 近期比赛 -->
    <section class="page-container home-columns">
      <div class="qwoj-card home-panel">
        <h2 class="home-panel__title">公告</h2>
        <div v-if="announcements.length" class="home-announcements">
          <div v-for="a in announcements" :key="a.id" class="home-announcement">
            <el-tag v-if="a.pinned" size="small" type="warning" effect="light">置顶</el-tag>
            <div class="home-announcement__body">
              <div class="home-announcement__title">{{ a.title }}</div>
              <div class="home-announcement__time">{{ formatDateTime(a.createdAt) }}</div>
            </div>
          </div>
        </div>
        <EmptyState v-else description="暂无公告" />
      </div>

      <div class="qwoj-card home-panel">
        <h2 class="home-panel__title">近期比赛</h2>
        <div v-if="contests.length" class="home-contests">
          <div
            v-for="c in contests"
            :key="c.id"
            class="home-contest"
            @click="router.push(`/contests/${c.id}`)"
          >
            <div class="home-contest__main">
              <div class="home-contest__title">{{ c.title }}</div>
              <div class="home-contest__time">{{ formatDateTime(c.startTime) }}</div>
            </div>
            <ContestStatusTag :status="c.status" />
          </div>
        </div>
        <EmptyState v-else description="暂无比赛" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  getAnnouncements,
  getContests,
  getRankings,
  getRepositoryProblems,
  getStatsOverview,
} from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import { formatDateTime } from '@/utils/format'
import type { Announcement, Contest } from '@/types'

/** 指标值：接口不可用时显示占位符，而不是伪装成 0 */
type StatValue = number | string

interface HomeStat {
  label: string
  value: StatValue
}

const router = useRouter()
const announcements = ref<Announcement[]>([])
const contests = ref<Contest[]>([])
const contestTotal = ref<number | null>(null)
const stats = ref<HomeStat[]>([
  { label: '题目总数', value: '—' },
  { label: '比赛场次', value: '—' },
  { label: '注册用户', value: '—' },
  { label: '提交总数', value: '—' },
])

/**
 * 统计接口不可用时的兜底
 *
 * 关键点：不再用 /problems 取题目总数 —— 比赛锁生效时它会返回 403，
 * 而首页是公开页面，任何一个请求失败都不应让整页统计/公告/比赛全部空白。
 * 题库代理 /problem-source/problems 不受比赛锁影响，可安全作为题目数来源。
 */
async function loadFallbackStats(): Promise<void> {
  const [problemResult, rankResult] = await Promise.allSettled([
    getRepositoryProblems({ page: 1, pageSize: 1 }),
    getRankings({ page: 1, pageSize: 1 }),
  ])

  stats.value = [
    {
      label: '题目总数',
      value: problemResult.status === 'fulfilled' ? problemResult.value.total : '—',
    },
    { label: '比赛场次', value: contestTotal.value ?? '—' },
    {
      label: '注册用户',
      value: rankResult.status === 'fulfilled' ? rankResult.value.total : '—',
    },
    { label: '提交总数', value: '—' },
  ]
}

onMounted(async () => {
  // 公告、比赛、统计互不依赖：用 allSettled，单个接口失败不影响其余区块渲染
  const [annResult, contestResult, statsResult] = await Promise.allSettled([
    getAnnouncements(),
    getContests({ page: 1, pageSize: 4 }),
    getStatsOverview({ silent: true }),
  ])

  if (annResult.status === 'fulfilled') {
    announcements.value = annResult.value.slice(0, 3)
  }
  if (contestResult.status === 'fulfilled') {
    contests.value = contestResult.value.items.slice(0, 4)
    contestTotal.value = contestResult.value.total
  }

  if (statsResult.status === 'fulfilled' && statsResult.value) {
    const overview = statsResult.value
    stats.value = [
      { label: '题目总数', value: overview.problemTotal ?? '—' },
      { label: '比赛场次', value: overview.contestTotal ?? '—' },
      { label: '注册用户', value: overview.userTotal ?? '—' },
      { label: '提交总数', value: overview.submissionTotal ?? '—' },
    ]
    return
  }

  await loadFallbackStats()
})
</script>

<style scoped>
.home-hero {
  background: var(--qwoj-primary-light-bg);
  border-bottom: 1px solid var(--qwoj-primary-border);
}

.home-hero__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 48px;
  padding-bottom: 48px;
}

.home-hero__title {
  font-size: 30px;
  font-weight: 600;
  margin: 0 0 8px;
  color: var(--qwoj-text-primary);
}

.home-hero__subtitle {
  color: var(--qwoj-text-secondary);
  margin: 0 0 20px;
}

.home-hero__actions {
  display: flex;
  gap: 12px;
}

.home-hero__decor {
  font-size: 120px;
  font-weight: 700;
  color: var(--qwoj-primary);
  opacity: 0.12;
  line-height: 1;
  user-select: none;
}

.home-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-top: -20px;
}

.home-stat {
  text-align: center;
  padding: 20px;
}

.home-stat__value {
  font-size: 28px;
  font-weight: 600;
  color: var(--qwoj-primary);
}

.home-stat__label {
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
  margin-top: 4px;
}

.home-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.home-panel__title {
  font-size: 17px;
  font-weight: 600;
  margin: 0 0 16px;
}

.home-announcement,
.home-contest {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--qwoj-divider);
}

.home-announcement:last-child,
.home-contest:last-child {
  border-bottom: none;
}

.home-announcement__body,
.home-contest__main {
  flex: 1;
  min-width: 0;
}

.home-announcement__title,
.home-contest__title {
  font-weight: 500;
  color: var(--qwoj-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-contest {
  cursor: pointer;
  border-radius: 6px;
  padding: 10px;
  transition: background var(--qwoj-transition-fast) ease;
}

.home-contest:hover {
  background: var(--qwoj-primary-light-bg);
}

.home-announcement__time,
.home-contest__time {
  font-size: 12px;
  color: var(--qwoj-text-tertiary);
  margin-top: 2px;
}

@media (max-width: 768px) {
  .home-hero__decor {
    display: none;
  }
  .home-stats {
    grid-template-columns: repeat(2, 1fr);
  }
  .home-columns {
    grid-template-columns: 1fr;
  }
}
</style>
