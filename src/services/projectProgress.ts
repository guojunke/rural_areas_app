/**
 * 工程进度更新服务：全站唯一调用 POST /api/progress/update 的地方。
 *
 * 后端契约（rural_areas：ProgressController / ApiDtos.ProgressUpdateRequest /
 * ProgressServiceImpl.update）：
 *   - application/json：{ proTypeId, items: [{ key, dayNum, totalNum }] }
 *   - proTypeId 为工程量 id；key 是该工程类型下的进度项字典 key
 *   - dayNum 是「本次新增量」：后端按 previousTotal + dayNum 得到新的累计值，
 *     校验 dayNum ∈ [0,100] 且累计值 ≤ 100；totalNum 后端当前忽略，按 DTO 一并提交
 *   - 前端编辑界面填的是「累计进度」，提交时换算：dayNum = 目标累计 - 当前累计
 *
 * 只认服务器数据：成功后 requestCatalogRefresh() 重拉目录由服务器重建，
 * 不写 localStorage、不回写 DB_DATA；演示登录 / 回落态禁用编辑。
 */
import { apiPost, apiToken } from './apiClient'
import { getCatalogMeta, requestCatalogRefresh } from './catalogStore'
import { readSession } from './session'

/** 后端 ProgressValueRequest */
export type ProgressValuePayload = {
  key: string
  dayNum: number
  totalNum: number
}

/** 后端 ProgressUpdateRequest */
export type ProgressUpdatePayload = {
  proTypeId: number
  items: ProgressValuePayload[]
}

/** 单次编辑输入：界面按累计值填写，带上当前值用于换算后端增量 */
export type ProgressUpdateInput = {
  key: string
  currentTotal: number
  targetTotal: number
}

/** 只有施工单位真实登录且服务器目录加载成功时才允许更新 */
export function canEditProgress(): boolean {
  if (!apiToken() || getCatalogMeta().mode !== 'live') return false
  const user = readSession()?.user
  if (!user) return false
  if (typeof user.roleId === 'number') return user.roleId === 3
  return user.roleName === '施工单位'
}

/** 校验输入：0-100 的整数，空值或非数字返回错误提示 */
export function validateProgressValue(raw: string, label: string): { ok: boolean; value: number; error: string } {
  const trimmed = raw.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return { ok: false, value: 0, error: `${label}需填写 0-100 的整数` }
  const value = Number(trimmed)
  if (value < 0 || value > 100) return { ok: false, value, error: `${label}需在 0-100 之间` }
  return { ok: true, value, error: '' }
}

/**
 * 构造后端 payload：把界面填写的累计值换算成本次增量。
 * 导出便于验证脚本复用，避免各处自行换算导致口径不一致。
 */
export function buildProgressPayload(proTypeId: number, updates: ProgressUpdateInput[]): ProgressUpdatePayload {
  return {
    proTypeId,
    items: updates.map(({ key, currentTotal, targetTotal }) => ({
      key,
      dayNum: Math.max(0, targetTotal - currentTotal),
      totalNum: targetTotal,
    })),
  }
}

type Notice = { text: string; ok: boolean }

/**
 * 目录刷新会重挂载路由子树，组件内 state 会丢失。
 * 这里只暂存一句纯文本结果（不存任何业务数据、不写 localStorage），由新挂载的组件消费一次。
 */
let pendingNotice: Notice | null = null

export function consumeProgressNotice(): Notice | null {
  const notice = pendingNotice
  pendingNotice = null
  return notice
}

export function clearProgressNotice(): void {
  pendingNotice = null
}

/** 写入服务器 → 重拉目录由服务器重建；不做任何本机缓存 */
export async function saveProgressValues(proTypeId: number, updates: ProgressUpdateInput[]): Promise<void> {
  if (!canEditProgress()) throw new Error('只有施工单位角色可以更新施工进度')

  const payload = buildProgressPayload(proTypeId, updates)
  if (payload.items.length === 0) throw new Error('没有可保存的进度项')
  if (payload.items.some((item) => !item.key)) throw new Error('进度项标识缺失，无法保存')

  await apiPost<void>('/api/progress/update', payload)

  pendingNotice = { text: '进度已保存，正在同步服务器数据', ok: true }
  requestCatalogRefresh()
}
