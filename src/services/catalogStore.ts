/**
 * 全站目录数据（项目区 / 标段 / 工程量 / 进度 / 资料 …）的运行时容器。
 *
 * 设计要点：
 * - 页面与组件仍然读 `DB_DATA.xxx`，但 `DB_DATA` 是一个代理，始终指向这里的
 *   `current`。因此后端数据替换后，所有既有页面、工具函数（progressOf、
 *   tenderProgress、searchAll、media.ts、LocationMap …）无需改动即可生效。
 * - `current` 为 null 时回落到静态 mock 表（未登录 / 演示登录 / 接口失败），
 *   保证页面永远可用，不会出现空白。
 * - 每次替换都递增 version 并通知订阅者；CatalogProvider 用 version 重挂载
 *   路由子树，触发页面重新读取数据。
 * - 数据按登录账号隔离：切换账号时立即回到 mock，避免串用上一个账号的数据范围。
 */
import { useSyncExternalStore } from 'react'
import type { DataTableMap } from '../constant/rural_areas-data'

/** 写操作（如上传工程图片）完成后，请求重新拉取服务器目录数据 */
export const CATALOG_REFRESH_EVENT = 'biyang:catalog-refresh'

/** 触发目录刷新；CatalogProvider 会绕过缓存重新加载整棵树，保证只认服务器数据 */
export function requestCatalogRefresh(): void {
  window.dispatchEvent(new Event(CATALOG_REFRESH_EVENT))
}

/** 数据来源状态：live=真实后端，demo=本机演示数据（含接口失败回落） */
export type CatalogMode = 'live' | 'demo'

export type CatalogMeta = {
  mode: CatalogMode
  account: string
  /** 成功加载的时间，ISO 字符串；未加载为空 */
  loadedAt: string
  /** 辅助接口失败摘要，用于页头提示「部分数据未同步」 */
  errors: string[]
}

const INITIAL_META: CatalogMeta = { mode: 'demo', account: '', loadedAt: '', errors: [] }

let staticDB: DataTableMap | null = null
let current: DataTableMap | null = null
let version = 0
let meta: CatalogMeta = INITIAL_META
const listeners = new Set<() => void>()

/** 由 rural_areas-data.ts 在模块初始化时调用，登记静态演示数据 */
export function initCatalogStore(db: DataTableMap): void {
  if (!staticDB) staticDB = db
}

/** 当前生效的数据表；未接入后端时就是静态 mock */
export function getCatalogDB(): DataTableMap {
  return current ?? staticDB as DataTableMap
}

export function getCatalogVersion(): number {
  return version
}

export function getCatalogMeta(): CatalogMeta {
  return meta
}

export function subscribeCatalog(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function notify(): void {
  version += 1
  for (const listener of listeners) listener()
}

/** 接入真实数据；写操作成功后统一由 requestCatalogRefresh() 重拉，不做本机覆盖 */
export function setCatalogDB(db: DataTableMap, nextMeta: Partial<CatalogMeta> = {}): void {
  current = db
  meta = {
    mode: 'live',
    account: nextMeta.account ?? '',
    loadedAt: new Date().toISOString(),
    errors: nextMeta.errors ?? [],
  }
  notify()
}

/** 回到静态演示数据（切换账号、退出登录、接口失败） */
export function resetCatalogDB(nextMeta: Partial<CatalogMeta> = {}): void {
  current = null
  meta = {
    mode: 'demo',
    account: nextMeta.account ?? '',
    loadedAt: '',
    errors: nextMeta.errors ?? [],
  }
  notify()
}

export function useCatalogVersion(): number {
  return useSyncExternalStore(subscribeCatalog, getCatalogVersion, getCatalogVersion)
}

export function useCatalogMeta(): CatalogMeta {
  return useSyncExternalStore(subscribeCatalog, getCatalogMeta, getCatalogMeta)
}
