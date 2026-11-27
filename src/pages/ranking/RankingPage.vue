<template>
  <div class="page-container">
    <h2 class="page-title">排行榜</h2>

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
            <span class="rank-username">{{ row.username }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="solvedCount" label="已解决" width="100" />
        <el-table-column prop="acceptedCount" label="通过次数" width="100" />
        <el-table-column prop="submittedCount" label="提交次数" width="100" />
        <el-table-column prop="totalScore" label="总分" width="100" />
        <el-table-column prop="penalty" label="罚时" width="100">
          <template #default="{ row }">{{ row.penalty ?? '-' }}</template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !rankings.length" description="暂无排行数据" />

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchRankings"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getRankings } from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import type { RankingItem } from '@/types'

const loading = ref(false)
const rankings = ref<RankingItem[]>([])
const page = ref(1)
const pageSize = 20
const total = ref(0)

async function fetchRankings() {
  loading.value = true
  try {
    const data = await getRankings({ page: page.value, pageSize })
    rankings.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function rankClass(rank: number): string {
  if (rank <= 3) return `rank-top rank-top--${rank}`
  return ''
}

function rowClassName({ row }: { row: RankingItem }) {
  return row.rank <= 3 ? `row-top row-top--${row.rank}` : ''
}

onMounted(fetchRankings)
</script>

<style scoped>
.page-title {
  margin: 0 0 16px;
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
  margin-right: 8px;
}

.rank-username {
  color: var(--qwoj-text-tertiary);
  font-size: 12px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
