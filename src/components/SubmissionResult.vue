<template>
  <div v-if="result" class="submission-result">
    <div class="submission-result__header">
      <StatusTag :status="result.status" />
      <span class="submission-result__score">{{ result.score }} 分</span>
    </div>

    <div class="submission-result__meta">
      <div class="submission-result__meta-item">
        <span class="submission-result__meta-label">耗时</span>
        <span class="code-font">{{ result.timeUsed ?? 0 }} ms</span>
      </div>
      <div class="submission-result__meta-item">
        <span class="submission-result__meta-label">内存</span>
        <span class="code-font">{{ formatMemory(result.memoryUsed) }}</span>
      </div>
    </div>

    <div v-if="result.message" class="submission-result__message">
      {{ result.message }}
    </div>

    <div v-if="result.compileOutput" class="submission-result__compile">
      <div class="submission-result__compile-title">编译信息</div>
      <pre class="code-font">{{ result.compileOutput }}</pre>
    </div>

    <div v-if="result.cases?.length" class="submission-result__cases">
      <div class="submission-result__cases-title">评测点</div>
      <el-table :data="result.cases" size="small" border>
        <el-table-column prop="name" label="测试点" min-width="100" />
        <el-table-column label="结果" min-width="110">
          <template #default="{ row }">
            <StatusTag :status="row.status" />
          </template>
        </el-table-column>
        <el-table-column label="耗时" min-width="90">
          <template #default="{ row }">
            <span class="code-font">{{ row.timeUsed }} ms</span>
          </template>
        </el-table-column>
        <el-table-column label="内存" min-width="90">
          <template #default="{ row }">
            <span class="code-font">{{ formatMemory(row.memoryUsed) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="score" label="得分" min-width="70" />
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import StatusTag from '@/components/StatusTag.vue'
import type { JudgeResult } from '@/types'

defineProps<{ result: JudgeResult | null }>()

/** KB 换算后的 MB 可能有很多位小数，统一保留两位 */
function formatMemory(value?: number | null): string {
  const mb = Number(value ?? 0)
  if (!Number.isFinite(mb)) return '0 MB'
  return `${Math.round(mb * 100) / 100} MB`
}
</script>

<style scoped>
.submission-result__header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.submission-result__score {
  font-size: 22px;
  font-weight: 600;
  color: var(--qwoj-text-primary);
}

.submission-result__meta {
  display: flex;
  gap: 32px;
  padding: 12px 16px;
  background: #f7f8fa;
  border-radius: 6px;
  margin-bottom: 12px;
}

.submission-result__meta-item {
  display: flex;
  gap: 8px;
  align-items: center;
}

.submission-result__meta-label {
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
}

.submission-result__message {
  padding: 10px 14px;
  background: var(--qwoj-primary-light-bg);
  border-radius: 6px;
  color: var(--qwoj-text-secondary);
  margin-bottom: 12px;
}

.submission-result__compile {
  margin-bottom: 12px;
}

.submission-result__compile-title,
.submission-result__cases-title {
  font-weight: 600;
  margin-bottom: 8px;
}

.submission-result__compile pre {
  background: #1f2329;
  color: #e5e7eb;
  padding: 12px 14px;
  border-radius: 6px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.6;
  max-height: 260px;
}
</style>
