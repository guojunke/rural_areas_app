import { apiGet } from './apiClient'

export type PendingMenuType =
  | 'constructionLog'
  | 'supervisionLog'
  | 'supervisorNotice'
  | 'nodeApproval'

export type PendingCounts = Record<PendingMenuType, number>

type PendingCountData = {
  counts: Partial<PendingCounts>
}

const EMPTY_COUNTS: PendingCounts = {
  constructionLog: 0,
  supervisionLog: 0,
  supervisorNotice: 0,
  nodeApproval: 0,
}

/** 查询当前账号在全部标段或指定标段、菜单的待处理数量。 */
export async function fetchPendingCounts(
  tenderId?: number,
  menuType?: PendingMenuType,
): Promise<PendingCounts> {
  const data = await apiGet<PendingCountData>('/api/pendingCount', { tenderId, menuType })
  return {
    ...EMPTY_COUNTS,
    ...data.counts,
  }
}

/** 查询指定标段、指定菜单的待处理数量。 */
export async function fetchTenderPendingCount(
  tenderId: number,
  menuType: PendingMenuType,
): Promise<number> {
  const counts = await fetchPendingCounts(tenderId, menuType)
  return counts[menuType] ?? 0
}
