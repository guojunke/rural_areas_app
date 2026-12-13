import { useEffect } from 'react'
import { useNavigate, useRouteError } from 'react-router-dom'
import './RouteError.css'

/**
 * 路由级错误兜底：React Router 默认会把英文堆栈直接展示给用户。
 * 这里只给一句可操作的中文提示，技术细节留在控制台。
 */
export default function RouteError() {
  const error = useRouteError()
  const navigate = useNavigate()

  if (import.meta.env.DEV) console.error('[route error]', error)

  // 服务端发布后旧缓存页面引用的带 hash chunk 已被删除，会自动重载一次恢复；
  // 用时间戳节流，避免真正的代码错误导致无限刷新。
  useEffect(() => {
    const message = error instanceof Error ? error.message : String(error ?? '')
    if (!/dynamically imported module|chunk|failed to fetch/i.test(message)) return
    const key = 'biyang.route.auto-reload'
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last < 3000) return
    sessionStorage.setItem(key, String(Date.now()))
    window.location.reload()
  }, [error])

  return (
    <main className="route-error">
      <div className="route-error__card">
        <span className="route-error__mark" aria-hidden="true">!</span>
        <h1>页面暂时打不开</h1>
        <p>页面资源可能已更新或网络不稳定，请重新加载重试。</p>
        <div className="route-error__actions">
          <button type="button" className="route-error__primary" onClick={() => navigate('/', { replace: true })}>
            返回首页
          </button>
          <button type="button" className="route-error__secondary" onClick={() => window.location.reload()}>
            重新加载
          </button>
        </div>
      </div>
    </main>
  )
}
