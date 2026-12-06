import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/auth-context'

/** 生成带原页面地址的登录入口，登录后可以回到被打断的位置 */
function loginPathFor(path: string): string {
  return `/login?redirect=${encodeURIComponent(path)}`
}

/** 全站登录守卫：未登录时统一跳转到登录页 */
export default function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()
  const current = `${location.pathname}${location.search}${location.hash}`

  if (!user) return <Navigate to={loginPathFor(current)} replace />
  return <Outlet />
}
