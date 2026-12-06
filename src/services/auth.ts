import { sysUserRows } from '../constant/rural_areas-data'

/** 登录态：account 为输入的账号，displayName 为头部展示名 */
export type AuthUser = {
  account: string
  displayName: string
}

const PERSIST_KEY = 'biyang.auth.user'
const SESSION_KEY = 'biyang.auth.user.session'

function parseUser(raw: string | null): AuthUser | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const candidate = value as Record<string, unknown>
    if (typeof candidate.account !== 'string' || typeof candidate.displayName !== 'string') return null
    return { account: candidate.account, displayName: candidate.displayName }
  } catch {
    return null
  }
}

/** 读取登录态：长期登录优先，其次本次会话登录 */
export function readAuthUser(): AuthUser | null {
  try {
    return parseUser(window.localStorage.getItem(PERSIST_KEY))
      ?? parseUser(window.sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

/** 保存登录态：记住账号写入 localStorage，否则只保留本次会话 */
export function saveAuthUser(account: string, remember: boolean): AuthUser {
  const trimmed = account.trim()
  const matched = sysUserRows.find((row) => row.mobile === trimmed && row.status === 1 && row.is_deleted === 0)
  const user: AuthUser = { account: trimmed, displayName: matched?.username ?? trimmed }

  try {
    window.localStorage.removeItem(remember ? SESSION_KEY : PERSIST_KEY)
    const storage = remember ? window.localStorage : window.sessionStorage
    storage.setItem(remember ? PERSIST_KEY : SESSION_KEY, JSON.stringify(user))
  } catch {
    // 隐私模式下忽略存储失败，当前页面仍显示登录态
  }

  return user
}

/** 退出登录：清除两种存储位置 */
export function clearAuthUser(): void {
  try {
    window.localStorage.removeItem(PERSIST_KEY)
    window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // 隐私模式下忽略
  }
}
