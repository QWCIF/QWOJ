/**
 * 题面 Markdown 解析器（前后端共用契约）
 *
 * 职责：把 qwoi-problems 仓库中的单篇题面 md 拆成 ProblemDetail 所需的结构化字段。
 * 之所以放在前端，是因为 Mock 需要「读取 md → 得到题面」的完整链路；
 * 后端 Python 实现请严格对齐本文件的规则，避免联调时字段对不上。
 *
 * 解析约定：
 * 1. 小节标题按「归一化标题」匹配别名，## / ### 任意层级均可；
 * 2. 代码围栏（``` 或 ~~~）内部的 # 行不参与小节切分；
 * 3. 「样例输入 #n / 样例输出 #n」成对提取为 samples，兼容 **输入** / 输入 等写法；
 * 4. 缺失小节返回空串而不是抛错 —— 单篇题面格式瑕疵不应导致整页加载失败。
 */
import type {
  ParsedProblemStatement,
  Problem,
  ProblemDetail,
  ProblemSample,
  ProblemSourceMeta,
} from '@/types'

type StatementSectionKey = 'description' | 'inputFormat' | 'outputFormat' | 'samples' | 'hint'

/** 小节标题别名表：新增写作习惯时只改这里 */
const SECTION_ALIASES: Record<StatementSectionKey, string[]> = {
  description: ['题目描述', '题面描述', '题目说明', '题目背景', 'description'],
  inputFormat: ['输入格式', '输入说明', '输入描述', 'inputformat', '输入'],
  outputFormat: ['输出格式', '输出说明', '输出描述', 'outputformat', '输出'],
  samples: ['输入输出样例', '输入输出样例格式', '样例输入输出', '样例', 'samples'],
  hint: ['数据范围与提示', '说明提示', '说明/提示', '提示', '注意事项', '数据范围', 'hint', 'note'],
}

/** 统一换行符，避免 Windows CRLF 破坏按行扫描 */
function normalizeNewlines(raw: string): string {
  return raw.replace(/\r\n?/g, '\n')
}

/**
 * 标题归一化：去掉括号注释、样例编号、空白与常见标点，并转小写。
 * 例：「样例输入 #1」→「样例输入」；「说明/提示」→「说明提示」
 */
function normalizeText(raw: string): string {
  return raw
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/#\s*\d+/g, '')
    .replace(/[\s:：、。.·\-—_/\\|]+/g, '')
    .toLowerCase()
}

/** 清理小节正文：去首尾分隔线、压缩多余空行 */
function cleanBlock(raw: string): string {
  return normalizeNewlines(raw)
    .replace(/^(\s*---\s*\n)+/, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n*---\s*$/, '')
    .trim()
}

/** 去掉文档开头的一级标题（标题由 meta 提供） */
function stripTitle(raw: string): string {
  return cleanBlock(normalizeNewlines(raw).replace(/^\s*#\s+.*\n?/, ''))
}

/** 按别名长度降序排列，保证「输入输出样例」优先于「输入」被匹配 */
const FLAT_ALIASES: Array<{ key: StatementSectionKey; alias: string }> = (
  Object.keys(SECTION_ALIASES) as StatementSectionKey[]
)
  .flatMap((key) => SECTION_ALIASES[key].map((alias) => ({ key, alias: normalizeText(alias) })))
  .sort((a, b) => b.alias.length - a.alias.length)

/** 判断标题属于哪个小节 */
function matchSectionKey(heading: string): StatementSectionKey | null {
  const normalized = normalizeText(heading)
  if (!normalized) return null
  const exact = FLAT_ALIASES.find((item) => item.alias === normalized)
  if (exact) return exact.key
  const partial = FLAT_ALIASES.find((item) => normalized.includes(item.alias))
  return partial ? partial.key : null
}

/** 判断是否「样例输入 / 样例输出」这类子标题 */
function isSampleSubheading(text: string): 'input' | 'output' | null {
  const normalized = normalizeText(text)
  if (!normalized) return null
  if (/样例输入|输入样例/.test(normalized)) return 'input'
  if (/样例输出|输出样例/.test(normalized)) return 'output'
  if (normalized === '输入') return 'input'
  if (normalized === '输出') return 'output'
  return null
}

/** 识别一行是否为样例标签（支持 ### 输入 #1 / **输入** / 输入 三种写法） */
function sampleLabel(line: string): 'input' | 'output' | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  const heading = /^#{1,6}\s+(.+)$/.exec(trimmed)
  if (heading) return isSampleSubheading(heading[1] ?? '')

  const bold = /^\*\*(.+?)\*\*\s*[:：]?$/.exec(trimmed)
  if (bold) return isSampleSubheading(bold[1] ?? '')

  if (/^(输入|输出|样例\s*输入|样例\s*输出)+.*$/.test(trimmed)) return isSampleSubheading(trimmed)
  return null
}

interface RawSection {
  heading: string
  level: number
  body: string[]
}

/**
 * 按 1~3 级标题切分小节。
 * 4 级及更深的标题（如 #### 样例输入 #1）保留在正文中，交给样例解析处理。
 */
function splitSections(markdown: string): RawSection[] {
  const lines = normalizeNewlines(markdown).split('\n')
  const sections: RawSection[] = []
  let current: RawSection = { heading: '', level: 0, body: [] }
  let fenceChar: string | null = null

  for (const line of lines) {
    const fence = /^[ \t]*(`{3,}|~{3,})/.exec(line)
    if (fence) {
      const markerChar = (fence[1] ?? '``').charAt(0)
      if (fenceChar === null) fenceChar = markerChar
      else if (fenceChar === markerChar) fenceChar = null
      current.body.push(line)
      continue
    }

    if (fenceChar !== null) {
      current.body.push(line)
      continue
    }

    const heading = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (heading) {
      const level = (heading[1] ?? '').length
      const text = heading[2] ?? ''
      const isSample = isSampleSubheading(text) !== null
      if (level <= 3 && !isSample) {
        sections.push(current)
        current = { heading: text, level, body: [] }
        continue
      }
    }

    current.body.push(line)
  }

  sections.push(current)
  return sections
}

/** 取出某一小节的全部正文（同名小节会合并，例如「提示」与「数据范围」） */
function collectSection(sections: RawSection[], key: StatementSectionKey): string {
  return sections
    .filter((section) => matchSectionKey(section.heading) === key)
    .map((section) => section.body.join('\n'))
    .filter((text) => text.trim().length > 0)
    .join('\n\n')
}

/** 从指定位置读取一段内容：优先取代码围栏，否则取到下一个标题/标签为止 */
function readBlock(lines: string[], start: number): { content: string; next: number } {
  let i = start
  while (i < lines.length && (lines[i] ?? '').trim() === '') i += 1

  const fence = /^[ \t]*(`{3,}|~{3,})/.exec(lines[i] ?? '')
  if (fence) {
    const markerChar = (fence[1] ?? '``').charAt(0)
    const closing = new RegExp(`^[ \\t]*${markerChar}{3,}[ \\t]*$`)
    i += 1
    const buffer: string[] = []
    while (i < lines.length) {
      const line = lines[i] ?? ''
      if (closing.test(line)) {
        i += 1
        break
      }
      buffer.push(line)
      i += 1
    }
    return { content: buffer.join('\n').replace(/\s+$/, ''), next: i }
  }

  const buffer: string[] = []
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (/^#{1,6}\s+/.test(line) || /^\*\*/.test(line.trim()) || sampleLabel(line)) break
    buffer.push(line)
    i += 1
  }
  return { content: buffer.join('\n').trim(), next: i }
}

interface SampleChunk {
  kind: 'input' | 'output'
  content: string
}

/** 扫描「输入 / 输出」标签并按出现顺序收集内容块 */
function collectSampleChunks(source: string): SampleChunk[] {
  const lines = normalizeNewlines(source).split('\n')
  const chunks: SampleChunk[] = []
  let i = 0

  while (i < lines.length) {
    const kind = sampleLabel(lines[i] ?? '')
    if (!kind) {
      i += 1
      continue
    }
    const block = readBlock(lines, i + 1)
    if (block.content) chunks.push({ kind, content: block.content })
    i = block.next > i ? block.next : i + 1
  }

  return chunks
}

/** 兜底：抽取全部代码围栏，按出现顺序两两配对 */
function extractFencedBlocks(source: string): string[] {
  const lines = normalizeNewlines(source).split('\n')
  const blocks: string[] = []
  let i = 0

  while (i < lines.length) {
    const opening = /^[ \t]*(`{3,}|~{3,})/.exec(lines[i] ?? '')
    if (!opening) {
      i += 1
      continue
    }
    const markerChar = (opening[1] ?? '``').charAt(0)
    const closing = new RegExp(`^[ \\t]*${markerChar}{3,}[ \\t]*$`)
    i += 1
    const buffer: string[] = []
    while (i < lines.length) {
      const line = lines[i] ?? ''
      if (closing.test(line)) {
        i += 1
        break
      }
      buffer.push(line)
      i += 1
    }
    const content = buffer.join('\n').replace(/\s+$/, '')
    if (content) blocks.push(content)
  }

  return blocks
}

/** 解析样例：优先按「输入/输出」标签配对，失败则按围栏顺序两两配对 */
function parseSamples(source: string): ProblemSample[] {
  if (!source.trim()) return []

  const chunks = collectSampleChunks(source)
  const samples: ProblemSample[] = []
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i]
    if (!chunk || chunk.kind !== 'input') continue
    const next = chunks[i + 1]
    if (next && next.kind === 'output') {
      samples.push({ input: chunk.content, output: next.content })
      i += 1
    }
  }
  if (samples.length) return samples

  const blocks = extractFencedBlocks(source)
  const paired: ProblemSample[] = []
  for (let i = 0; i + 1 < blocks.length; i += 2) {
    paired.push({ input: blocks[i] ?? '', output: blocks[i + 1] ?? '' })
  }
  return paired
}

/** 解析单篇题面 Markdown */
export function parseProblemStatement(markdown: string): ParsedProblemStatement {
  const normalized = normalizeNewlines(markdown)
  const sections = splitSections(normalized)

  const description = collectSection(sections, 'description')
  const inputFormat = collectSection(sections, 'inputFormat')
  const outputFormat = collectSection(sections, 'outputFormat')
  const hint = collectSection(sections, 'hint')

  const samplesSection = sections
    .filter((section) => matchSectionKey(section.heading) === 'samples')
    .map((section) => section.body.join('\n'))
    .join('\n\n')

  // 有「输入输出样例」小节则只在该小节内解析；
  // 否则若全文出现过「样例」字样，再退回全文扫描，避免把「输入格式」误判为样例输入。
  const samples = parseSamples(samplesSection || (/样例/.test(normalized) ? normalized : ''))

  return {
    description: description.trim() ? cleanBlock(description) : stripTitle(normalized),
    inputFormat: cleanBlock(inputFormat),
    outputFormat: cleanBlock(outputFormat),
    samples,
    hint: hint.trim() ? cleanBlock(hint) : undefined,
  }
}

/** 把仓库索引元信息转为列表项 */
export function toProblemSummary(meta: ProblemSourceMeta): Problem {
  const acceptedCount = meta.acceptedCount ?? 0
  const submittedCount = meta.submittedCount ?? 0
  return {
    id: meta.id,
    title: meta.title,
    difficulty: meta.difficulty,
    tags: meta.tags,
    timeLimit: meta.timeLimit,
    memoryLimit: meta.memoryLimit,
    acceptedCount,
    submittedCount,
    passRate: submittedCount > 0 ? Math.round((acceptedCount / submittedCount) * 100) / 100 : 0,
    myStatus: meta.myStatus ?? 'none',
  }
}

/** 把仓库索引元信息 + 题面 Markdown 转为题目详情 */
export function toProblemDetail(meta: ProblemSourceMeta, markdown: string): ProblemDetail {
  const parsed = parseProblemStatement(markdown)
  return {
    ...toProblemSummary(meta),
    description: parsed.description || '本题暂未提供题面。',
    inputFormat: parsed.inputFormat,
    outputFormat: parsed.outputFormat,
    samples: parsed.samples,
    hint: parsed.hint ?? meta.hint,
    source: meta.source,
    languages: meta.languages,
  }
}
