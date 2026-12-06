import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { UNAUTHORIZED_EVENT } from '../services/apiClient'
import { clearAuthUser, loginAsDemo, loginWithPassword, readAuthUser } from '../services/auth'
import { AuthContext } from './auth-context'

/** 全局登录态：头部用户入口、登录页与路由守卫共用 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(() => readAuthUser())

  // 后端返回 errorCode 401（票据过期/失效）时清空登录态，由路由守卫送回登录页
  useEffect(() => {
    function onUnauthorized() {
      clearAuthUser()
      setUser(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const login = useCallback(async (account: string, password: string, remember: boolean) => {
    const next = await loginWithPassword(account, password, remember)
    setUser(next)
    return next
  }, [])

  const loginDemo = useCallback((account: string, remember: boolean) => {
    const next = loginAsDemo(account, remember)
    setUser(next)
    return next
  }, [])

  const logout = useCallback(() => {
    clearAuthUser()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, login, loginDemo, logout }), [user, login, loginDemo, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
