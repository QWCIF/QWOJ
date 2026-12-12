<template>
  <div class="admin-page">
    <div class="admin-page__header">
      <h2 class="admin-page__title">题目管理</h2>
      <el-button type="primary" :loading="syncing" @click="handleSync">同步题库</el-button>
    </div>

    <el-alert
      class="source-tip"
      type="info"
      :closable="false"
      show-icon
      title="题库来源：QWCIF/qwoi-problems"
    >
      <template #default>
        题目由题库仓库统一维护，管理后台不提供新建 / 编辑 / 删除；题库变更后点击「同步题库」拉取最新数据。
      </template>
    </el-alert>

    <el-alert
      v-if="error"
      :title="error"
      type="error"
      :closable="false"
      show-icon
      class="load-error"
    />

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="problems" row-key="id">
        <el-table-column prop="id" label="题号" width="90" />
        <el-table-column prop="title" label="标题" min-width="220" />
        <el-table-column label="难度" width="110">
          <template #default="{ row }"><DifficultyTag :difficulty="row.difficulty" /></template>
        </el-table-column>
        <el-table-column label="语言" width="150">
          <template #default="{ row }">{{ languageText(row.languages) }}</template>
        </el-table-column>
        <el-table-column label="时间 / 内存限制" width="170">
          <template #default="{ row }">{{ row.timeLimit }} ms / {{ row.memoryLimit }} MB</template>
        </el-table-column>
        <el-table-column label="分值" width="80">
          <template #default="{ row }">{{ row.points ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="SPJ" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.checker" size="small" type="warning" effect="plain">SPJ</el-tag>
            <span v-else class="text-tertiary">-</span>
          </template>
        </el-table-column>
        <el-table-column label="通过率" width="100">
          <template #default="{ row }">{{ formatPercent(row.passRate) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="goDetail(row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !problems.length && !error" description="暂无题目，请先同步题库" />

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
import { ElMessage } from 'element-plus'
import { getApiErrorMessage, getProblems, syncProblems } from '@/api'
import DifficultyTag from '@/components/DifficultyTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatPercent } from '@/utils/format'
import { LANGUAGE_LABELS, type Language, type Problem } from '@/types'

const router = useRouter()
const loading = ref(false)
const syncing = ref(false)
const error = ref('')
const problems = ref<Problem[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)

async function fetchProblems() {
  loading.value = true
  error.value = ''
  try {
    const data = await getProblems({ page: page.value, pageSize })
    problems.value = data.items
    total.value = data.total
  } catch (e) {
    error.value = getApiErrorMessage(e, '题目列表加载失败')
  } finally {
    loading.value = false
  }
}

async function handleSync() {
  syncing.value = true
  try {
    const result = await syncProblems()
    ElMessage.success(
      `同步完成：新增 ${result.created} 题，更新 ${result.updated} 题，共 ${result.total} 题`,
    )
    await fetchProblems()
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '题库同步失败'))
  } finally {
    syncing.value = false
  }
}

function languageText(languages?: Language[]): string {
  if (!languages?.length) return '-'
  return languages.map((lang) => LANGUAGE_LABELS[lang] ?? lang).join(' / ')
}

function goDetail(row: Problem) {
  router.push(`/problems/${row.id}`)
}

onMounted(fetchProblems)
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

.source-tip {
  margin-bottom: 16px;
}

.load-error {
  margin-bottom: 16px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
