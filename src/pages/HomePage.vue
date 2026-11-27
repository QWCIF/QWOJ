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
import { getAnnouncements, getContests, getProblems, getRankings } from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import { formatDateTime } from '@/utils/format'
import type { Announcement, Contest } from '@/types'

const router = useRouter()
const announcements = ref<Announcement[]>([])
const contests = ref<Contest[]>([])
const stats = ref([
  { label: '题目总数', value: 0 },
  { label: '比赛场次', value: 0 },
  { label: '注册用户', value: 0 },
  { label: '提交总数', value: 0 },
])

onMounted(async () => {
  const [ann, contestPage, problemPage, rankPage] = await Promise.all([
    getAnnouncements(),
    getContests({ page: 1, pageSize: 4 }),
    getProblems({ page: 1, pageSize: 1 }),
    getRankings({ page: 1, pageSize: 1 }),
  ])
  announcements.value = ann.slice(0, 3)
  contests.value = contestPage.items.slice(0, 4)
  stats.value = [
    { label: '题目总数', value: problemPage.total },
    { label: '比赛场次', value: contestPage.total },
    { label: '注册用户', value: rankPage.total },
    { label: '提交总数', value: 3400 },
  ]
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
