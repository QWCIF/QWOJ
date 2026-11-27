<template>
  <div class="admin-page">
    <div class="admin-page__header">
      <h2 class="admin-page__title">题目管理</h2>
      <el-button type="primary" @click="openCreate">新建题目</el-button>
    </div>

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="problems">
        <el-table-column prop="id" label="题号" width="90" />
        <el-table-column prop="title" label="题目" min-width="200" />
        <el-table-column label="难度" width="110">
          <template #default="{ row }"><DifficultyTag :difficulty="row.difficulty" /></template>
        </el-table-column>
        <el-table-column label="标签" min-width="160">
          <template #default="{ row }">
            <el-tag v-for="t in row.tags.slice(0, 3)" :key="t" size="small" effect="plain" class="tag-gap">
              {{ t }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="通过率" width="100">
          <template #default="{ row }">{{ formatPercent(row.passRate) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !problems.length" description="暂无题目" />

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

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑题目' : '新建题目'" width="780px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="标题" prop="title">
          <el-input v-model="form.title" placeholder="题目标题" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="难度">
              <el-select v-model="form.difficulty" style="width: 100%">
                <el-option v-for="(label, d) in DIFFICULTY_LABELS" :key="d" :label="label" :value="d" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="时限(ms)">
              <el-input-number v-model="form.timeLimit" :min="100" :step="100" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="内存(MB)">
              <el-input-number v-model="form.memoryLimit" :min="16" :step="16" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="标签">
          <el-select v-model="form.tags" multiple filterable allow-create default-first-option placeholder="输入后回车添加" style="width: 100%" />
        </el-form-item>
        <el-form-item label="支持语言">
          <el-select v-model="form.languages" multiple style="width: 100%">
            <el-option v-for="(label, lang) in LANGUAGE_LABELS" :key="lang" :label="label" :value="lang" />
          </el-select>
        </el-form-item>
        <el-form-item label="题目描述">
          <el-input v-model="form.description" type="textarea" :rows="4" placeholder="支持 Markdown 与 LaTeX" />
        </el-form-item>
        <el-form-item label="输入格式">
          <el-input v-model="form.inputFormat" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="输出格式">
          <el-input v-model="form.outputFormat" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="样例">
          <div class="samples">
            <div v-for="(sample, i) in form.samples" :key="i" class="samples__row">
              <el-input v-model="sample.input" type="textarea" :rows="2" placeholder="样例输入" />
              <el-input v-model="sample.output" type="textarea" :rows="2" placeholder="样例输出" />
              <el-button text type="danger" @click="removeSample(i)">删除</el-button>
            </div>
            <el-button size="small" @click="addSample">+ 添加样例</el-button>
          </div>
        </el-form-item>
        <el-form-item label="提示">
          <el-input v-model="form.hint" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="form.source" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { createProblem, deleteProblem, getProblems, updateProblem } from '@/api'
import DifficultyTag from '@/components/DifficultyTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatPercent } from '@/utils/format'
import {
  DIFFICULTY_LABELS,
  LANGUAGE_LABELS,
  type Language,
  type Problem,
  type ProblemDifficulty,
  type ProblemSample,
  type ProblemUpsertPayload,
} from '@/types'

const loading = ref(false)
const problems = ref<Problem[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)

const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()

const emptyForm = (): ProblemUpsertPayload => ({
  title: '',
  difficulty: 'entry',
  tags: [],
  timeLimit: 1000,
  memoryLimit: 128,
  description: '',
  inputFormat: '',
  outputFormat: '',
  samples: [],
  hint: '',
  source: '',
  languages: ['cpp14'],
})

const form = reactive<ProblemUpsertPayload>(emptyForm())

const rules: FormRules = {
  title: [{ required: true, message: '请输入题目标题', trigger: 'blur' }],
}

async function fetchProblems() {
  loading.value = true
  try {
    const data = await getProblems({ page: page.value, pageSize })
    problems.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  Object.assign(form, emptyForm())
  dialogVisible.value = true
}

function openEdit(row: Problem) {
  editingId.value = row.id
  Object.assign(form, {
    title: row.title,
    difficulty: row.difficulty,
    tags: [...row.tags],
    timeLimit: row.timeLimit,
    memoryLimit: row.memoryLimit,
    description: '',
    inputFormat: '',
    outputFormat: '',
    samples: [] as ProblemSample[],
    hint: '',
    source: '',
    languages: ['cpp14'] as Language[],
  })
  dialogVisible.value = true
  // 编辑时拉取完整详情填充
  import('@/api').then(({ getProblem }) => {
    getProblem(row.id).then((detail) => {
      if (editingId.value === row.id && dialogVisible.value) {
        Object.assign(form, {
          description: detail.description,
          inputFormat: detail.inputFormat,
          outputFormat: detail.outputFormat,
          samples: detail.samples.map((s) => ({ ...s })),
          hint: detail.hint ?? '',
          source: detail.source ?? '',
          languages: [...detail.languages],
        })
      }
    })
  })
}

function addSample() {
  form.samples.push({ input: '', output: '' })
}

function removeSample(index: number) {
  form.samples.splice(index, 1)
}

async function handleSave() {
  await formRef.value?.validate().catch(() => Promise.reject())
  saving.value = true
  try {
    if (editingId.value) {
      await updateProblem(editingId.value, { ...form })
      ElMessage.success('更新成功')
    } else {
      await createProblem({ ...form })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchProblems()
  } catch {
    // 错误已由拦截器提示
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: Problem) {
  await ElMessageBox.confirm(`确定删除题目「${row.title}」吗？`, '删除确认', { type: 'warning' })
  await deleteProblem(row.id)
  ElMessage.success('删除成功')
  fetchProblems()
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

.tag-gap {
  margin-right: 6px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.samples {
  width: 100%;
}

.samples__row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-bottom: 8px;
}
</style>
