<template>
  <div class="page-loading">
    <el-skeleton :rows="rows" animated />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    rows?: number
  }>(),
  {
    rows: 6,
  },
)
</script>

<style scoped>
.page-loading {
  padding: var(--qwoj-space-6) 0;
}
</style>
