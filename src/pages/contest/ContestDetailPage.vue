<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">比赛详情</h2>
      <p class="text-tertiary">展示比赛信息、题目列表、倒计时与排行榜入口</p>
      <EmptyState description="比赛详情将在阶段 4 完成完整实现" />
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
