/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_UPLOAD_MODE: 'file' | 'json'
  readonly VITE_USE_MOCK: string
  readonly VITE_TOKEN_KEY: string
  readonly VITE_APP_TITLE: string
  /** 会话默认有效期（天），仅在后端未下发 expiresAt 时兜底 */
  readonly VITE_AUTH_TTL_DAYS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}
