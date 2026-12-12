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
        <el-table-column label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="openParticipants(row)">参赛名单</el-button>
            <el-button
              text
              type="primary"
              :loading="exportingId === row.id"
              @click="handleExport(row)"
            >
              导出成绩
            </el-button>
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

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑比赛' : '新建比赛'"
      width="600px"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="比赛名称" prop="title">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="比赛简介">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="开始时间" prop="startTime">
          <el-date-picker
            v-model="form.startTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="结束时间" prop="endTime">
          <el-date-picker
            v-model="form.endTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="封榜时间">
          <el-date-picker
            v-model="form.freezeAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="可留空，表示不封榜"
            clearable
            style="width: 100%"
          />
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
              <span>{{ opt.label }}</span>
              <span class="format-option__hint">{{ opt.desc }}</span>
            </el-option>
          </el-select>
          <div class="format-hint">{{ currentFormatDesc }}</div>
        </el-form-item>
        <el-form-item label="支持语言">
          <el-checkbox-group v-model="form.languages">
            <el-checkbox
              v-for="(label, lang) in LANGUAGE_LABELS"
              :key="lang"
              :value="lang"
            >
              {{ label }}
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="题目">
          <el-select
            v-model="form.problemIds"
            multiple
            filterable
            style="width: 100%"
            placeholder="选择比赛题目"
          >
            <el-option
              v-for="p in allProblems"
              :key="p.id"
              :label="`#${p.id} ${p.title}`"
              :value="p.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="participantsVisible"
      :title="participantsTitle"
      width="780px"
      destroy-on-close
    >
      <div class="participants-toolbar">
        <el-select
          v-model="selectedUserIds"
          multiple
          filterable
          clearable
          collapse-tags
          placeholder="从用户列表选择要添加的参赛者"
          class="participants-select"
          :loading="usersLoading"
        >
          <el-option
            v-for="u in availableUsers"
            :key="u.id"
            :label="`${u.username}（${u.nickname}）`"
            :value="u.id"
          />
        </el-select>
        <el-button
          type="primary"
          :loading="adding"
          :disabled="!selectedUserIds.length"
          @click="handleAddParticipants"
        >
          添加
        </el-button>
      </div>

      <el-table v-loading="participantsLoading" :data="participants" max-height="420">
        <el-table-column prop="username" label="用户名" min-width="120" />
        <el-table-column prop="nickname" label="昵称" min-width="110" />
        <el-table-column label="姓名" min-width="100">
          <template #default="{ row }">{{ row.realName ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="学号" min-width="110">
          <template #default="{ row }">{{ row.studentNo ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="班级" min-width="110">
          <template #default="{ row }">{{ row.className ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button
              text
              type="danger"
              :loading="removingId === row.id"
              @click="handleRemoveParticipant(row)"
            >
              移除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <EmptyState
        v-if="!participantsLoading && !participants.length"
        description="暂无参赛者"
        :image-size="80"
      />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  addContestParticipants,
  createContest,
  deleteContest,
  exportContestScores,
  getApiErrorMessage,
  getContestParticipants,
  getContests,
  getProblems,
  getUsers,
  removeContestParticipant,
  updateContest,
} from '@/api'
import ContestFormatTag from '@/components/ContestFormatTag.vue'
import ContestStatusTag from '@/components/ContestStatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import {
  CONTEST_FORMAT_DESCRIPTIONS,
  CONTEST_FORMAT_LABELS,
  LANGUAGE_LABELS,
} from '@/types'
import type {
  Contest,
  ContestFormat,
  ContestUpsertPayload,
  Language,
  Problem,
  User,
} from '@/types'

/** 表单内时间统一保存为可被日期选择器识别的字符串，提交时再转 ISO */
type ContestForm = Omit<ContestUpsertPayload, 'languages' | 'freezeAt'> & {
  languages: Language[]
  freezeAt: string
}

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

const emptyForm = (): ContestForm => ({
  title: '',
  description: '',
  startTime: '',
  endTime: '',
  format: 'ioi',
  problemIds: [],
  languages: ['cpp14', 'python3'],
  freezeAt: '',
})

const form = reactive<ContestForm>(emptyForm())

const rules: FormRules = {
  title: [{ required: true, message: '请输入比赛名称', trigger: 'blur' }],
  startTime: [{ required: true, message: '请选择开始时间', trigger: 'change' }],
  endTime: [{ required: true, message: '请选择结束时间', trigger: 'change' }],
}

const formatOptions = (Object.keys(CONTEST_FORMAT_LABELS) as ContestFormat[]).map((value) => ({
  value,
  label: CONTEST_FORMAT_LABELS[value],
  desc: CONTEST_FORMAT_DESCRIPTIONS[value],
}))

const currentFormatDesc = computed(() => CONTEST_FORMAT_DESCRIPTIONS[form.format])

/* ===== 参赛名单 ===== */
const participantsVisible = ref(false)
const participantsLoading = ref(false)
const participants = ref<User[]>([])
const allUsers = ref<User[]>([])
const usersLoading = ref(false)
const selectedUserIds = ref<number[]>([])
const adding = ref(false)
const removingId = ref<number | null>(null)
const activeContest = ref<Contest | null>(null)
const exportingId = ref<number | null>(null)

const participantsTitle = computed(() =>
  activeContest.value ? `参赛名单 - ${activeContest.value.title}` : '参赛名单',
)

const availableUsers = computed(() => {
  const taken = new Set(participants.value.map((u) => u.id))
  return allUsers.value.filter((u) => !taken.has(u.id))
})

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
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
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
    languages: row.languages?.length ? [...row.languages] : ['cpp14', 'python3'],
    freezeAt: toLocalString(row.freezeAt ?? ''),
  })
  dialogVisible.value = true
}

async function handleSave() {
  await formRef.value?.validate().catch(() => Promise.reject())
  saving.value = true
  try {
    const payload: ContestUpsertPayload = {
      ...form,
      startTime: new Date(form.startTime).toISOString(),
      endTime: new Date(form.endTime).toISOString(),
      freezeAt: form.freezeAt ? new Date(form.freezeAt).toISOString() : null,
    }
    if (editingId.value) {
      await updateContest(editingId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await createContest(payload)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchContests()
  } catch {
    // 错误已由拦截器提示
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: Contest) {
  try {
    await ElMessageBox.confirm(`确定删除比赛「${row.title}」吗？`, '删除确认', {
      type: 'warning',
    })
  } catch {
    return
  }
  await deleteContest(row.id)
  ElMessage.success('删除成功')
  fetchContests()
}

async function handleExport(row: Contest) {
  exportingId.value = row.id
  try {
    await exportContestScores(row.id, row.title)
    ElMessage.success('成绩导出已开始')
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '成绩导出失败'))
  } finally {
    exportingId.value = null
  }
}

async function loadParticipants(contestId: number) {
  participantsLoading.value = true
  try {
    participants.value = await getContestParticipants(contestId)
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '参赛名单加载失败'))
  } finally {
    participantsLoading.value = false
  }
}

async function loadAllUsers() {
  usersLoading.value = true
  try {
    const data = await getUsers({ page: 1, pageSize: 100 })
    allUsers.value = data.items
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '用户列表加载失败'))
  } finally {
    usersLoading.value = false
  }
}

function openParticipants(row: Contest) {
  activeContest.value = row
  participants.value = []
  selectedUserIds.value = []
  participantsVisible.value = true
  void loadParticipants(row.id)
  void loadAllUsers()
}

async function handleAddParticipants() {
  const contest = activeContest.value
  if (!contest || !selectedUserIds.value.length) return
  adding.value = true
  try {
    const result = await addContestParticipants(contest.id, selectedUserIds.value)
    ElMessage.success(`已添加 ${result.added} 名参赛者`)
    selectedUserIds.value = []
    await loadParticipants(contest.id)
    fetchContests()
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '添加参赛者失败'))
  } finally {
    adding.value = false
  }
}

async function handleRemoveParticipant(user: User) {
  const contest = activeContest.value
  if (!contest) return
  try {
    await ElMessageBox.confirm(`确定将「${user.username}」移出参赛名单吗？`, '移除确认', {
      type: 'warning',
    })
  } catch {
    return
  }
  removingId.value = user.id
  try {
    await removeContestParticipant(contest.id, user.id)
    ElMessage.success('已移除')
    await loadParticipants(contest.id)
    fetchContests()
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '移除参赛者失败'))
  } finally {
    removingId.value = null
  }
}

onMounted(() => {
  fetchContests()
  loadAllProblems()
})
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

.format-hint {
  width: 100%;
  margin-top: 6px;
  color: var(--qwoj-text-tertiary);
  font-size: 12px;
  line-height: 1.4;
}

.format-option__hint {
  margin-left: 8px;
  color: var(--qwoj-text-tertiary);
  font-size: 12px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.participants-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.participants-select {
  flex: 1;
  min-width: 0;
}
</style>
