import { ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * 全局 UI 状态：侧边栏折叠、移动端菜单
 */
export const useAppStore = defineStore('app', () => {
  const sidebarCollapsed = ref(false)
  const mobileMenuOpen = ref(false)

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function toggleMobileMenu(): void {
    mobileMenuOpen.value = !mobileMenuOpen.value
  }

  function closeMobileMenu(): void {
    mobileMenuOpen.value = false
  }

  return {
    sidebarCollapsed,
    mobileMenuOpen,
    toggleSidebar,
    toggleMobileMenu,
    closeMobileMenu,
  }
})
