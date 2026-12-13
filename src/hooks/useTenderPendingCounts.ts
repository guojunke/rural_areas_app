import { useEffect, useState } from 'react'
import {
  fetchTenderPendingCount,
  type PendingMenuType,
} from '../services/pendingCounts'

export function useTenderPendingCounts(
  tenderIds: number[],
  menuType: PendingMenuType,
  demo: boolean,
): Record<number, number> {
  const [counts, setCounts] = useState<Record<number, number>>({})
  const tenderIdsKey = tenderIds.join(',')

  useEffect(() => {
    let active = true
    if (demo) return

    const ids = tenderIdsKey ? tenderIdsKey.split(',').map(Number) : []
    void Promise.all(ids.map(async (tenderId) => ({
      tenderId,
      count: await fetchTenderPendingCount(tenderId, menuType),
    }))).then((entries) => {
      if (!active) return
      setCounts(Object.fromEntries(entries.map(({ tenderId, count }) => [tenderId, count])))
    }).catch(() => {
      if (active) setCounts({})
    })

    return () => {
      active = false
    }
  }, [demo, menuType, tenderIdsKey])

  return demo ? {} : counts
}
