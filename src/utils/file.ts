/**
 * 文件相关工具函数
 * 负责：JSON 文件生成、Blob 文本/JSON 解析、Content-Disposition 文件名解析、浏览器下载、Blob 错误提取。
 */

/**
 * 将提交数据组装为 JSON 文件（File，UTF-8，MIME 为 application/json）
 */
export function buildSubmissionJsonFile(payload: unknown, fileName?: string): File {
  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  return new File([blob], fileName ?? `submission-${Date.now()}.json`, {
    type: 'application/json',
    lastModified: Date.now(),
  })
}

/** 读取 Blob 为文本（UTF-8 解码） */
export async function readBlobAsText(blob: Blob): Promise<string> {
  return blob.text()
}

/** 读取 Blob 并解析为 JSON */
export async function readBlobAsJson<T>(blob: Blob): Promise<T> {
  const text = await blob.text()
  return JSON.parse(text) as T
}

/** 判断 Content-Type 是否为 JSON 类型 */
export function isJsonContentType(contentType: string): boolean {
  return /application\/json|text\/json/i.test(contentType)
}

/** 判断 Content-Type 是否为可读文本类型 */
export function isTextContentType(contentType: string): boolean {
  return /text\/|application\/json|text\/json|application\/xml/i.test(contentType)
}

/**
 * 解析 Content-Disposition 响应头中的文件名
 * 兼容 filename="xxx" 与 filename*=UTF-8''xxx（RFC 5987）
 */
export function parseContentDispositionFileName(
  header: string | null | undefined,
): string | null {
  if (!header) return null

  // 优先解析 RFC 5987 编码文件名
  const rfc5987 = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(header)
  if (rfc5987?.[1]) {
    const raw = rfc5987[1].trim().replace(/^"|"$/g, '')
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }

  // 回退解析带引号文件名
  const quoted = /filename\s*=\s*"([^"]+)"/i.exec(header)
  if (quoted?.[1]) return quoted[1]

  // 兼容无引号文件名
  const bare = /filename\s*=\s*([^;]+)/i.exec(header)
  if (bare?.[1]) return bare[1].trim()

  return null
}

/** 触发浏览器下载 Blob（不要用裸 <a href> 下载需鉴权的文件） */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // 延迟释放，避免部分浏览器在 click 完成前回收
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 从 Blob 错误响应中提取错误信息
 * 后端错误响应也可能是 Blob，需读取文本并尝试解析 JSON 错误信息。
 */
export async function extractBlobError(blob: Blob, fallback = '请求失败'): Promise<string> {
  try {
    const contentType = blob.type || ''
    if (isTextContentType(contentType) || blob.size < 1024 * 1024) {
      const text = await blob.text()
      if (!text) return fallback
      try {
        const parsed = JSON.parse(text) as { message?: string; msg?: string }
        return parsed.message ?? parsed.msg ?? text
      } catch {
        return text
      }
    }
    return fallback
  } catch {
    return fallback
  }
}
