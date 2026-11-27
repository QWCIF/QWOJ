<template>
  <div class="page-container">
    <div class="qwoj-card profile-header">
      <el-avatar :size="56" class="profile-avatar">{{ avatarText }}</el-avatar>
      <div class="profile-header__info">
        <h1 class="profile-header__name">{{ user?.nickname ?? user?.username }}</h1>
        <p class="profile-header__meta">
          @{{ user?.username }} · {{ roleLabel }}
        </p>
      </div>
    </div>

    <div class="qwoj-card profile-submissions">
      <h2 class="block-title">我的提交</h2>
      <el-table v-loading="loading" :data="submissions" @row-click="goDetail">
        <el-table-column prop="id" label="编号" width="90" />
        <el-table-column prop="problemTitle" label="题目" min-width="180" />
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
      </el-table>

      <EmptyState v-if="!loading && !submissions.length" description="暂无提交记录" />

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="fetchMySubmissions"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSubmissions } from '@/api'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import { formatDateTime } from '@/utils/format'
import { LANGUAGE_LABELS, type Language, type Submission } from '@/types'

const router = useRouter()
const authStore = useAuthStore()

const loading = ref(false)
const submissions = ref<Submission[]>([])
const page = ref(1)
const pageSize = 10
const total = ref(0)

const user = computed(() => authStore.user)

function languageLabel(lang: unknown): string {
  return LANGUAGE_LABELS[lang as Language] ?? String(lang)
}

const avatarText = computed(() => {
  const name = user.value?.nickname || user.value?.username || 'U'
  return String(name).charAt(0).toUpperCase()
})

const roleLabel = computed(() => {
  switch (user.value?.role) {
    case 'admin':
      return '教师/管理员'
    case 'student':
      return '学生'
    default:
      return '访客'
  }
})

async function fetchMySubmissions() {
  if (!user.value) return
  loading.value = true
  try {
    const data = await getSubmissions({
      page: page.value,
      pageSize,
      username: user.value.username,
    })
    submissions.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function goDetail(row: Submission) {
  router.push(`/submissions/${row.id}`)
}

onMounted(fetchMySubmissions)
</script>

<style scoped>
.profile-header {
  display: flex;
  align-items: center;
  gap: 16px;
}

.profile-avatar {
  background: var(--qwoj-primary);
  color: #fff;
  font-weight: 600;
  font-size: 22px;
}

.profile-header__name {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.profile-header__meta {
  margin: 4px 0 0;
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
}

.profile-submissions {
  margin-top: 16px;
}

.block-title {
  font-size: 17px;
  font-weight: 600;
  margin: 0 0 16px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
