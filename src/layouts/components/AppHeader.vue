<template>
  <header class="app-header">
    <div class="app-header__inner">
      <RouterLink to="/" class="app-header__logo" aria-label="QWOJ 首页">
        <span class="app-header__logo-mark">Q</span>
        <span class="app-header__logo-text">QWOJ</span>
      </RouterLink>

      <nav class="app-header__nav" aria-label="主导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="app-header__link"
          :class="{ 'is-active': isActive(item.to) }"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="app-header__actions">
        <template v-if="authStore.isLoggedIn">
          <el-dropdown trigger="click" @command="handleCommand">
            <span class="app-header__user">
              <el-avatar :size="32" class="app-header__avatar">{{ avatarText }}</el-avatar>
              <span class="app-header__username">
                {{ authStore.user?.nickname ?? authStore.user?.username }}
              </span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">
                  <el-icon><User /></el-icon>个人中心
                </el-dropdown-item>
                <el-dropdown-item v-if="authStore.isAdmin" command="admin">
                  <el-icon><Setting /></el-icon>管理后台
                </el-dropdown-item>
                <el-dropdown-item divided command="logout">
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
        <template v-else>
          <RouterLink to="/login" class="app-header__login-link">
            <el-button text>登录</el-button>
          </RouterLink>
          <RouterLink to="/register">
            <el-button type="primary">注册</el-button>
          </RouterLink>
        </template>

        <button
          class="app-header__menu-btn"
          type="button"
          aria-label="打开菜单"
          @click="appStore.toggleMobileMenu"
        >
          <el-icon :size="22"><Menu /></el-icon>
        </button>
      </div>
    </div>

    <!-- 移动端抽屉菜单 -->
    <el-drawer
      v-model="appStore.mobileMenuOpen"
      direction="rtl"
      size="260px"
      :with-header="true"
      title="QWOJ"
      @closed="appStore.closeMobileMenu"
    >
      <nav class="app-header__mobile-nav" aria-label="移动端导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="app-header__mobile-link"
          @click="appStore.closeMobileMenu"
        >
          {{ item.label }}
        </RouterLink>
        <div class="app-header__mobile-divider" />
        <RouterLink to="/profile" class="app-header__mobile-link" @click="appStore.closeMobileMenu">
          个人中心
        </RouterLink>
        <RouterLink
          v-if="authStore.isAdmin"
          to="/admin/problems"
          class="app-header__mobile-link"
          @click="appStore.closeMobileMenu"
        >
          管理后台
        </RouterLink>
      </nav>
    </el-drawer>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const appStore = useAppStore()

const navItems = [
  { to: '/', label: '首页' },
  { to: '/contests', label: '比赛' },
  { to: '/problems', label: '题目' },
  { to: '/submissions', label: '提交' },
  { to: '/rankings', label: '排行榜' },
]

const avatarText = computed(() => {
  const name = authStore.user?.nickname || authStore.user?.username || 'U'
  return String(name).charAt(0).toUpperCase()
})

function isActive(to: string): boolean {
  if (to === '/') return route.path === '/'
  return route.path.startsWith(to)
}

function handleCommand(command: string): void {
  if (command === 'profile') {
    router.push('/profile')
  } else if (command === 'admin') {
    router.push('/admin/problems')
  } else if (command === 'logout') {
    authStore.logout()
    ElMessage.success('已退出登录')
    router.push('/')
  }
}
</script>

<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: 100;
  background: var(--qwoj-card-bg);
  border-bottom: 1px solid var(--qwoj-divider);
}

.app-header__inner {
  max-width: var(--qwoj-max-width);
  margin: 0 auto;
  padding: 0 var(--qwoj-space-6);
  height: 60px;
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-8);
}

.app-header__logo {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-2);
  text-decoration: none;
  flex-shrink: 0;
}

.app-header__logo:hover {
  text-decoration: none;
}

.app-header__logo-mark {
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
}

.app-header__logo-text {
  font-size: 20px;
  font-weight: 700;
  color: var(--qwoj-text-primary);
  letter-spacing: 0.5px;
}

.app-header__nav {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-2);
  flex: 1;
}

.app-header__link {
  padding: var(--qwoj-space-2) var(--qwoj-space-3);
  color: var(--qwoj-text-secondary);
  border-radius: var(--qwoj-radius-md);
  font-size: 15px;
  transition:
    color var(--qwoj-transition-fast) ease,
    background-color var(--qwoj-transition-fast) ease;
}

.app-header__link:hover {
  color: var(--qwoj-primary);
  text-decoration: none;
  background: var(--qwoj-primary-light-bg);
}

.app-header__link.is-active {
  color: var(--qwoj-primary);
  font-weight: 600;
  background: var(--qwoj-primary-light-bg);
}

.app-header__actions {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-3);
}

.app-header__login-link {
  text-decoration: none;
}

.app-header__user {
  display: flex;
  align-items: center;
  gap: var(--qwoj-space-2);
  cursor: pointer;
  padding: var(--qwoj-space-1);
  border-radius: var(--qwoj-radius-md);
  transition: background-color var(--qwoj-transition-fast) ease;
}

.app-header__user:hover {
  background: var(--qwoj-primary-light-bg);
}

.app-header__avatar {
  background: var(--qwoj-primary);
  color: #fff;
  font-weight: 600;
}

.app-header__username {
  font-size: var(--qwoj-font-size-body);
  color: var(--qwoj-text-primary);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-header__menu-btn {
  display: none;
  border: none;
  background: transparent;
  color: var(--qwoj-text-primary);
  cursor: pointer;
  padding: var(--qwoj-space-2);
  border-radius: var(--qwoj-radius-md);
}

.app-header__mobile-nav {
  display: flex;
  flex-direction: column;
  gap: var(--qwoj-space-2);
}

.app-header__mobile-link {
  padding: var(--qwoj-space-3);
  color: var(--qwoj-text-primary);
  border-radius: var(--qwoj-radius-md);
  font-size: 15px;
}

.app-header__mobile-link:hover {
  background: var(--qwoj-primary-light-bg);
  color: var(--qwoj-primary);
  text-decoration: none;
}

.app-header__mobile-divider {
  height: 1px;
  background: var(--qwoj-divider);
  margin: var(--qwoj-space-2) 0;
}

@media (max-width: 768px) {
  .app-header__inner {
    padding: 0 var(--qwoj-space-3);
    gap: var(--qwoj-space-3);
  }

  .app-header__nav {
    display: none;
  }

  .app-header__menu-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .app-header__username {
    display: none;
  }
}
</style>
