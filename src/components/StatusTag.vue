<template>
  <span class="status-tag" :style="{ color, backgroundColor }">
    <span v-if="isLoading" class="status-tag__dot" aria-hidden="true"></span>
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { JUDGE_STATUS_LABELS, type JudgeStatus } from '@/types'

const props = defineProps<{ status: JudgeStatus }>()

/** 状态 -> 前景色（语义色，不只用颜色区分，同时显示文字标签） */
const COLOR_MAP: Record<JudgeStatus, string> = {
  pending: '#3b82f6',
  judging: '#3b82f6',
  accepted: '#2e9e5b',
  wrong_answer: '#d93a3a',
  time_limit_exceeded: '#e67e22',
  memory_limit_exceeded: '#b7791f',
  runtime_error: '#8e44ad',
  compile_error: '#6b7280',
  system_error: '#111827',
}

const label = computed(() => JUDGE_STATUS_LABELS[props.status] ?? props.status)
const color = computed(() => COLOR_MAP[props.status] ?? '#6b7280')
const backgroundColor = computed(() => `${color.value}1a`)
const isLoading = computed(() => props.status === 'pending' || props.status === 'judging')
</script>

<style scoped>
.status-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: var(--qwoj-radius-sm);
  font-size: var(--qwoj-font-size-aux);
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
}

.status-tag__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  animation: status-pulse 1.2s ease-in-out infinite;
}

@keyframes status-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.3;
  }
}
</style>
