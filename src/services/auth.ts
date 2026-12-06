/**
 * 登录业务：调用后端 POST /api/user/login（{mobile, password}），
 * 成功后保存 JWT 会话；会话读写在 session.ts，供 API 客户端共用。
 */
import { sysUserRows } from '../constant/rural_areas-data'
import { ApiError, apiPost } from './apiClient'
import { clearSession, readSession, writeSession, type AuthUser } from './session'

export type { AuthUser } from './session'

/** 后端 vo/LoginVo.java 的字段 */
type LoginVo = {
  token: string
  id: number
  username: string
  mobile: string
  roleId: number
  roleName: string | null
  projectId: number | null
  tenderId: number | null
}

/** 读取当前登录用户；旧版无 token 的登录态不会被识别 */
export function readAuthUser(): AuthUser | null {
  return readSession()?.user ?? null
}

/** 调用后端登录接口，成功后写入 JWT 与用户/角色信息 */
export async function loginWithPassword(account: string, password: string, remember: boolean): Promise<AuthUser> {
  const mobile = account.trim()
  const data = await apiPost<LoginVo>(
    '/api/user/login',
    { mobile, password },
    { anonymous: true },
  )
  if (!data || typeof data.token !== 'string' || !data.token) {
    throw new ApiError('登录失败：后端未返回有效的登录凭证', '1')
  }

  const user: AuthUser = {
    account: data.mobile || mobile,
    displayName: data.username || mobile,
    id: data.id,
    username: data.username,
    mobile: data.mobile,
    roleId: data.roleId,
    roleName: data.roleName ?? undefined,
    projectId: data.projectId,
    tenderId: data.tenderId,
  }
  writeSession(user, data.token, remember)
  // 手工调试 token 可能覆盖登录态，登录成功后移除
  try {
    window.localStorage.removeItem('biyang.api.token')
  } catch {
    // 隐私模式下忽略
  }
  return user
}

/** 仅开发环境：后端不可达时用本机 mock 用户进入，便于无后端预览页面 */
export function loginAsDemo(account: string, remember: boolean): AuthUser {
  const trimmed = account.trim()
  const matched = sysUserRows.find((row) => row.mobile === trimmed && row.status === 1 && row.is_deleted === 0)
  const user: AuthUser = {
    account: trimmed || 'demo',
    displayName: matched?.username ?? (trimmed || '演示账号'),
    demo: true,
  }
  writeSession(user, '', remember)
  return user
}

/** 退出登录 */
export function clearAuthUser(): void {
  clearSession()
}
