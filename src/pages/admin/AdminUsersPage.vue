<template>
  <div class="admin-page">
    <div class="admin-page__header">
      <h2 class="admin-page__title">用户管理</h2>
      <div class="admin-page__actions">
        <input
          ref="csvInputEl"
          type="file"
          accept=".csv"
          class="csv-input"
          hidden
          @change="onCsvChange"
        />
        <el-button :loading="importing" @click="triggerImport">导入 CSV</el-button>
        <el-button type="primary" @click="openCreate">新建用户</el-button>
      </div>
    </div>

    <div class="qwoj-card">
      <el-table v-loading="loading" :data="users">
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="username" label="用户名" min-width="140" />
        <el-table-column prop="nickname" label="昵称" min-width="140" />
        <el-table-column v-if="showProfileFields" label="姓名" min-width="100">
          <template #default="{ row }">{{ row.realName ?? '-' }}</template>
        </el-table-column>
        <el-table-column v-if="showProfileFields" label="学号" min-width="110">
          <template #default="{ row }">{{ row.studentNo ?? '-' }}</template>
        </el-table-column>
        <el-table-column v-if="showProfileFields" label="班级" min-width="110">
          <template #default="{ row }">{{ row.className ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="角色" width="120">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'warning' : 'info'" size="small" effect="light">
              {{ row.role === 'admin' ? '教师/管理员' : '学生' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="email" label="邮箱" min-width="180">
          <template #default="{ row }">{{ row.email ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="注册时间" width="170">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <EmptyState v-if="!loading && !users.length" description="暂无用户" />

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchUsers"
        />
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑用户' : '新建用户'" width="480px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="用户名" prop="username">
          <el-input v-model="form.username" :disabled="!!editingId" />
        </el-form-item>
        <el-form-item label="昵称" prop="nickname">
          <el-input v-model="form.nickname" />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-select v-model="form.role" style="width: 100%">
            <el-option label="学生" value="student" />
            <el-option label="教师/管理员" value="admin" />
          </el-select>
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="form.email" />
        </el-form-item>
        <el-form-item v-if="!editingId" label="密码" prop="password">
          <el-input v-model="form.password" type="password" show-password />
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
import { computed, h, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  createUser,
  deleteUser,
  getApiErrorMessage,
  getUsers,
  importUsers,
  updateUser,
} from '@/api'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import type { User, UserRole, UserUpsertPayload } from '@/types'

const loading = ref(false)
const users = ref<User[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)

const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()

const csvInputEl = ref<HTMLInputElement | null>(null)
const importing = ref(false)

/** 后端返回了姓名 / 学号 / 班级任一字段时才展示对应列 */
const showProfileFields = computed(() =>
  users.value.some((u) => u.realName || u.studentNo || u.className),
)

const form = reactive<UserUpsertPayload>({
  username: '',
  nickname: '',
  email: '',
  role: 'student',
  password: '',
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  nickname: [{ required: true, message: '请输入昵称', trigger: 'blur' }],
  role: [{ required: true, message: '请选择角色', trigger: 'change' }],
}

async function fetchUsers() {
  loading.value = true
  try {
    const data = await getUsers({ page: page.value, pageSize })
    users.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  Object.assign(form, { username: '', nickname: '', email: '', role: 'student' as UserRole, password: '' })
  dialogVisible.value = true
}

function openEdit(row: User) {
  editingId.value = row.id
  Object.assign(form, {
    username: row.username,
    nickname: row.nickname,
    email: row.email ?? '',
    role: row.role,
    password: '',
  })
  dialogVisible.value = true
}

async function handleSave() {
  await formRef.value?.validate().catch(() => Promise.reject())
  saving.value = true
  try {
    if (editingId.value) {
      await updateUser(editingId.value, { ...form })
      ElMessage.success('更新成功')
    } else {
      await createUser({ ...form })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchUsers()
  } catch {
    // 错误已由拦截器提示
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: User) {
  await ElMessageBox.confirm(`确定删除用户「${row.username}」吗？`, '删除确认', { type: 'warning' })
  await deleteUser(row.id)
  ElMessage.success('删除成功')
  fetchUsers()
}

/** 触发隐藏的 CSV 文件选择框 */
function triggerImport() {
  csvInputEl.value?.click()
}

function showImportErrors(errors: string[]) {
  const lines = errors.slice(0, 10)
  const content = h(
    'div',
    { style: 'max-height: 320px; overflow: auto; line-height: 1.8' },
    [
      ...lines.map((message, index) => h('div', `${index + 1}. ${message}`)),
      ...(errors.length > lines.length
        ? [h('div', { style: 'margin-top: 8px; color: #8a919f' }, `仅展示前 ${lines.length} 条，共 ${errors.length} 条`)]
        : []),
    ],
  )
  void ElMessageBox.alert(content, '导入错误明细', {
    type: 'warning',
    confirmButtonText: '知道了',
  }).catch(() => undefined)
}

async function onCsvChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  importing.value = true
  try {
    const result = await importUsers(file)
    ElMessage.success(`创建 ${result.created}，跳过 ${result.skipped}`)
    if (result.errors?.length) showImportErrors(result.errors)
    await fetchUsers()
  } catch (e) {
    ElMessage.error(getApiErrorMessage(e, '用户导入失败'))
  } finally {
    importing.value = false
  }
}

onMounted(fetchUsers)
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

.admin-page__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.csv-input {
  display: none;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
