<template>
  <div class="page-container">
    <h2 class="page-title">比赛列表</h2>

    <div v-loading="loading" class="contest-grid">
      <div
        v-for="c in contests"
        :key="c.id"
        class="contest-card qwoj-card"
        @click="router.push(`/contests/${c.id}`)"
      >
        <div class="contest-card__header">
          <span class="contest-card__title">{{ c.title }}</span>
          <div class="contest-card__tags">
            <ContestFormatTag :format="c.format" />
            <ContestStatusTag :status="c.status" />
          </div>
        </div>
        <p class="contest-card__desc">{{ c.description }}</p>
        <div class="contest-card__meta">
          <span>开始 {{ formatDateTime(c.startTime) }}</span>
          <span>结束 {{ formatDateTime(c.endTime) }}</span>
          <span>{{ c.participantCount ?? 0 }} 人参与</span>
        </div>
      </div>
    </div>

    <EmptyState v-if="!loading && !contests.length" description="暂无比赛" />

    <div class="pagination">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        background
        @current-change="fetchContests"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getContests } from '@/api'
import ContestFormatTag from '@/components/ContestFormatTag.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import type { Contest } from '@/types'

const router = useRouter()
const loading = ref(false)
const contests = ref<Contest[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)

async function fetchContests() {
  loading.value = true
  try {
    const data = await getContests({ page: page.value, pageSize })
    contests.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

onMounted(fetchContests)
</script>

<style scoped>
.page-title {
  margin: 0 0 16px;
  font-size: 22px;
  font-weight: 600;
}

.contest-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  min-height: 120px;
}

.contest-card {
  cursor: pointer;
  transition: box-shadow var(--qwoj-transition-fast) ease, transform var(--qwoj-transition-fast) ease;
}

.contest-card:hover {
  box-shadow: var(--qwoj-shadow-md);
  transform: translateY(-2px);
}

.contest-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.contest-card__tags {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.contest-card__title {
  font-size: 16px;
  font-weight: 600;
}

.contest-card__desc {
  color: var(--qwoj-text-secondary);
  font-size: 13px;
  margin: 0 0 12px;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.contest-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  color: var(--qwoj-text-tertiary);
  font-size: 12px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (max-width: 768px) {
  .contest-grid {
    grid-template-columns: 1fr;
  }
}
</style>
