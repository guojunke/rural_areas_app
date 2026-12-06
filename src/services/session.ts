/**
 * 登录会话：把后端签发的 JWT 与用户信息一起持久化。
 * 独立成模块，让 API 客户端可以读取 token，而不必反向依赖登录业务代码。
 */

export type AuthUser = {
  /** 登录账号（手机号） */
  account: string
  /** 头部展示名 */
  displayName: string
  id?: number
  username?: string
  mobile?: string
  roleId?: number
  roleName?: string
  projectId?: number | null
  tenderId?: number | null
  /** 仅开发环境：后端未启动时的演示登录标记 */
  demo?: boolean
}

export type AuthSession = {
  user: AuthUser
  /** 后端 JWT；演示登录为空串，此时不向后端发带 token 的请求 */
  token: string
}

const PERSIST_KEY = 'biyang.auth.session.v1'
const SESSION_KEY = 'biyang.auth.session.v1.session'
// 旧版只有账号、没有 token 的登录态，清空后统一视为未登录
const LEGACY_KEYS = ['biyang.auth.user', 'biyang.auth.user.session']
const MANUAL_TOKEN_KEY = 'biyang.api.token'

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const row = value as Record<string, unknown>
    if (typeof row.token !== 'string') return null
    const candidate = row.user
    if (!candidate || typeof candidate !== 'object') return null
    const user = candidate as Record<string, unknown>
    if (typeof user.account !== 'string' || typeof user.displayName !== 'string') return null
    return { user: candidate as AuthUser, token: row.token }
  } catch {
    return null
  }
}

/** 读取会话：长期登录优先，其次本次会话登录 */
export function readSession(): AuthSession | null {
  try {
    return parseSession(window.localStorage.getItem(PERSIST_KEY))
      ?? parseSession(window.sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

/** 保存会话：记住登录状态写入 localStorage，否则只保留本次会话 */
export function writeSession(user: AuthUser, token: string, remember: boolean): void {
  try {
    window.localStorage.removeItem(PERSIST_KEY)
    window.sessionStorage.removeItem(SESSION_KEY)
    const storage = remember ? window.localStorage : window.sessionStorage
    storage.setItem(remember ? PERSIST_KEY : SESSION_KEY, JSON.stringify({ user, token }))
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // 隐私模式下忽略存储失败
  }
}

/** 退出登录：清除会话与旧的手工调试 token */
export function clearSession(): void {
  try {
    window.localStorage.removeItem(PERSIST_KEY)
    window.sessionStorage.removeItem(SESSION_KEY)
    window.localStorage.removeItem(MANUAL_TOKEN_KEY)
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // 隐私模式下忽略
  }
}

/** 供 API 客户端读取当前 JWT */
export function readToken(): string {
  return readSession()?.token ?? ''
}
