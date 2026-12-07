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
import { useAuth } from './auth-context'
import { loadCatalog, type CatalogLoadResult } from '../services/catalogApi'
import {
  CATALOG_REFRESH_EVENT, getCatalogMeta, resetCatalogDB, setCatalogDB, useCatalogVersion,
} from '../services/catalogStore'
import { readToken } from '../services/session'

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
  const canUseApi = Boolean(user && !user.demo && readToken())
  const account = user?.account ?? ''

  useEffect(() => {
    // 账号切换（含退出登录）时立刻失效旧数据，不等新请求返回
    if (getCatalogMeta().account !== account) resetCatalogDB({ account })

    if (!canUseApi) {
      resetCatalogDB({ account })
      return
    }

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
    window.addEventListener(CATALOG_REFRESH_EVENT, onRefresh)

    return () => {
      cancelled = true
      window.removeEventListener(CATALOG_REFRESH_EVENT, onRefresh)
    }
  }, [canUseApi, account])

  return <Fragment key={version}>{children}</Fragment>
}
