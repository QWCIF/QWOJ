<template>
  <div class="error-state">
    <el-result icon="error" :title="title" :sub-title="description">
      <template #extra>
        <el-button type="primary" @click="emit('retry')">重试</el-button>
        <slot />
      </template>
    </el-result>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    description?: string
  }>(),
  {
    title: '加载失败',
    description: '数据加载出错，请稍后重试',
  },
)

const emit = defineEmits<{ (e: 'retry'): void }>()
</script>

<style scoped>
.error-state {
  padding: var(--qwoj-space-8) 0;
}
</style>
