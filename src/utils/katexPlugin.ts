import katex from 'katex'
import type MarkdownIt from 'markdown-it'

/**
 * 轻量 KaTeX 插件（自研，替代 @traptitech/markdown-it-katex）
 * 支持行内公式 $...$ 与块级公式 $$...$$，渲染失败时降级为转义文本，不抛异常。
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderKatex(content: string, displayMode: boolean): string {
  try {
    return katex.renderToString(content, {
      throwOnError: false,
      displayMode,
      strict: false,
    })
  } catch {
    return `<code>${escapeHtml(content)}</code>`
  }
}

export function installKatex(md: MarkdownIt): void {
  // 行内公式 $...$
  md.inline.ruler.before('escape', 'katex_inline', (state, silent) => {
    const start = state.pos
    const max = state.posMax
    if (state.src[start] !== '$') return false
    if (state.src[start + 1] === '$') return false

    let end = start + 1
    while (end < max && state.src[end] !== '$') end++
    if (end >= max) return false
    if (end === start + 1) return false

    if (!silent) {
      const token = state.push('katex_inline', 'span', 0)
      token.content = state.src.slice(start + 1, end)
    }
    state.pos = end + 1
    return true
  })

  md.renderer.rules.katex_inline = (tokens, idx) => {
    return renderKatex(tokens[idx].content, false)
  }

  // 块级公式 $$...$$
  md.block.ruler.before('fence', 'katex_block', (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine]
    const maxPos = state.eMarks[startLine]
    const lineText = state.src.slice(startPos, maxPos)

    if (!lineText.startsWith('$$')) return false

    // 单行块级公式：$$...$$
    if (lineText.length > 4 && lineText.endsWith('$$') && lineText.slice(2, -2).trim()) {
      if (!silent) {
        const token = state.push('katex_block', 'div', 0)
        token.content = lineText.slice(2, -2).trim()
        token.map = [startLine, startLine + 1]
      }
      state.line = startLine + 1
      return true
    }

    // 多行块级公式
    let nextLine = startLine + 1
    while (nextLine < endLine) {
      const nextPos = state.bMarks[nextLine] + state.tShift[nextLine]
      const nextMax = state.eMarks[nextLine]
      const nextText = state.src.slice(nextPos, nextMax)
      if (nextText.trim().endsWith('$$')) {
        const content = state.src.slice(startPos + 2, nextMax - 2).trim()
        if (!silent) {
          const token = state.push('katex_block', 'div', 0)
          token.content = content
          token.map = [startLine, nextLine + 1]
        }
        state.line = nextLine + 1
        return true
      }
      nextLine++
    }
    return false
  })

  md.renderer.rules.katex_block = (tokens, idx) => {
    return `<div class="katex-block">${renderKatex(tokens[idx].content, true)}</div>`
  }
}
