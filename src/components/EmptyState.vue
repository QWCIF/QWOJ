<template>
  <div class="empty-state">
    <el-empty :description="description" :image-size="imageSize">
      <slot>
        <el-button v-if="actionText" type="primary" @click="emit('action')">
          {{ actionText }}
        </el-button>
      </slot>
    </el-empty>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    description?: string
    actionText?: string
    imageSize?: number
  }>(),
  {
    description: '暂无数据',
    actionText: '',
    imageSize: 120,
  },
)

const emit = defineEmits<{ (e: 'action'): void }>()
</script>

<style scoped>
.empty-state {
  padding: var(--qwoj-space-8) 0;
  text-align: center;
}
</style>
