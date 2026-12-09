/**
 * 全站目录数据同步。
 *
 * - 真实登录（有 JWT、非演示账号）时加载线上目录，成功后注入 catalogStore；
 *   演示登录 / 未登录 / 接口失败时回落到静态 mock，页面始终可用。
 * - 切换账号立即清空上一账号的数据范围，避免越权串用。
 * - 数据替换后通过 version 重挂载路由子树，让所有沿用 DB_DATA 的页面重新读取；
 *   页面本身不需要感知异步加载。
 */
import { Fragment, useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from './auth-context'
import { loadCatalog, type CatalogLoadResult } from '../services/catalogApi'
import {
  CATALOG_REFRESH_EVENT, getCatalogMeta, resetCatalogDB, setCatalogDB, useCatalogVersion,
} from '../services/catalogStore'
import { readToken } from '../services/session'
import { KNOWLEDGE_REFRESH_EVENT, loadKnowledge, resetKnowledge } from '../services/knowledgeApi'

/** 同账号并发加载只发一次请求（StrictMode 双挂载、首页与内页同时进入） */
let inFlight: { account: string; promise: Promise<CatalogLoadResult> } | null = null

function loadFor(account: string): Promise<CatalogLoadResult> {
  if (!inFlight || inFlight.account !== account) {
    inFlight = {
      account,
      promise: loadCatalog().catch((error: unknown) => {
        inFlight = null
        throw error
      }),
    }
  }
  return inFlight.promise
}

export default function CatalogProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const version = useCatalogVersion()
  const { pathname } = useLocation()
  const canUseApi = Boolean(user && !user.demo && readToken())
  const account = user?.account ?? ''

  useEffect(() => {
    // 账号切换（含退出登录）时立刻失效旧数据，不等新请求返回
    if (getCatalogMeta().account !== account) resetCatalogDB({ account })
    resetKnowledge(account)

    if (!canUseApi) {
      resetCatalogDB({ account })
      return
    }

    // 知识库独立于目录加载：单类接口失败不影响其余页面，也不 CatalogProvider 的重挂载
    void loadKnowledge(account, true)

    let cancelled = false
    const apply = ({ db, errors }: CatalogLoadResult) => {
      if (cancelled) return
      // 进度更新走 /api/progress/update，目录只认服务器数据，不做本机覆盖
      setCatalogDB(db, { account, errors })
    }
    const fail = () => {
      if (!cancelled) resetCatalogDB({ account, errors: ['目录数据'] })
    }

    loadFor(account).then(apply).catch(fail)

    // 上传工程图片后强制绕过缓存重新拉取整棵树，保证回显来自服务器而非本机缓存
    const onRefresh = () => {
      inFlight = null
      loadFor(account).then(apply).catch(fail)
    }
    // 知识库上传/删除后只重拉知识库，不动整棵目录
    const onKnowledgeRefresh = () => {
      void loadKnowledge(account, true, true)
    }

    window.addEventListener(CATALOG_REFRESH_EVENT, onRefresh)
    window.addEventListener(KNOWLEDGE_REFRESH_EVENT, onKnowledgeRefresh)

    return () => {
      cancelled = true
      window.removeEventListener(CATALOG_REFRESH_EVENT, onRefresh)
      window.removeEventListener(KNOWLEDGE_REFRESH_EVENT, onKnowledgeRefresh)
    }
  }, [canUseApi, account])

  // 首页必须用细粒度订阅刷新（Home 自行订阅 version），不能整树重挂载：
  // 目录数据通常在首屏入场动画播完后才到达，重挂载会让所有区块 opacity 归零重播、
  // 地图实例销毁重建，视觉上就是一次明显闪屏。内页沿用重挂载，保持既有刷新行为。
  return pathname === '/' ? <Fragment>{children}</Fragment> : <Fragment key={version}>{children}</Fragment>
}
