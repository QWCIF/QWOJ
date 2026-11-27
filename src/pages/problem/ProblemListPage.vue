<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">题目列表</h2>
      <p class="text-tertiary">支持按题号、难度、标签搜索与筛选</p>
      <EmptyState description="题目列表将在阶段 4 完成完整实现" />
    </div>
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
