<template>
  <div class="markdown-body" v-html="rendered"></div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MarkdownIt from 'markdown-it'
import markdownItKatex from '@traptitech/markdown-it-katex'
import 'katex/dist/katex.min.css'

const props = defineProps<{ content: string }>()

const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
})

// KaTeX 插件若因依赖互操作异常导致 undefined，则降级为纯 Markdown 渲染，避免题面页崩溃
if (typeof markdownItKatex === 'function') {
  md.use(markdownItKatex, { throwOnError: false, errorColor: '#d93a3a' })
}

const rendered = computed(() => {
  try {
    return md.render(props.content ?? '')
  } catch {
    return '<p>题面渲染失败</p>'
  }
})
</script>

<style>
/* v-html 内容不受 scoped 影响，故使用全局样式 */
.markdown-body {
  line-height: 1.75;
  color: var(--qwoj-text-primary);
  word-break: break-word;
  font-size: 14px;
}

.markdown-body h1,
.markdown-body h2,
.markdown-body h3,
.markdown-body h4 {
  margin: 16px 0 8px;
  font-weight: 600;
  line-height: 1.4;
}

.markdown-body h1 {
  font-size: 20px;
}
.markdown-body h2 {
  font-size: 18px;
}
.markdown-body h3 {
  font-size: 16px;
}

.markdown-body p {
  margin: 12px 0;
}

.markdown-body code {
  font-family: var(--qwoj-font-mono);
  background: #f5f7fa;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 13px;
}

.markdown-body pre {
  background: #f5f7fa;
  padding: 14px 16px;
  border-radius: 6px;
  overflow-x: auto;
  border: 1px solid var(--qwoj-divider);
}

.markdown-body pre code {
  background: transparent;
  padding: 0;
  font-size: 13px;
}

.markdown-body table {
  border-collapse: collapse;
  margin: 12px 0;
  width: 100%;
}

.markdown-body th,
.markdown-body td {
  border: 1px solid var(--qwoj-divider);
  padding: 8px 12px;
  text-align: left;
}

.markdown-body th {
  background: #f7f8fa;
  font-weight: 600;
}

.markdown-body ul,
.markdown-body ol {
  padding-left: 24px;
  margin: 8px 0;
}

.markdown-body blockquote {
  margin: 12px 0;
  padding: 8px 16px;
  border-left: 3px solid var(--qwoj-primary-border);
  background: var(--qwoj-primary-light-bg);
  color: var(--qwoj-text-secondary);
}

.markdown-body .katex-display {
  margin: 16px 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 4px 0;
}
</style>
