import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/auth-context'

// 登录成功后固定跳首页，不再向登录页传递回跳地址
// import { useLocation } from 'react-router-dom'
// /** 生成带原页面地址的登录入口，登录后可以回到被打断的位置 */
// function loginPathFor(path: string): string {
//   return `/login?redirect=${encodeURIComponent(path)}`
// }

/** 全站登录守卫：未登录时统一跳转到登录页 */
export default function RequireAuth() {
  const { user } = useAuth()
  // const location = useLocation()
  // const current = `${location.pathname}${location.search}${location.hash}`

  // 原逻辑：if (!user) return <Navigate to={loginPathFor(current)} replace />
  if (!user) return <Navigate to="/login" replace />
  return <Outlet />
}
