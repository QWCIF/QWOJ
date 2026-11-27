<template>
  <el-tag :type="tagType" size="small" effect="light">{{ label }}</el-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ContestStatus } from '@/types'

const props = defineProps<{ status: ContestStatus }>()

const label = computed(() => {
  switch (props.status) {
    case 'upcoming':
      return '即将开始'
    case 'running':
      return '进行中'
    case 'ended':
      return '已结束'
    default:
      return props.status
  }
})

const tagType = computed(() => {
  switch (props.status) {
    case 'running':
      return 'success'
    case 'upcoming':
      return 'warning'
    case 'ended':
      return 'info'
    default:
      return 'info'
  }
})
</script>
