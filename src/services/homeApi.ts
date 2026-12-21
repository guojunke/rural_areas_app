/**
 * 首页实时数据层。
 *
 * 字段契约来自线上 API 网关 http://8.153.180.201:8082 实测（2026-12-06），
 * 与本地 rural_areas 代码 / docs/api-contract.md 的版本有差异，务必以线上为准：
 *
 * - GET /api/video/listVideoData?  { errorCode:"0", data:{dataList:[...],total} }
 *     行：{ id, gmtCreate, title, type, remark, fileNameList: string[] }
 *     ★ type 实测为「是否app显示」标志，值 "是" / "否"（服务端也支持 ?type=是 过滤）。
 *       本地代码版本里 type 是"施工技术及要求 / 现场视频及图片"，两者不是同一套后端。
 *     ★ fileNameList 里的文件名拼 /file/download?fileName= 即可展示，该路径免鉴权。
 *
 * - GET /api/tender/getTendersList
 *     [{ id, tenderName, projectId, projectTypeList: [工程量行] }]
 *     工程量行含 dimension（经度）/ longitude（纬度）——PC 原系统
 *     new AMap.LngLat(item.dimension, item.longitude) 可确认，后端实体注释一致。
 *
 * - GET /api/progress/getTenderProgressList?projectId=&tenderId=
 *     [{ name, type, projectTypes:[{ type, detailProcess:{ proTypeId, items:[{ totalNum, ... }] } }] }]
 *     totalNum 为累计进度（百分比），即原 mock 数据里的 total_num。
 *
 * 所有业务接口需要 token 头，鉴权失败是 HTTP 200 + errorCode:"401"（apiClient 统一处理）。
 */
import { ENGINEERING_TYPE_LABELS, engineeringTypeLabel } from '../constant/business'
import type { MediaItem } from '../components/media'
import { apiGet, apiUrl } from './apiClient'
import { averageProgress } from './progress'
import { cacheApiPositions, type ApiGeoPoint } from './position'

/** 通用分页信封 */
type Page<T> = { dataList: T[]; total: number }

/** 现场影音行（线上实测字段） */
export type VideoRow = {
  id: number
  gmtCreate?: string | null
  title?: string | null
  /** 线上为「是否app显示」："是" / "否"；兼容后续新增的显式字段 */
  type?: string | null
  remark?: string | null
  fileNameList?: string[] | null
  [key: string]: unknown
}

/** 标段下的工程量行（只取首页需要的字段） */
export type ApiProjectTypeRow = {
  id: number
  name?: string | null
  type?: string | null
  typeName?: string | null
  dimension?: string | null
  longitude?: string | null
  environmentImageList?: string[] | null
  drawingImageList?: string[] | null
  recheckReportList?: string[] | null
}

/** 标段行 */
export type ApiTenderRow = {
  id: number
  tenderName?: string | null
  projectId?: number | null
  projectTypeList?: ApiProjectTypeRow[] | null
}

/** 进度分组 */
export type ApiProgressGroup = {
  name?: string | null
  type?: string | null
  projectTypes?: Array<{
    type?: string | null
    typeName?: string | null
    detailProcess?: {
      proTypeId?: number | null
      items?: Array<{ key?: string; label?: string; totalNum?: number | string | null }> | null
    } | null
  }> | null
}

/** 首页整体进度的一行（按工程类型聚合，不区分标段） */
export type TypeProgress = {
  code: string
  label: string
  progress: number
  /** 参与计算的工序节点数 */
  count: number
  /** 参与计算的工程量数 */
  engineeringCount: number
}

/**
 * 现场影音「是否 App 显示」判定。
 *
 * 线上实测只有 type 字段承载该含义（"是"/"否"）；为便于后期调整，
 * 优先读取可能出现的显式字段，再回退到 type。真值集合集中在这里配置。
 * 缺字段或字段不是是否标志时返回 false，避免把「否」的数据误渲染进轮播。
 */
export const VIDEO_APP_DISPLAY_FIELDS = ['isApp', 'appShow', 'showInApp', 'isShowApp', 'type'] as const
const APP_DISPLAY_TRUTHY = new Set(['是', '1', 'true', 'y', 'yes', '显示', 'app', 'on'])
/** type 作为是否标志时允许出现的值；其它枚举文案（如"现场视频及图片"）跳过 */
const FLAG_TEXTS = new Set(['是', '否', '0', '1', 'true', 'false', 'y', 'n', 'yes', 'no', 'on', 'off'])

export function isVideoAppDisplayed(row: VideoRow): boolean {
  for (const field of VIDEO_APP_DISPLAY_FIELDS) {
    const raw = row[field]
    if (raw === undefined || raw === null || raw === '') continue
    if (typeof raw === 'boolean') return raw
    if (typeof raw === 'number') return raw === 1
    const text = String(raw).trim().toLowerCase()
    if (field === 'type' && !FLAG_TEXTS.has(text)) continue
    return APP_DISPLAY_TRUTHY.has(text)
  }
  return false
}

const VIDEO_EXTENSION = /\.(mp4|webm|mov|m4v|avi|mkv|ogv|3gp)(?:[?#]|$)/i

function mediaKind(fileName: string): 'image' | 'video' {
  return VIDEO_EXTENSION.test(fileName) ? 'video' : 'image'
}

/**
 * 轮播图：拉取现场影音，只渲染「是否app显示 = 是」的记录所带附件。
 * 返回空数组是有效结果（例如线上目前只有 type="否" 的记录），不应回落到 mock。
 */
export async function fetchCarouselMedia(limit = 3): Promise<MediaItem[]> {
  const page = await apiGet<Page<VideoRow>>('/api/video/listVideoData', { pageNum: 1, pageSize: 100 })
  const rows = Array.isArray(page?.dataList) ? [...page.dataList] : []
  rows.sort((a, b) => (b.gmtCreate ?? '').localeCompare(a.gmtCreate ?? ''))

  const items: MediaItem[] = []
  for (const row of rows) {
    if (!isVideoAppDisplayed(row)) continue
    const files = Array.isArray(row.fileNameList) ? row.fileNameList : []
    for (const fileName of files) {
      if (typeof fileName !== 'string' || !fileName.trim()) continue
      items.push({
        url: apiUrl(`/file/download?fileName=${encodeURIComponent(fileName)}`),
        kind: mediaKind(fileName),
        alt: row.title || row.remark || '现场影音',
        businessType: 'video',
        businessId: row.id,
      })
    }
  }
  return items.slice(0, limit)
}

/**
 * 整体进度算法：目前沿用原 ProgressBars 的口径——某类型下所有工程量、
 * 所有工序的累计进度（totalNum）取算术平均并四舍五入。
 * 需求明确「算法待确定，不是简单的加减乘除」，所以单独留一个可替换的函数，
 * 后续调整只需改这里，不改数据抓取与渲染。
 */
export function overallProgressAlgorithm(values: number[]): number {
  return averageProgress(values)
}

/**
 * 整体进度：遍历所有标段拉取进度，汇总全部工程量（不区分标段），按工程类型聚合。
 * 单个标段失败（无数据 / 数据范围权限）只跳过该标段，不影响其它标段汇总。
 */
export async function fetchOverallProgress(): Promise<TypeProgress[]> {
  const tenders = await apiGet<ApiTenderRow[]>('/api/tender/getTendersList')
  const list = Array.isArray(tenders) ? tenders : []

  const settled = await Promise.allSettled(
    list
      .filter((tender) => tender.projectId != null && tender.id != null)
      .map((tender) => apiGet<ApiProgressGroup[]>('/api/progress/getTenderProgressList', {
        projectId: tender.projectId as number,
        tenderId: tender.id,
      })),
  )

  /** code -> 工序累计进度值 */
  const values = new Map<string, number[]>()
  /** code -> 工程量 id 集合（按 proTypeId 去重） */
  const engineeringIds = new Map<string, Set<number>>()
  /** code -> 中文名（优先用后端返回的 typeName/name） */
  const labels = new Map<string, string>()

  for (const result of settled) {
    if (result.status !== 'fulfilled' || !Array.isArray(result.value)) continue
    for (const group of result.value) {
      const groupCode = group.type || 'OTHER'
      if (!labels.has(groupCode) && group.name) {
        labels.set(groupCode, group.name)
      }
      for (const item of group.projectTypes ?? []) {
        const code = item.type || groupCode
        if (!labels.has(code) && item.typeName) labels.set(code, item.typeName)
        const ids = engineeringIds.get(code) ?? new Set<number>()
        if (item.detailProcess?.proTypeId != null) ids.add(Number(item.detailProcess.proTypeId))
        engineeringIds.set(code, ids)

        const bucket = values.get(code) ?? []
        for (const step of item.detailProcess?.items ?? []) {
          const value = Number(step.totalNum)
          if (Number.isFinite(value)) bucket.push(value)
        }
        if (bucket.length > 0) values.set(code, bucket)
      }
    }
  }

  return Array.from(values.entries())
    .map(([code, nums]) => ({
      code,
      label: labels.get(code) || ENGINEERING_TYPE_LABELS[code] || engineeringTypeLabel(code),
      progress: overallProgressAlgorithm(nums),
      count: nums.length,
      engineeringCount: engineeringIds.get(code)?.size ?? 0,
    }))
    .sort((a, b) => b.progress - a.progress)
}

/**
 * 位置服务：一次取回全部工程量，把有效坐标按后端语义
 * （dimension=经度 lng / longitude=纬度 lat）缓存下来，供地图读取。
 * 返回入库的有效点位数；坐标为 null 的工程量自动跳过。
 */
export async function fetchEngineeringPositions(): Promise<number> {
  const tenders = await apiGet<ApiTenderRow[]>('/api/tender/getTendersList')
  const points: ApiGeoPoint[] = []

  for (const tender of Array.isArray(tenders) ? tenders : []) {
    for (const row of tender.projectTypeList ?? []) {
      const lng = Number(row.dimension)
      const lat = Number(row.longitude)
      if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng === 0 || lat === 0) continue
      points.push({
        id: row.id,
        name: row.name || '工程量',
        type: row.type || 'OTHER',
        tenderId: tender.id ?? null,
        projectId: tender.projectId ?? null,
        lng,
        lat,
      })
    }
  }
  return cacheApiPositions(points)
}
