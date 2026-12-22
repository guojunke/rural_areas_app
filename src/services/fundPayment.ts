/**
 * 资金拨付（app 端）：仅业主可见。查询当前启用的表格记录，并读取表格文件二进制流。
 */
import { apiGet, apiToken, apiUrl } from './apiClient'
import type { AuthUser } from './session'

export type FundPaymentInfo = {
  id: number
  fileName: string
  enabled: boolean
  gmtCreate?: string | null
}

/** 当前登录用户是否为业主（角色 id=2 或角色名为“业主”） */
export function isOwnerUser(user: AuthUser | null): boolean {
  if (!user) return false
  if (typeof user.roleId === 'number') return user.roleId === 2
  return user.roleName === '业主'
}

/** GET /api/fundPayment/enabled：没有启用数据时返回 null */
export function fetchEnabledFundPayment(): Promise<FundPaymentInfo | null> {
  return apiGet<FundPaymentInfo | null>('/api/fundPayment/enabled')
}

/** 读取某条资金拨付记录的表格文件，返回二进制内容供 SheetJS 解析 */
export async function fetchFundPaymentFile(id: number): Promise<ArrayBuffer> {
  const token = apiToken()
  let response: Response
  try {
    response = await fetch(apiUrl(`/api/fundPayment/file?id=${encodeURIComponent(String(id))}`), {
      method: 'GET',
      headers: token ? { token } : undefined,
    })
  } catch {
    throw new Error('无法连接后端服务，请检查网络后重试')
  }
  if (!response.ok) {
    throw new Error(`表格加载失败（HTTP ${response.status}）`)
  }
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      const envelope = await response.json() as { message?: string; errorCode?: string }
      throw new Error(envelope.message || '表格加载失败')
    } catch (error) {
      if (error instanceof Error && error.message !== '表格加载失败') throw error
      throw new Error('表格加载失败')
    }
  }
  return response.arrayBuffer()
}
