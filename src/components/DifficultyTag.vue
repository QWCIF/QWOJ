<template>
  <span class="difficulty-tag" :style="{ color, backgroundColor }">
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DIFFICULTY_LABELS, type ProblemDifficulty } from '@/types'

const props = defineProps<{ difficulty: ProblemDifficulty }>()

const COLOR_MAP: Record<ProblemDifficulty, string> = {
  entry: '#2e9e5b',
  popularize: '#3b82f6',
  improve: '#e6a23c',
  provincial: '#d93a3a',
  noi: '#660874',
}

const label = computed(() => DIFFICULTY_LABELS[props.difficulty] ?? props.difficulty)
const color = computed(() => COLOR_MAP[props.difficulty] ?? '#6b7280')
const backgroundColor = computed(() => `${color.value}1a`)
</script>

<style scoped>
.difficulty-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--qwoj-radius-sm);
  font-size: var(--qwoj-font-size-aux);
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
}
</style>
