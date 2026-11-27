<template>
  <div class="page-container">
    <div v-if="loading" class="qwoj-card">
      <PageLoading :rows="6" />
    </div>

    <ErrorState v-else-if="error" :description="error" @retry="fetchSubmission" />

    <template v-else-if="submission">
      <div class="qwoj-card submission-header">
        <div class="submission-header__top">
          <h1 class="submission-header__title">提交 #{{ submission.id }}</h1>
          <StatusTag :status="submission.status" />
        </div>
        <div class="submission-header__meta">
          <span>题目：<RouterLink :to="`/problems/${submission.problemId}`">{{ submission.problemTitle }}</RouterLink></span>
          <span>用户：{{ submission.username }}</span>
          <span>语言：{{ LANGUAGE_LABELS[submission.language] }}</span>
          <span>提交时间：{{ formatDateTime(submission.createdAt) }}</span>
        </div>
        <el-button type="primary" :loading="resultLoading" @click="fetchResultFile">
          获取结果文件
        </el-button>
      </div>

      <div v-if="judgeResult" class="qwoj-card result-card">
        <SubmissionResult :result="judgeResult" />
      </div>

      <div v-else-if="fileResult" class="qwoj-card result-card">
        <p>结果文件：<span class="code-font">{{ fileResult.fileName }}</span></p>
        <el-button type="primary" @click="downloadResult">下载结果文件</el-button>
      </div>

      <el-alert
        v-if="resultError"
        class="result-alert"
        :title="resultError"
        type="error"
        :closable="false"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { getSubmission } from '@/api'
import { useResultFile } from '@/composables/useResultFile'
import StatusTag from '@/components/StatusTag.vue'
import SubmissionResult from '@/components/SubmissionResult.vue'
import PageLoading from '@/components/PageLoading.vue'
import ErrorState from '@/components/ErrorState.vue'
import { formatDateTime } from '@/utils/format'
import { LANGUAGE_LABELS, type Submission } from '@/types'

const route = useRoute()
const submissionId = Number(route.params.id)

const loading = ref(false)
const error = ref('')
const submission = ref<Submission | null>(null)

const {
  loading: resultLoading,
  judgeResult,
  fileResult,
  error: resultError,
  fetchResult,
  download,
} = useResultFile()

async function fetchSubmission() {
  loading.value = true
  error.value = ''
  try {
    submission.value = await getSubmission(submissionId)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '提交记录加载失败'
  } finally {
    loading.value = false
  }
}

async function fetchResultFile() {
  if (!submission.value) return
  await fetchResult(submission.value.id)
}

function downloadResult() {
  download()
}

onMounted(fetchSubmission)
</script>

<style scoped>
.submission-header__top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.submission-header__title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.submission-header__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  color: var(--qwoj-text-secondary);
  font-size: 13px;
  margin: 12px 0 16px;
}

.result-card {
  margin-top: 16px;
}

.result-alert {
  margin-top: 16px;
}
</style>
