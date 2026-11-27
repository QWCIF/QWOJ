<template>
  <el-tag :type="tagType" size="small" effect="plain">{{ label }}</el-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CONTEST_FORMAT_LABELS, type ContestFormat } from '@/types'

const props = defineProps<{ format: ContestFormat }>()

const label = computed(() => CONTEST_FORMAT_LABELS[props.format] ?? '未知赛制')

const tagType = computed(() => {
  switch (props.format) {
    case 'ioi':
      return 'warning'
    case 'acm':
      return 'danger'
    case 'oi':
      return 'info'
    default:
      return 'info'
  }
})
</script>
