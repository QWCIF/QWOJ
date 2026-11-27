<template>
  <div class="page-container">
    <div class="page-header">
      <h2 class="page-title">比赛排行榜</h2>
      <el-button text @click="router.push(`/contests/${contestId}`)">← 返回比赛详情</el-button>
    </div>

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="rankings" :row-class-name="rowClassName">
        <el-table-column label="排名" width="90">
          <template #default="{ row }">
            <span :class="rankClass(row.rank)">{{ row.rank }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="nickname" label="用户" min-width="140">
          <template #default="{ row }">
            <span class="rank-nickname">{{ row.nickname }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="solvedCount" label="已解决" width="110" />
        <el-table-column prop="totalScore" label="总分" width="110" />
        <el-table-column prop="penalty" label="罚时" width="110">
          <template #default="{ row }">{{ row.penalty ?? '-' }}</template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !rankings.length" description="暂无排行数据" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getContestRank } from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import type { RankingItem } from '@/types'

const route = useRoute()
const router = useRouter()
const contestId = Number(route.params.id)

const loading = ref(false)
const rankings = ref<RankingItem[]>([])

async function fetchRankings() {
  loading.value = true
  try {
    const data = await getContestRank(contestId, { page: 1, pageSize: 50 })
    rankings.value = data.items
  } finally {
    loading.value = false
  }
}

function rankClass(rank: number): string {
  return rank <= 3 ? `rank-top rank-top--${rank}` : ''
}

function rowClassName({ row }: { row: RankingItem }) {
  return row.rank <= 3 ? `row-top row-top--${row.rank}` : ''
}

onMounted(fetchRankings)
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.rank-top {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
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
</style>
