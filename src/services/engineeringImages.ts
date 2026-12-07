/**
 * 工程图片：只读取服务器数据，不做任何本机缓存。
 *
 * 数据绑定链路（按后端真实层级）：
 *   /api/project/getBackendProjectIndex  →  项目区 → 标段 → 工程量整棵树
 *     每个工程量节点带 environmentImageList（现场照片）/ drawingImageList（设计图纸）
 *   /api/projectType/getPositionIconList  →  roadIconList（定位图标）
 *   CatalogProvider 统一把上述文件名映射到运行时 DB_DATA.file_attachment，
 *   business_type=project_type_icon、business_id=工程量 id、image_kind 区分来源，
 *   stored_path 为 /file/download?fileName= 的绝对地址（免鉴权，可直接作为图片 src）。
 *
 * 上传：POST /api/projectType/uploadImages（multipart）
 *   files（重复字段）/ proTypeId（工程量 id）/ category（environment | drawing）
 *   category 与整树两个图片列表一一对应；接口只返回成功、不返回文件名，
 *   因此成功后请求目录刷新，由服务器数据重建列表（不本机回显）。
 *   注意：/api/projectType/uploadPositionIcon 是定位图标（roadIconList）专用，不用于工程图片。
 *
 * 本模块不发起单独查询、不写 localStorage、不把本机 dataUrl 回显成图片、不回落 mock。
 */
import { assetUrl } from '../constant/business'
import { DB_DATA, type ProjectTypeRow } from '../constant/rural_areas-data'
import { apiToken, apiUpload } from './apiClient'
import { getCatalogMeta, requestCatalogRefresh } from './catalogStore'
import { MAX_IMAGE_SIZE } from './imageFiles'

/** 工程量图片来源分类，与后端字段一一对应 */
export type ImageKind = 'environment' | 'drawing' | 'icon'

/** 上传分类：对应后端 category 字段与整树 environmentImageList / drawingImageList */
export type UploadCategory = 'environment' | 'drawing'

export const IMAGE_KIND_LABELS: Record<ImageKind, string> = {
  environment: '现场照片',
  drawing: '设计图纸',
  icon: '定位图标',
}

export const UPLOAD_CATEGORY_LABELS: Record<UploadCategory, string> = {
  environment: '现场照片',
  drawing: '设计图纸',
}

export type EngineeringImage = {
  id: string
  name: string
  url: string
  size: number
  kind: ImageKind | null
  createdAt: string
}

export type EngineeringUploadResult = {
  message: string
}

const MAX_IMAGE_COUNT = 9

export const ENGINEERING_IMAGE_LIMITS = { maxSize: MAX_IMAGE_SIZE, maxCount: MAX_IMAGE_COUNT }

/**
 * 上传结果的一次性提示。刷新目录会重挂载路由子树，组件内的 useState 会丢失，
 * 因此把这句纯文本暂存在模块内存里，由新挂载的组件消费一次。
 * 注意：这里不存任何图片数据、不写 localStorage，与「不做本地缓存」无关。
 */
let pendingNotice: string | null = null

/** 组件挂载时读取并清除上传提示（一次性） */
export function consumeImageNotice(): string | null {
  const message = pendingNotice
  pendingNotice = null
  return message
}

/** 只有真实登录且服务器目录加载成功时才有工程图片；演示/回落态一律不显示本机假图 */
export function serverImagesAvailable(): boolean {
  return getCatalogMeta().mode === 'live'
}

/** 上传图片需要真实登录态（后端按 token 做数据范围校验） */
export function imageUploadEnabled(): boolean {
  return Boolean(apiToken()) && serverImagesAvailable()
}

/**
 * 读取该工程量绑定的服务器图片。返回空数组表示服务器暂无图片（有效结果），
 * 不会补入 mock 附件、不会读取任何本机缓存。
 */
export function listEngineeringImages(row: ProjectTypeRow): EngineeringImage[] {
  if (!serverImagesAvailable()) return []
  return DB_DATA.file_attachment
    .filter((item) => (
      item.business_type === 'project_type_icon'
      && item.business_id === row.id
      && /^image\//i.test(item.content_type ?? '')
    ))
    .map((item) => ({
      id: `server-${item.id}`,
      name: item.file_name,
      url: assetUrl(item.stored_path),
      size: item.file_size ?? 0,
      kind: item.image_kind ?? null,
      createdAt: item.gmt_create,
    }))
}

/**
 * 上传工程图片：只写服务器，不压缩、不生成本机 dataUrl、不做本地持久化。
 * category 决定图片进入整树的 environmentImageList 还是 drawingImageList。
 * 成功后通知 CatalogProvider 重新拉取整棵树，图片列表由服务器数据重建。
 */
export async function uploadEngineeringImages(
  row: ProjectTypeRow,
  files: File[],
  category: UploadCategory,
): Promise<EngineeringUploadResult> {
  if (!imageUploadEnabled()) throw new Error('请先登录后再上传工程图片')

  const room = MAX_IMAGE_COUNT - listEngineeringImages(row).length
  if (room <= 0) throw new Error(`最多上传 ${MAX_IMAGE_COUNT} 张图片`)

  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length === 0) throw new Error('请选择图片文件')
  const oversized = images.find((file) => file.size > MAX_IMAGE_SIZE)
  if (oversized) throw new Error('单张图片不能超过 10 MB')
  const accepted = images.slice(0, room)

  // 后端契约（线上 PC 端实测）：multipart 重复 files + proTypeId + category
  const form = new FormData()
  accepted.forEach((file) => form.append('files', file))
  form.append('proTypeId', String(row.id))
  form.append('category', category)
  await apiUpload('/api/projectType/uploadImages', form)

  const overflow = images.length > room ? `，已达 ${MAX_IMAGE_COUNT} 张上限，仅上传 ${room} 张` : ''
  const label = UPLOAD_CATEGORY_LABELS[category]
  const message = `已上传 ${accepted.length} 张「${label}」到服务器，正在刷新${overflow}`
  pendingNotice = message
  requestCatalogRefresh()
  return { message }
}
