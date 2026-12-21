import type { ProjectTypeRow } from '../constant/rural_areas-data'
import { readSession } from './session'
import { updateEngineeringPosition } from './engineeringUpdate'

/** 地图坐标：与首页口径一致，longitude 为经度、dimension 为纬度 */
export type GeoPosition = { lng: number; lat: number }

/** 后端下发的工程量点位（dimension=经度 / longitude=纬度，已在 homeApi 里归一） */
export type ApiGeoPoint = GeoPosition & {
  id: number | string
  name: string
  type: string
  tenderId?: number | null
  projectId?: number | null
}

/** 后端地理位置缓存：首页位置服务使用，按登录账号隔离 */
const API_POINTS_KEY = 'biyang.engineering.apiPositions.v1'

type ApiPointsCache = {
  account: string
  points: ApiGeoPoint[]
}

function currentAccount(): string {
  return readSession()?.user.account ?? ''
}

function validPoint(value: unknown): value is ApiGeoPoint {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<ApiGeoPoint>
  return (typeof p.id === 'number' || typeof p.id === 'string')
    && Number.isFinite(p.lng) && Number.isFinite(p.lat)
    && typeof p.name === 'string' && typeof p.type === 'string'
}

/**
 * 保存后端下发的全部工程量坐标。缓存按账号隔离，切换账号后旧账号的点位不会被读到。
 */
export function cacheApiPositions(points: ApiGeoPoint[]): number {
  const safe = points.filter(validPoint)
  try {
    window.localStorage.setItem(API_POINTS_KEY, JSON.stringify({
      account: currentAccount(),
      points: safe,
    } satisfies ApiPointsCache))
  } catch {
    // 隐私模式下忽略存储失败
  }
  return safe.length
}

/** 读取当前账号的后端点位缓存；账号不一致时返回空，避免跨账号数据串用 */
export function readApiPoints(): ApiGeoPoint[] {
  try {
    const raw = window.localStorage.getItem(API_POINTS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return []
    const cache = parsed as Partial<ApiPointsCache>
    if (cache.account !== currentAccount() || !Array.isArray(cache.points)) return []
    return cache.points.filter(validPoint)
  } catch {
    return []
  }
}

/** 位置写入服务器后同步首页点位缓存，保证首页地图也能立即拿到新坐标 */
function syncApiPoint(row: ProjectTypeRow, position: GeoPosition): void {
  const points = readApiPoints()
  const next: ApiGeoPoint = {
    id: row.id, name: row.name, type: row.type,
    tenderId: row.tender_id, projectId: row.project_id,
    lng: position.lng, lat: position.lat,
  }
  const index = points.findIndex((point) => String(point.id) === String(row.id))
  if (index >= 0) points[index] = next
  else points.push(next)
  try {
    window.localStorage.setItem(API_POINTS_KEY, JSON.stringify({
      account: currentAccount(), points,
    } satisfies ApiPointsCache))
  } catch {
    // 隐私模式下忽略存储失败
  }
}

/**
 * 读取工程坐标：以服务器整树写入的运行时行为准（catalogApi 已把线上
 * dimension=经度 / longitude=纬度 交换成前端 longitude=经度 / dimension=纬度）；
 * 整树未带坐标时回落到首页位置服务的后端点位缓存。
 *
 * 不再读取任何「本机手动定位覆盖」——位置更新统一写 POST /api/projectType/update。
 */
export function engineeringPosition(row: ProjectTypeRow): GeoPosition | null {
  const lng = Number(row.longitude)
  const lat = Number(row.dimension)
  if (Number.isFinite(lng) && Number.isFinite(lat) && lng !== 0 && lat !== 0) return { lng, lat }
  const apiPoint = readApiPoints().find((point) => String(point.id) === String(row.id))
  if (apiPoint) return { lng: apiPoint.lng, lat: apiPoint.lat }
  return null
}

/**
 * 更新工程坐标：统一走 POST /api/projectType/update 写服务器，成功后即时同步
 * 运行时行与首页点位缓存；不触发目录整树重拉、不刷新当前页面。
 * 不再写本机坐标覆盖、不再做本机持久化。
 */
export async function saveEngineeringPosition(row: ProjectTypeRow, position: GeoPosition): Promise<GeoPosition> {
  await updateEngineeringPosition(row, position)
  syncApiPoint(row, position)
  return position
}
