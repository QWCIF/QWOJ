<template>
  <div class="code-editor" :class="{ 'is-loading': loading }">
    <div v-if="loading" class="code-editor__loading">编辑器加载中…</div>
    <div ref="containerRef" class="code-editor__container"></div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type * as Monaco from 'monaco-editor'

const props = withDefaults(
  defineProps<{
    modelValue: string
    /** cpp14 / python3 等，内部映射为 monaco 语言 id */
    language?: string
    readOnly?: boolean
    theme?: string
  }>(),
  { language: 'cpp', readOnly: false, theme: 'vs' },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  ready: []
}>()

const containerRef = ref<HTMLElement>()
const loading = ref(true)

let editor: Monaco.editor.IStandaloneCodeEditor | null = null
let monacoModule: typeof Monaco | null = null

function mapLanguage(lang: string): string {
  if (lang === 'cpp14') return 'cpp'
  if (lang === 'python3') return 'python'
  return lang
}

onMounted(async () => {
  if (!containerRef.value) return
  try {
    // 懒加载：首次使用时才加载 Monaco 及 worker
    const [monaco, { default: EditorWorker }] = await Promise.all([
      import('monaco-editor'),
      import('monaco-editor/esm/vs/editor/editor.worker?worker'),
    ])
    monacoModule = monaco
    ;(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
      getWorker: () => new EditorWorker(),
    }

    editor = monaco.editor.create(containerRef.value, {
      value: props.modelValue,
      language: mapLanguage(props.language),
      theme: props.theme,
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
      tabSize: 4,
      readOnly: props.readOnly,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      lineNumbersMinChars: 3,
      renderLineHighlight: 'line',
    })

    editor.onDidChangeModelContent(() => {
      emit('update:modelValue', editor?.getValue() ?? '')
    })

    loading.value = false
    emit('ready')
  } catch {
    loading.value = false
  }
})

watch(
  () => props.modelValue,
  (value) => {
    if (editor && editor.getValue() !== value) {
      editor.setValue(value)
    }
  },
)

watch(
  () => props.language,
  (lang) => {
    if (monacoModule && editor) {
      const model = editor.getModel()
      if (model) monacoModule.editor.setModelLanguage(model, mapLanguage(lang))
    }
  },
)

onBeforeUnmount(() => {
  editor?.dispose()
  editor = null
})
</script>

<style scoped>
.code-editor {
  position: relative;
  width: 100%;
  min-height: 320px;
  border: 1px solid var(--qwoj-divider);
  border-radius: var(--qwoj-radius-md);
  overflow: hidden;
  background: #fff;
}

.code-editor__container {
  position: absolute;
  inset: 0;
}

.code-editor__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 320px;
  color: var(--qwoj-text-tertiary);
  font-size: 13px;
}
</style>
