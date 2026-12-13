/**
 * API 统一出口（barrel）
 *
 * 页面一律从 '@/api' 导入，禁止再写 '@/api/xxx' 这类深层路径。
 *
 * ⚠️ 重要：这里必须汇总「全部」api 模块。
 * Vite 开发服务器用原生 ESM 做静态解析，一旦页面 import 了本文件
 * 未导出的名字，会直接抛：
 *   SyntaxError: The requested module '/src/api/index.ts' does not provide
 *   an export named 'xxx'
 * 该错误发生在模块实例化阶段，路由的 () => import('@/pages/Xxx.vue')
 * 会整体 reject，导致 <router-view> 渲染为空 —— 表现就是「点了导航没页面」。
 *
 * 新增 api 模块时，请同步在下方追加一行 export。
 */
export * from './http'
export * from './auth'
export * from './problems'
export * from './problemRepository'
export * from './contests'
export * from './contestLock'
export * from './announcements'
export * from './rankings'
export * from './stats'
export * from './submissions'
export * from './users'
export * from './judge'
