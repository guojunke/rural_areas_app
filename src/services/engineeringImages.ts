/**
 * 工程图片：初始读取库内附件，上传优先走后端接口，未登录/未连接后端时本机持久化。
 *
 * 后端契约（prompts/rural_areas_API梳理.md）：
 * - POST /api/projectType/uploadPositionIcon  multipart：重复 files + proTypeId
 * - GET  /api/projectType/getPositionIconList 返回 roadIconList: [fileName]
 * - GET  /file/download?fileName=xxx          免鉴权，可直接显示
 * 请求统一走 apiClient：自动带登录 JWT、解析响应信封、401 时跳登录页。
 */
import { assetUrl } from '../constant/business'
import { DB_DATA, type ProjectTypeRow } from '../constant/rural_areas-data'
import { apiGet, apiToken, apiUpload, apiUrl } from './apiClient'
import { compressImage, MAX_IMAGE_SIZE } from './imageFiles'

export type EngineeringImage = {
  id: string
  name: string
  url: string
  size: number
  source: 'library' | 'local'
  createdAt: string
}

export type EngineeringUploadResult = {
  images: EngineeringImage[]
  synced: boolean
  message: string
}

type StoredImage = {
  id: string
  name: string
  dataUrl: string
  size: number
  createdAt: string
}
type StoredMap = Record<string, StoredImage[]>

const STORAGE_KEY = 'biyang.engineering.images.v1'
const MAX_IMAGE_COUNT = 9
const MAX_LOCAL_BYTES = 3.5 * 1024 * 1024

export const ENGINEERING_IMAGE_LIMITS = { maxSize: MAX_IMAGE_SIZE, maxCount: MAX_IMAGE_COUNT }

/** 登录后拿到 JWT 才请求后端接口；演示登录或未登录时图片只保存在本机 */
export function imageApiEnabled(): boolean {
  return Boolean(apiToken())
}

function fileUrl(fileName: string): string {
  if (/^(https?:|data:|blob:)/i.test(fileName)) return assetUrl(fileName)
  return apiUrl(`/file/download?fileName=${encodeURIComponent(fileName)}`)
}

function isStoredImage(value: unknown): value is StoredImage {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<StoredImage>
  return typeof row.id === 'string'
    && typeof row.name === 'string'
    && typeof row.dataUrl === 'string'
    && row.dataUrl.startsWith('data:image/')
    && typeof row.size === 'number'
    && typeof row.createdAt === 'string'
}

function readStored(): StoredMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: StoredMap = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value)) result[key] = value.filter(isStoredImage)
    }
    return result
  } catch {
    return {}
  }
}

function writeStored(map: StoredMap): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
    return true
  } catch {
    return false
  }
}

function toLibraryImage(id: number | string): EngineeringImage {
  return {
    id: `library-${id}`,
    name: '',
    url: '',
    size: 0,
    source: 'library',
    createdAt: '',
  }
}

/** 把本机保存的图片放回内存附件表，使资料页与首页轮播也可见 */
export function hydrateEngineeringImages(row: ProjectTypeRow): void {
  const stored = readStored()[String(row.id)] ?? []
  for (const image of stored) {
    const exists = DB_DATA.file_attachment.some((item) => (
      item.business_type === 'project_type_icon'
      && item.business_id === row.id
      && item.stored_path === image.dataUrl
    ))
    if (exists) continue
    DB_DATA.file_attachment.unshift({
      id: -(Date.now() + Math.floor(Math.random() * 1000)),
      business_type: 'project_type_icon',
      business_id: row.id,
      file_name: image.name,
      stored_path: image.dataUrl,
      file_size: image.size,
      content_type: 'image/jpeg',
      gmt_create: image.createdAt,
    })
  }
}

/** 初始状态：本机新增图片在前，其后是库里已有的图片 */
export function listEngineeringImages(row: ProjectTypeRow): EngineeringImage[] {
  const stored = readStored()[String(row.id)] ?? []
  const localImages: EngineeringImage[] = stored.map((image) => ({
    id: image.id,
    name: image.name,
    url: image.dataUrl,
    size: image.size,
    source: 'local',
    createdAt: image.createdAt,
  }))
  const libraryImages: EngineeringImage[] = DB_DATA.file_attachment
    .filter((item) => (
      item.business_type === 'project_type_icon'
      && item.business_id === row.id
      && /^image\//i.test(item.content_type ?? '')
    ))
    .sort((a, b) => b.gmt_create.localeCompare(a.gmt_create))
    .map((item) => ({
      ...toLibraryImage(item.id),
      name: item.file_name,
      url: assetUrl(item.stored_path),
      size: item.file_size ?? 0,
      createdAt: item.gmt_create,
    }))
  const localUrls = new Set(localImages.map((image) => image.url))
  return [...localImages, ...libraryImages.filter((image) => !localUrls.has(image.url))]
}

type PositionIconNode = { id?: number; roadIconList?: string[]; greenIconList?: string[] }

/** 接口可用时读取库内已上传图片；失败静默降级到 mock 附件数据 */
export async function fetchRemoteEngineeringImages(row: ProjectTypeRow): Promise<EngineeringImage[]> {
  if (!imageApiEnabled()) return []
  try {
    const payload = await apiGet<unknown>('/api/projectType/getPositionIconList', {
      projectId: row.project_id,
      tenderId: row.tender_id,
    })
    if (!Array.isArray(payload)) return []

    const nodes: PositionIconNode[] = []
    for (const project of payload as Array<{ tendersVoList?: Array<{ projectTypePositionList?: PositionIconNode[] }> }>) {
      for (const tender of project?.tendersVoList ?? []) {
        nodes.push(...(tender?.projectTypePositionList ?? []))
      }
    }
    const matched = nodes.find((node) => Number(node.id) === row.id)
    const fileNames = matched?.roadIconList ?? matched?.greenIconList ?? []
    return fileNames.map((fileName, index) => ({
      id: `remote-${row.id}-${index}-${fileName}`,
      name: fileName,
      url: fileUrl(fileName),
      size: 0,
      source: 'library',
      createdAt: '',
    }))
  } catch {
    return []
  }
}

/**
 * 上传图片：接口可用时同步到数据库、仅内存回显（刷新后由接口读取，避免重复）；
 * 未配置接口或同步失败时写入本机持久化，保证当前环境也能完整回显。
 */
export async function uploadEngineeringImages(row: ProjectTypeRow, files: File[]): Promise<EngineeringUploadResult> {
  const room = MAX_IMAGE_COUNT - listEngineeringImages(row).length
  if (room <= 0) throw new Error(`最多上传 ${MAX_IMAGE_COUNT} 张图片`)

  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length === 0) throw new Error('请选择图片文件')
  const oversized = images.find((file) => file.size > MAX_IMAGE_SIZE)
  if (oversized) throw new Error('单张图片不能超过 10 MB')
  const accepted = images.slice(0, room)

  const dataUrls = await Promise.all(accepted.map(compressImage))
  const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const storedImages: StoredImage[] = dataUrls.map((dataUrl, index) => ({
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    name: accepted[index].name || `工程照片_${index + 1}.jpg`,
    dataUrl,
    size: accepted[index].size,
    createdAt,
  }))

  let synced = false
  let detail = ''
  if (imageApiEnabled()) {
    try {
      const form = new FormData()
      accepted.forEach((file) => form.append('files', file))
      form.append('proTypeId', String(row.id))
      await apiUpload('/api/projectType/uploadPositionIcon', form)
      synced = true
    } catch (error) {
      detail = error instanceof Error ? error.message : '网络异常'
    }
  }

  if (!synced) {
    const map = readStored()
    const key = String(row.id)
    const existing = map[key] ?? []
    const totalBytes = Object.values(map).reduce((sum, list) => (
      sum + list.reduce((size, image) => size + image.dataUrl.length, 0)
    ), 0) + storedImages.reduce((sum, image) => sum + image.dataUrl.length, 0)
      - existing.reduce((sum, image) => sum + image.dataUrl.length, 0)
    if (totalBytes > MAX_LOCAL_BYTES) {
      throw new Error('本机存储空间不足，请先删除部分已上传图片')
    }
    map[key] = [...storedImages, ...existing]
    if (!writeStored(map)) throw new Error('本机存储写入失败，请检查浏览器隐私设置')
  }

  storedImages.forEach((image, index) => {
    DB_DATA.file_attachment.unshift({
      id: -(Date.now() + index + Math.floor(Math.random() * 1000)),
      business_type: 'project_type_icon',
      business_id: row.id,
      file_name: image.name,
      stored_path: image.dataUrl,
      file_size: image.size,
      content_type: accepted[index].type || 'image/jpeg',
      gmt_create: createdAt,
    })
  })

  const resultImages: EngineeringImage[] = storedImages.map((image) => ({
    id: image.id,
    name: image.name,
    url: image.dataUrl,
    size: image.size,
    source: 'local',
    createdAt: image.createdAt,
  }))

  const prefix = `已上传 ${resultImages.length} 张图片`
  const overflow = images.length > room ? `，已达 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张` : ''
  const message = synced
    ? `${prefix}，已同步到数据库${overflow}`
    : imageApiEnabled()
      ? `${prefix}，但数据库同步失败（${detail}），已保存在本机${overflow}`
      : `${prefix}，已保存在本机；连接后端后将自动同步到数据库${overflow}`

  return { images: resultImages, synced, message }
}

/** 删除本机图片；库内图片为只读，避免误删后端数据 */
export function removeEngineeringImage(row: ProjectTypeRow, image: EngineeringImage): boolean {
  if (image.source !== 'local') return false
  const map = readStored()
  const key = String(row.id)
  map[key] = (map[key] ?? []).filter((item) => item.id !== image.id)
  if (!writeStored(map)) return false
  const index = DB_DATA.file_attachment.findIndex((item) => (
    item.business_type === 'project_type_icon'
    && item.business_id === row.id
    && item.stored_path === image.url
  ))
  if (index >= 0) DB_DATA.file_attachment.splice(index, 1)
  return true
}
