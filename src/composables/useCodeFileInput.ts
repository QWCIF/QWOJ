import { ref } from 'vue'
import type { Language } from '@/types'

/**
 * 代码文件导入 composable（体验层校验，非安全边界）
 * 支持文件选择、拖拽导入，校验扩展名与大小，读取内容供编辑器填充。
 */

const ACCEPTED_EXTENSIONS: Record<string, Language> = {
  '.cpp': 'cpp14',
  '.cc': 'cpp14',
  '.cxx': 'cpp14',
  '.c': 'cpp14',
  '.py': 'python3',
}

const MAX_FILE_SIZE = 64 * 1024 // 64KB（仅前端体验层限制）

export interface CodeFileReadResult {
  fileName: string
  content: string
  language: Language
}

export function useCodeFileInput() {
  const file = ref<File | null>(null)
  const content = ref('')
  const fileName = ref('')
  const language = ref<Language | null>(null)
  const error = ref<string | null>(null)
  const dragging = ref(false)

  function detectLanguage(name: string): Language | null {
    const dot = name.lastIndexOf('.')
    if (dot < 0) return null
    const ext = name.slice(dot).toLowerCase()
    return ACCEPTED_EXTENSIONS[ext] ?? null
  }

  /** 校验并读取文件，成功返回内容与语言 */
  async function handleFile(fileToRead: File): Promise<CodeFileReadResult | null> {
    error.value = null
    const lang = detectLanguage(fileToRead.name)
    if (!lang) {
      error.value = '仅支持 .cpp / .cc / .cxx / .c / .py 代码文件'
      return null
    }
    if (fileToRead.size === 0) {
      error.value = '文件内容为空'
      return null
    }
    if (fileToRead.size > MAX_FILE_SIZE) {
      error.value = `文件大小不能超过 ${MAX_FILE_SIZE / 1024}KB`
      return null
    }

    const text = await fileToRead.text()
    file.value = fileToRead
    content.value = text
    fileName.value = fileToRead.name
    language.value = lang
    return { fileName: fileToRead.name, content: text, language: lang }
  }

  /** input[type=file] change 处理 */
  function onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement
    const selected = input.files?.[0]
    if (selected) void handleFile(selected)
    input.value = ''
  }

  /** 拖拽进入 */
  function onDragOver(event: DragEvent): void {
    event.preventDefault()
    dragging.value = true
  }

  /** 拖拽离开 */
  function onDragLeave(): void {
    dragging.value = false
  }

  /** 拖拽放下 */
  function onDrop(event: DragEvent): void {
    event.preventDefault()
    dragging.value = false
    const dropped = event.dataTransfer?.files?.[0]
    if (dropped) void handleFile(dropped)
  }

  function reset(): void {
    file.value = null
    content.value = ''
    fileName.value = ''
    language.value = null
    error.value = null
    dragging.value = false
  }

  return {
    file,
    content,
    fileName,
    language,
    error,
    dragging,
    handleFile,
    onFileChange,
    onDragOver,
    onDragLeave,
    onDrop,
    reset,
  }
}
