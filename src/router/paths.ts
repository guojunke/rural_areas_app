/** 下钻链路路径：标段列表 → 标段下工程列表 → 工程详情 */

/** 标段下工程列表；type 为空表示展示该标段全部工程 */
export function tenderEngineeringPath(tenderId: number | string, type?: string): string {
  const base = `/tenders/${tenderId}/engineering`
  return type ? `${base}?type=${encodeURIComponent(type)}` : base
}

/** 工程详情；附带标段/类型上下文，便于详情页按原路径生成面包屑 */
export function engineeringDetailPath(id: number, tenderId?: number, type?: string): string {
  const params = new URLSearchParams()
  if (tenderId != null) params.set('tender', String(tenderId))
  if (type) params.set('type', type)
  const query = params.toString()
  return query ? `/engineering/${id}?${query}` : `/engineering/${id}`
}

/** 按工程类型筛选的标段列表 */
export function tenderListPath(type?: string): string {
  return type ? `/tenders?type=${encodeURIComponent(type)}` : '/tenders'
}
