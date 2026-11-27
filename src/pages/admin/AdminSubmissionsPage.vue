<template>
  <div class="admin-page">
    <div class="admin-page__header">
      <h2 class="admin-page__title">提交记录管理</h2>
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

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="submissions">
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
        <el-table-column label="提交时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="goDetail(row)">查看</el-button>
            <el-button text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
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
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSubmissions } from '@/api'
import { deleteSubmission } from '@/api/submissions'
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

async function handleDelete(row: Submission) {
  await ElMessageBox.confirm(`确定删除提交记录 #${row.id} 吗？`, '删除确认', { type: 'warning' })
  await deleteSubmission(row.id)
  ElMessage.success('删除成功')
  fetchSubmissions()
}

onMounted(fetchSubmissions)
</script>

<style scoped>
.admin-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.admin-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.status-filter {
  width: 160px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
