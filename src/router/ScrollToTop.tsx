import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

type ScrollToTopProps = {
  children: ReactNode
}

/** 路由切换后立即回到页面顶部，同时重置列表页独立滚动容器。 */
export default function ScrollToTop({ children }: ScrollToTopProps) {
  const location = useLocation()

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      document.documentElement.scrollTop = 0
      document.body.scrollTop = 0
      document.querySelectorAll<HTMLElement>('.list-page__scroll')
        .forEach((container) => {
          container.scrollTop = 0
        })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [location.key])

  return children
}
