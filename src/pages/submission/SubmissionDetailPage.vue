<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">提交详情</h2>
      <p class="text-tertiary">展示评测状态、得分、耗时内存与结果文件下载</p>
      <EmptyState description="提交详情与结果文件将在阶段 3、5 完成完整实现" />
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
