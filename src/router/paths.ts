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

/**
 * 通用附件查看页：工程资料 / 知识库等任意附件都跳这里，复用 documents 页的预览与操作布局。
 * url 附件地址、fileName 展示名、back 返回来源路径、kind 分类（policy/standard/engineering）。
 */
export function attachmentViewerPath(params: {
  url: string
  fileName?: string
  back?: string
  kind?: string
}): string {
  const query = new URLSearchParams()
  query.set('url', params.url)
  if (params.fileName) query.set('name', params.fileName)
  if (params.back) query.set('back', params.back)
  if (params.kind) query.set('kind', params.kind)
  return `/viewer?${query.toString()}`
}

// 登录成功后固定跳首页，以下回跳地址校验逻辑暂时注释
// /** 登录后的回跳地址：只接受站内相对路径，避免开放重定向与 /login 自循环 */
// export function safeRedirect(target: string | null): string {
//   if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return '/'
//   if (target === '/login' || target.startsWith('/login?') || target.startsWith('/login#')) return '/'
//   return target
// }
