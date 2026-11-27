<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">题目详情</h2>
      <p class="text-tertiary">左侧题面 + 右侧 Monaco 编辑器与提交区</p>
      <EmptyState description="题目详情与代码编辑器将在阶段 4 完成完整实现" />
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
