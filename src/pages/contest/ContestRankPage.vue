<template>
  <div class="page-container">
    <div class="qwoj-card">
      <h2 class="page-title">比赛排行榜</h2>
      <p class="text-tertiary">展示比赛实时排名与成绩</p>
      <EmptyState description="比赛排行榜将在阶段 5 完成完整实现" />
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
