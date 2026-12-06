import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { clearAuthUser, readAuthUser, saveAuthUser } from '../services/auth'
import { AuthContext } from './auth-context'

/** 全局登录态：头部用户入口与登录页共用 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(() => readAuthUser())

  const login = useCallback((account: string, remember: boolean) => {
    setUser(saveAuthUser(account, remember))
  }, [])

  const logout = useCallback(() => {
    clearAuthUser()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
