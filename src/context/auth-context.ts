import { createContext, useContext } from 'react'
import type { AuthUser } from '../services/session'

export type AuthContextValue = {
  user: AuthUser | null
  /** 调用后端登录接口，成功后写入登录态 */
  login: (account: string, password: string, remember: boolean) => Promise<AuthUser>
  /** 仅开发环境：后端不可达时的演示登录 */
  loginDemo: (account: string, remember: boolean) => AuthUser
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return context
}
