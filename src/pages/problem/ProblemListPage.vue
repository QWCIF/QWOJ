<template>
  <div class="page-container">
    <div class="page-header">
      <h2 class="page-title">题目列表</h2>
      <div class="page-header__tools">
        <el-input
          v-model="keyword"
          placeholder="搜索题目 / 标签"
          clearable
          class="search-input"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>
    </div>

    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon class="load-error" />

    <div class="qwoj-card">
      <el-table
        v-loading="loading"
        :data="problems"
        class="problem-table"
        :row-class-name="rowClassName"
        @row-click="goDetail"
      >
        <el-table-column prop="id" label="题号" width="90" />
        <el-table-column label="题目" min-width="200">
          <template #default="{ row }">
            <span class="problem-title">{{ row.title }}</span>
          </template>
        </el-table-column>
        <el-table-column label="难度" width="110">
          <template #default="{ row }">
            <DifficultyTag :difficulty="row.difficulty" />
          </template>
        </el-table-column>
        <el-table-column label="标签" min-width="180">
          <template #default="{ row }">
            <el-tag
              v-for="t in row.tags.slice(0, 3)"
              :key="t"
              size="small"
              effect="plain"
              class="tag-gap"
            >
              {{ t }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="通过率" width="100">
          <template #default="{ row }">{{ formatPercent(row.passRate) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <span v-if="row.myStatus === 'accepted'" class="my-status is-accepted">已通过</span>
            <span v-else-if="row.myStatus === 'attempted'" class="my-status is-attempted">尝试中</span>
            <span v-else class="my-status">未提交</span>
          </template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !problems.length && !error" description="暂无符合条件的题目" />

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchProblems"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getRepositoryProblems } from '@/api'
import DifficultyTag from '@/components/DifficultyTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatPercent } from '@/utils/format'
import type { Problem } from '@/types'

const router = useRouter()
const loading = ref(false)
const error = ref('')
const problems = ref<Problem[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)
const keyword = ref('')

async function fetchProblems() {
  loading.value = true
  error.value = ''
  try {
    const data = await getRepositoryProblems({ page: page.value, pageSize, keyword: keyword.value })
    problems.value = data.items
    total.value = data.total
  } catch (e) {
    error.value = e instanceof Error ? e.message : '题目列表加载失败'
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  void fetchProblems()
}

function goDetail(row: Problem) {
  router.push(`/problems/${row.id}`)
}

function rowClassName({ row }: { row: Problem }) {
  return row.myStatus === 'accepted' ? 'row-accepted' : ''
}

onMounted(fetchProblems)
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

.page-header__tools {
  display: flex;
  gap: 8px;
}

.search-input {
  width: 240px;
}

.load-error {
  margin-bottom: 16px;
}

.problem-table {
  cursor: pointer;
}

.problem-title {
  font-weight: 500;
}

.tag-gap {
  margin-right: 6px;
}

.my-status {
  font-size: 13px;
  color: var(--qwoj-text-tertiary);
}

.my-status.is-accepted {
  color: var(--qwoj-accepted);
}

.my-status.is-attempted {
  color: var(--qwoj-warning);
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }
  .search-input {
    width: 100%;
  }
}
</style>
