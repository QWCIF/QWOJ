<template>
  <el-container class="admin-layout">
    <el-aside :width="appStore.sidebarCollapsed ? '64px' : '220px'" class="admin-layout__aside">
      <div class="admin-layout__logo">
        <span class="admin-layout__logo-mark">Q</span>
        <span v-if="!appStore.sidebarCollapsed" class="admin-layout__logo-text">QWOJ 管理后台</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="appStore.sidebarCollapsed"
        :collapse-transition="false"
        router
        class="admin-layout__menu"
      >
        <el-menu-item index="/admin/problems">
          <el-icon><Document /></el-icon>
          <template #title>题目管理</template>
        </el-menu-item>
        <el-menu-item index="/admin/contests">
          <el-icon><Trophy /></el-icon>
          <template #title>比赛管理</template>
        </el-menu-item>
        <el-menu-item index="/admin/announcements">
          <el-icon><Bell /></el-icon>
          <template #title>公告管理</template>
        </el-menu-item>
        <el-menu-item index="/admin/users">
          <el-icon><User /></el-icon>
          <template #title>用户管理</template>
        </el-menu-item>
        <el-menu-item index="/admin/submissions">
          <el-icon><List /></el-icon>
          <template #title>提交记录</template>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="admin-layout__header">
        <div class="admin-layout__header-left">
          <button
            class="admin-layout__collapse-btn"
            type="button"
            aria-label="折叠侧边栏"
            @click="appStore.toggleSidebar"
          >
            <el-icon :size="18">
              <Expand v-if="appStore.sidebarCollapsed" />
              <Fold v-else />
            </el-icon>
          </button>
          <span class="admin-layout__page-title">{{ route.meta.title ?? '管理后台' }}</span>
        </div>
        <div class="admin-layout__header-right">
          <RouterLink to="/" class="admin-layout__back-link">返回前台</RouterLink>
          <el-dropdown trigger="click" @command="handleCommand">
            <el-avatar :size="30" class="admin-layout__avatar">{{ avatarText }}</el-avatar>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人中心</el-dropdown-item>
                <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="admin-layout__main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const authStore = useAuthStore()

const activeMenu = computed(() => route.path)

const avatarText = computed(() => {
  const name = authStore.user?.nickname || authStore.user?.username || 'A'
  return String(name).charAt(0).toUpperCase()
})

function handleCommand(command: string): void {
  if (command === 'profile') {
    router.push('/profile')
  } else if (command === 'logout') {
    authStore.logout()
    ElMessage.success('已退出登录')
    router.push('/')
  }
}
</script>

<style scoped>
.admin-layout {
  min-height: 100vh;
}

.admin-layout__aside {
  background: #231a29;
  display: flex;
  flex-direction: column;
  transition: width var(--qwoj-transition-normal) ease;
  overflow-x: hidden;
}

.admin-layout__logo {
  height: 60px;
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-2);
  padding: 0 var(--qwoj-space-4);
  flex-shrink: 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.admin-layout__logo-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--qwoj-radius-md);
  background: var(--qwoj-primary);
  color: #fff;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex-shrink: 0;
}

.admin-layout__logo-text {
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
}

.admin-layout__menu {
  border-right: none;
  background: transparent;
  flex: 1;
  --el-menu-bg-color: transparent;
  --el-menu-text-color: #c9a3d1;
  --el-menu-active-color: #ffffff;
  --el-menu-hover-bg-color: rgba(102, 8, 116, 0.35);
}

.admin-layout__menu .el-menu-item.is-active {
  background: var(--qwoj-primary);
  color: #fff;
}

.admin-layout__header {
  height: 60px;
  background: var(--qwoj-card-bg);
  border-bottom: 1px solid var(--qwoj-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--qwoj-space-5);
}

.admin-layout__header-left {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-3);
}

.admin-layout__collapse-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--qwoj-text-secondary);
  padding: var(--qwoj-space-2);
  border-radius: var(--qwoj-radius-md);
  display: inline-flex;
  align-items: center;
  transition: background-color var(--qwoj-transition-fast) ease;
}

.admin-layout__collapse-btn:hover {
  background: var(--qwoj-primary-light-bg);
  color: var(--qwoj-primary);
}

.admin-layout__page-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--qwoj-text-primary);
}

.admin-layout__header-right {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-4);
}

.admin-layout__back-link {
  font-size: var(--qwoj-font-size-body);
  color: var(--qwoj-text-secondary);
}

.admin-layout__avatar {
  background: var(--qwoj-primary);
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}

.admin-layout__main {
  background: var(--qwoj-bg);
  padding: var(--qwoj-space-6);
}
</style>
