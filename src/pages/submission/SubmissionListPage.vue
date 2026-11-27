<template>
  <div class="page-container">
    <div class="page-header">
      <h2 class="page-title">提交记录</h2>
      <div class="page-header__tools">
        <el-select
          v-model="statusFilter"
          placeholder="按状态筛选"
          clearable
          class="status-filter"
          @change="handleSearch"
        >
          <el-option
            v-for="(label, status) in JUDGE_STATUS_LABELS"
            :key="status"
            :label="label"
            :value="status"
          />
        </el-select>
      </div>
    </div>

    <div class="qwoj-card">
      <el-table
        v-loading="loading"
        :data="submissions"
        class="submission-table"
        @row-click="goDetail"
      >
        <el-table-column prop="id" label="编号" width="90" />
        <el-table-column prop="problemTitle" label="题目" min-width="180" />
        <el-table-column prop="username" label="用户" width="120" />
        <el-table-column label="语言" width="100">
          <template #default="{ row }">{{ languageLabel(row.language) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column prop="score" label="得分" width="80" />
        <el-table-column label="耗时" width="100">
          <template #default="{ row }">
            <span class="code-font">{{ row.timeUsed ?? '-' }} ms</span>
          </template>
        </el-table-column>
        <el-table-column label="内存" width="100">
          <template #default="{ row }">
            <span class="code-font">{{ row.memoryUsed ?? '-' }} MB</span>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !submissions.length" description="暂无提交记录" />

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchSubmissions"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSubmissions } from '@/api'
import StatusTag from '@/components/StatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import { JUDGE_STATUS_LABELS, LANGUAGE_LABELS, type JudgeStatus, type Language, type Submission } from '@/types'

const router = useRouter()
const loading = ref(false)
const submissions = ref<Submission[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)
const statusFilter = ref<JudgeStatus | ''>('')

function languageLabel(lang: unknown): string {
  return LANGUAGE_LABELS[lang as Language] ?? String(lang)
}

async function fetchSubmissions() {
  loading.value = true
  try {
    const data = await getSubmissions({
      page: page.value,
      pageSize,
      status: statusFilter.value || undefined,
    })
    submissions.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchSubmissions()
}

function goDetail(row: Submission) {
  router.push(`/submissions/${row.id}`)
}

onMounted(fetchSubmissions)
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

.status-filter {
  width: 160px;
}

.submission-table {
  cursor: pointer;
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
  .status-filter {
    width: 100%;
  }
}
</style>
