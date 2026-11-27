<template>
  <div class="qwoj-card">
    <h2 class="page-title">用户管理</h2>
    <p class="text-tertiary">用户信息查看、角色管理与账号状态控制</p>
    <EmptyState description="用户管理将在阶段 6 完成完整实现" />
  </div>
</template>

<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
</script>

<style scoped>
.page-title {
  margin: 0 0 var(--qwoj-space-2);
  font-size: var(--qwoj-font-size-title);
  font-weight: 600;
}
</style>
