/**
 * 里程碑（仅查询）：GET /api/milestone/list 分页拉取全部记录。
 * 每个里程碑对应一张图片（imageName），通过 /file/download?fileName= 访问；
 * 后端按 gmt_create、id 倒序返回，前端再按同规则兜底排序，保证最新创建的在前。
 */
import { apiGet, apiFileUrl } from './apiClient'

export type MilestoneItem = {
  id: number
  title: string
  remark: string | null
  /** 里程碑图片文件名（businessType=milestone_image） */
  imageName: string | null
  gmtCreate: string
  gmtModified: string
}

type MilestoneVo = {
  id?: number | null
  title?: string | null
  remark?: string | null
  imageName?: string | null
  gmtCreate?: string | null
  gmtModified?: string | null
}

type MilestonePage = {
  dataList?: MilestoneVo[] | null
  total?: number | null
}

/** 后端默认 pageSize 上限为 100 */
const PAGE_SIZE = 100

function text(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  return typeof value === 'string' ? value : String(value)
}

function toItem(row: MilestoneVo): MilestoneItem {
  return {
    id: Number(row.id),
    title: text(row.title) ?? '未命名里程碑',
    remark: text(row.remark),
    imageName: text(row.imageName),
    gmtCreate: text(row.gmtCreate) ?? '',
    gmtModified: text(row.gmtModified) ?? '',
  }
}

/** 里程碑图片访问地址；无图片时返回 null */
export function milestoneImageUrl(item: MilestoneItem): string | null {
  if (!item.imageName) return null
  return apiFileUrl(item.imageName)
}

/** 查询全部里程碑：按创建日期倒序（最新创建在前） */
export async function listAllMilestones(): Promise<MilestoneItem[]> {
  const rows: MilestoneItem[] = []
  const seen = new Set<number>()
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY

  while (rows.length < total) {
    const page = await apiGet<MilestonePage>('/api/milestone/list', {
      pageNum,
      pageSize: PAGE_SIZE,
    })
    const list = Array.isArray(page?.dataList) ? page.dataList : []
    const fresh = list
      .map(toItem)
      .filter((item) => Number.isFinite(item.id) && !seen.has(item.id))
    if (fresh.length === 0) break
    fresh.forEach((item) => seen.add(item.id))
    rows.push(...fresh)
    const reported = Number(page?.total)
    total = Number.isFinite(reported) ? reported : rows.length
    if (list.length < PAGE_SIZE) break
    pageNum += 1
  }

  return rows.sort((a, b) => {
    const diff = b.gmtCreate.localeCompare(a.gmtCreate)
    return diff !== 0 ? diff : b.id - a.id
  })
}
