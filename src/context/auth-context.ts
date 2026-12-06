import { createContext, useContext } from 'react'
import type { AuthUser } from '../services/auth'

export type AuthContextValue = {
  user: AuthUser | null
  login: (account: string, remember: boolean) => void
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return context
}
