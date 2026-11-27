<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">提交记录</h2>
      <p class="text-tertiary">展示提交时间、题目、语言、状态、耗时与内存</p>
      <EmptyState description="提交记录将在阶段 5 完成完整实现" />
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
