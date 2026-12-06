<template>
  <div class="admin-page">
    <div class="admin-page__header">
      <h2 class="admin-page__title">比赛管理</h2>
      <el-button type="primary" @click="openCreate">新建比赛</el-button>
    </div>

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="contests">
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="title" label="比赛名称" min-width="200" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><ContestStatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="赛制" width="110">
          <template #default="{ row }"><ContestFormatTag :format="row.format" /></template>
        </el-table-column>
        <el-table-column label="开始时间" width="170">
          <template #default="{ row }">{{ formatDateTime(row.startTime) }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="170">
          <template #default="{ row }">{{ formatDateTime(row.endTime) }}</template>
        </el-table-column>
        <el-table-column prop="participantCount" label="参与人数" width="100" />
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-if="!loading && !contests.length" description="暂无比赛" />
      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchContests"
        />
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑比赛' : '新建比赛'" width="640px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="比赛名称" prop="title"><el-input v-model="form.title" /></el-form-item>
        <el-form-item label="比赛简介"><el-input v-model="form.description" type="textarea" :rows="3" /></el-form-item>
        <el-form-item label="开始时间" prop="startTime">
          <el-date-picker v-model="form.startTime" type="datetime" style="width: 100%" />
        </el-form-item>
        <el-form-item label="结束时间" prop="endTime">
          <el-date-picker v-model="form.endTime" type="datetime" style="width: 100%" />
        </el-form-item>
        <el-form-item label="赛制" prop="format">
          <el-select v-model="form.format" style="width: 100%">
            <el-option
              v-for="opt in formatOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
              :disabled="opt.value !== 'ioi'"
            >
              <span>{{ opt.label }}</span><span class="format-option__hint">{{ opt.desc }}</span>
            </el-option>
          </el-select>
          <div class="format-hint">{{ currentFormatDesc }}</div>
        </el-form-item>
        <el-form-item label="允许语言" prop="languages">
          <el-checkbox-group v-model="form.languages">
            <el-checkbox v-for="language in languageOptions" :key="language.value" :value="language.value">
              {{ language.label }}
            </el-checkbox>
          </el-checkbox-group>
          <div class="format-hint">未选择语言时，比赛提交将不做额外语言限制；实际可用语言仍受题目配置限制。</div>
        </el-form-item>
        <el-form-item label="封榜时间">
          <el-date-picker
            v-model="form.freezeAt"
            type="datetime"
            clearable
            placeholder="不封榜"
            style="width: 100%"
          />
          <div class="format-hint">封榜后至比赛结束前，排行榜隐藏封榜后的提交；结束后自动公开完整成绩。</div>
        </el-form-item>
        <el-form-item label="题目">
          <el-select v-model="form.problemIds" multiple filterable style="width: 100%" placeholder="选择比赛题目">
            <el-option v-for="p in allProblems" :key="p.id" :label="`#${p.id} ${p.title}`" :value="p.id" />
          </el-select>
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
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { createContest, deleteContest, getContests, getProblems, updateContest } from '@/api'
import ContestFormatTag from '@/components/ContestFormatTag.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import {
  CONTEST_FORMAT_DESCRIPTIONS,
  CONTEST_FORMAT_LABELS,
  LANGUAGE_LABELS,
  type Language,
} from '@/types'
import type { Contest, ContestFormat, ContestUpsertPayload, Problem } from '@/types'

const loading = ref(false)
const contests = ref<Contest[]>([])
const allProblems = ref<Problem[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)
const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()

const languageOptions = (Object.keys(LANGUAGE_LABELS) as Language[]).map((value) => ({
  value,
  label: LANGUAGE_LABELS[value],
}))
const emptyForm = (): ContestUpsertPayload => ({
  title: '',
  description: '',
  startTime: '',
  endTime: '',
  format: 'ioi',
  problemIds: [],
  languages: [],
  freezeAt: null,
})
const form = reactive<ContestUpsertPayload>(emptyForm())
const rules: FormRules = {
  title: [{ required: true, message: '请输入比赛名称', trigger: 'blur' }],
  startTime: [{ required: true, message: '请选择开始时间', trigger: 'change' }],
  endTime: [{ required: true, message: '请选择结束时间', trigger: 'change' }],
  languages: [{ type: 'array', message: '语言配置格式无效', trigger: 'change' }],
}
const formatOptions = (Object.keys(CONTEST_FORMAT_LABELS) as ContestFormat[]).map((value) => ({
  value,
  label: CONTEST_FORMAT_LABELS[value],
  desc: CONTEST_FORMAT_DESCRIPTIONS[value],
}))
const currentFormatDesc = computed(() => CONTEST_FORMAT_DESCRIPTIONS[form.format])

async function fetchContests() {
  loading.value = true
  try {
    const data = await getContests({ page: page.value, pageSize })
    contests.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

async function loadAllProblems() {
  const data = await getProblems({ page: 1, pageSize: 100 })
  allProblems.value = data.items
}

function toLocalString(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function toIso(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function openCreate() {
  editingId.value = null
  Object.assign(form, emptyForm())
  dialogVisible.value = true
}

function openEdit(row: Contest) {
  editingId.value = row.id
  Object.assign(form, {
    title: row.title,
    description: row.description,
    startTime: toLocalString(row.startTime),
    endTime: toLocalString(row.endTime),
    format: row.format,
    problemIds: [...row.problemIds],
    languages: [...(row.languages ?? [])],
    freezeAt: row.freezeAt ? toLocalString(row.freezeAt) : null,
  })
  dialogVisible.value = true
}

async function handleSave() {
  await formRef.value?.validate().catch(() => Promise.reject())
  const start = new Date(form.startTime).getTime()
  const end = new Date(form.endTime).getTime()
  const freeze = form.freezeAt ? new Date(form.freezeAt).getTime() : null
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    ElMessage.error('结束时间必须晚于开始时间')
    return
  }
  if (freeze !== null && (!Number.isFinite(freeze) || freeze < start || freeze >= end)) {
    ElMessage.error('封榜时间必须位于比赛开始与结束之间')
    return
  }
  saving.value = true
  try {
    const payload: ContestUpsertPayload = {
      ...form,
      startTime: new Date(start).toISOString(),
      endTime: new Date(end).toISOString(),
      freezeAt: freeze === null ? null : new Date(freeze).toISOString(),
      languages: [...new Set(form.languages)],
    }
    if (editingId.value) {
      await updateContest(editingId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await createContest(payload)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await fetchContests()
  } catch {
    // 错误已由拦截器提示
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: Contest) {
  await ElMessageBox.confirm(`确定删除比赛「${row.title}」吗？`, '删除确认', { type: 'warning' })
  await deleteContest(row.id)
  ElMessage.success('删除成功')
  await fetchContests()
}

onMounted(() => {
  fetchContests()
  loadAllProblems()
})
</script>

<style scoped>
.admin-page__header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.admin-page__title { margin: 0; font-size: 20px; font-weight: 600; }
.format-hint { width: 100%; margin-top: 6px; color: var(--qwoj-text-tertiary); font-size: 12px; line-height: 1.4; }
.format-option__hint { margin-left: 8px; color: var(--qwoj-text-tertiary); font-size: 12px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 16px; }
</style>
