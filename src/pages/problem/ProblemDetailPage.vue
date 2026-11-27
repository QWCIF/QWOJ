<template>
  <div class="page-container">
    <div v-if="loading" class="qwoj-card">
      <PageLoading :rows="8" />
    </div>

    <ErrorState v-else-if="error" :description="error" @retry="fetchProblem" />

    <div v-else-if="problem" class="problem-detail">
      <!-- 左侧题面 -->
      <article class="qwoj-card problem-statement">
        <h1 class="problem-statement__title">{{ problem.title }}</h1>
        <div class="problem-statement__meta">
          <DifficultyTag :difficulty="problem.difficulty" />
          <span class="problem-statement__limit">时间限制 {{ problem.timeLimit }} ms</span>
          <span class="problem-statement__limit">内存限制 {{ problem.memoryLimit }} MB</span>
        </div>

        <section class="problem-section">
          <h2 class="problem-section__title">题目描述</h2>
          <MarkdownRenderer :content="problem.description" />
        </section>

        <section class="problem-section">
          <h2 class="problem-section__title">输入格式</h2>
          <MarkdownRenderer :content="problem.inputFormat" />
        </section>

        <section class="problem-section">
          <h2 class="problem-section__title">输出格式</h2>
          <MarkdownRenderer :content="problem.outputFormat" />
        </section>

        <section v-for="(sample, i) in problem.samples" :key="i" class="problem-section">
          <h2 class="problem-section__title">样例 #{{ i + 1 }}</h2>
          <div class="sample-block">
            <div class="sample-block__label">输入</div>
            <pre class="code-font">{{ sample.input }}</pre>
          </div>
          <div class="sample-block">
            <div class="sample-block__label">输出</div>
            <pre class="code-font">{{ sample.output }}</pre>
          </div>
        </section>

        <section v-if="problem.hint" class="problem-section">
          <h2 class="problem-section__title">提示</h2>
          <MarkdownRenderer :content="problem.hint" />
        </section>

        <section v-if="problem.source" class="problem-section">
          <h2 class="problem-section__title">来源</h2>
          <p>{{ problem.source }}</p>
        </section>
      </article>

      <!-- 右侧编辑器 + 提交 -->
      <aside class="problem-editor">
        <div class="qwoj-card editor-panel">
          <div class="editor-panel__header">
            <el-select v-model="language" class="language-select">
              <el-option
                v-for="lang in problem.languages"
                :key="lang"
                :label="LANGUAGE_LABELS[lang]"
                :value="lang"
              />
            </el-select>
            <el-button
              type="primary"
              :loading="uploading"
              :disabled="!code.trim()"
              @click="handleSubmit"
            >
              提交评测
            </el-button>
          </div>
          <CodeEditor v-model="code" :language="language" class="code-editor" />
        </div>

        <!-- 提交进度与结果 -->
        <div
          v-if="submitting || polling || judgeResult || fileResult || resultError"
          class="qwoj-card result-panel"
        >
          <div v-if="submitting || polling" class="result-panel__pending">
            <div class="result-panel__pending-head">
              <StatusTag :status="polling ? 'judging' : 'pending'" />
              <el-button text type="primary" @click="cancelSubmit">取消</el-button>
            </div>
            <el-progress
              :percentage="uploading ? uploadProgress : resultProgress"
              :stroke-width="8"
            />
            <p class="result-panel__hint">评测进行中，请稍候…</p>
          </div>

          <SubmissionResult v-else-if="judgeResult" :result="judgeResult" />

          <div v-else-if="fileResult" class="result-panel__file">
            <p>评测结果文件：<span class="code-font">{{ fileResult.fileName }}</span></p>
            <el-button type="primary" @click="downloadResult">下载结果文件</el-button>
          </div>

          <el-alert v-if="resultError" :title="resultError" type="error" :closable="false" />
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProblem } from '@/api'
import { useSubmissionFlow } from '@/composables/useSubmissionFlow'
import CodeEditor from '@/components/CodeEditor.vue'
import MarkdownRenderer from '@/components/MarkdownRenderer.vue'
import DifficultyTag from '@/components/DifficultyTag.vue'
import StatusTag from '@/components/StatusTag.vue'
import SubmissionResult from '@/components/SubmissionResult.vue'
import PageLoading from '@/components/PageLoading.vue'
import ErrorState from '@/components/ErrorState.vue'
import { LANGUAGE_LABELS, type Language, type ProblemDetail } from '@/types'

const DEFAULT_CPP_CODE = `#include <iostream>
using namespace std;

int main() {
    // 在此编写你的代码
    return 0;
}
`

const DEFAULT_PYTHON_CODE = `import sys

def main():
    # 在此编写你的代码
    pass

if __name__ == '__main__':
    main()
`

const route = useRoute()
const flow = useSubmissionFlow()

// 解构为顶层 ref，模板中自动解包（嵌套 ref 在模板中不会自动解包，会触发 vue-tsc 类型错误）
const {
  uploading,
  uploadProgress,
  polling,
  resultProgress,
  judgeResult,
  fileResult,
  resultError,
  resultLoading,
  downloadResult,
  cancelUpload,
  cancelResult,
  submit,
} = flow

const loading = ref(false)
const error = ref('')
const problem = ref<ProblemDetail | null>(null)
const code = ref(DEFAULT_CPP_CODE)
const language = ref<Language>('cpp14')

const submitting = computed(() => uploading.value || resultLoading.value)

async function fetchProblem() {
  loading.value = true
  error.value = ''
  try {
    const id = Number(route.params.id)
    const data = await getProblem(id)
    problem.value = data
    if (data.languages.length) {
      language.value = data.languages.includes('cpp14') ? 'cpp14' : data.languages[0]
      code.value = language.value === 'python3' ? DEFAULT_PYTHON_CODE : DEFAULT_CPP_CODE
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '题目加载失败'
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  if (!problem.value) return
  if (!code.value.trim()) {
    ElMessage.warning('请先编写代码')
    return
  }
  const contestId = route.query.contestId ? Number(route.query.contestId) : undefined
  const submissionId = await submit({
    problemId: problem.value.id,
    contestId,
    language: language.value,
    code: code.value,
  })
  if (submissionId) {
    ElMessage.success(`提交成功，评测编号 #${submissionId}`)
  }
}

function cancelSubmit() {
  if (uploading.value) cancelUpload()
  else cancelResult()
}

onMounted(fetchProblem)
</script>

<style scoped>
.problem-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 16px;
  align-items: start;
}

.problem-statement {
  min-width: 0;
}

.problem-statement__title {
  margin: 0 0 12px;
  font-size: 22px;
  font-weight: 600;
}

.problem-statement__meta {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--qwoj-divider);
  margin-bottom: 8px;
}

.problem-statement__limit {
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
}

.problem-section {
  margin-top: 16px;
}

.problem-section__title {
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 8px;
}

.sample-block {
  margin-bottom: 8px;
}

.sample-block__label {
  font-size: 12px;
  color: var(--qwoj-text-tertiary);
  margin-bottom: 4px;
}

.sample-block pre {
  background: #f5f7fa;
  border: 1px solid var(--qwoj-divider);
  border-radius: 6px;
  padding: 10px 12px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.6;
  margin: 0;
}

.problem-editor {
  position: sticky;
  top: 76px;
}

.editor-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.language-select {
  width: 140px;
}

.code-editor {
  height: 420px;
}

.result-panel {
  margin-top: 16px;
}

.result-panel__pending-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.result-panel__hint {
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
  margin: 12px 0 0;
}

.result-panel__file p {
  margin: 0 0 12px;
}

@media (max-width: 1024px) {
  .problem-detail {
    grid-template-columns: 1fr;
  }
  .problem-editor {
    position: static;
  }
}

@media (max-width: 768px) {
  .code-editor {
    height: 320px;
  }
}
</style>
