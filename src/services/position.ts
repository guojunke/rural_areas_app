import type { ProjectTypeRow } from '../constant/rural_areas-data'
import { readSession } from './session'

/** 地图坐标：与首页口径一致，longitude 为经度、dimension 为纬度 */
export type GeoPosition = { lng: number; lat: number }

/** 后端下发的工程量点位（dimension=经度 / longitude=纬度，已在 homeApi 里归一） */
export type ApiGeoPoint = GeoPosition & {
  id: number | string
  name: string
  type: string
}

const STORAGE_KEY = 'biyang.engineering.positions'
/** 后端地理位置缓存：与上面的「本机手动定位」分开存放，按登录账号隔离 */
const API_POINTS_KEY = 'biyang.engineering.apiPositions.v1'

type ApiPointsCache = {
  account: string
  points: ApiGeoPoint[]
}

function currentAccount(): string {
  return readSession()?.user.account ?? ''
}

function readOverrides(): Record<string, GeoPosition> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, GeoPosition> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue
      const candidate = value as Partial<GeoPosition>
      const lng = Number(candidate.lng)
      const lat = Number(candidate.lat)
      if (Number.isFinite(lng) && Number.isFinite(lat)) result[key] = { lng, lat }
    }
    return result
  } catch {
    return {}
  }
}

function writeOverrides(overrides: Record<string, GeoPosition>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // 隐私模式下忽略存储失败，当前会话内的内存数据仍会更新
  }
}

function validPoint(value: unknown): value is ApiGeoPoint {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<ApiGeoPoint>
  return (typeof p.id === 'number' || typeof p.id === 'string')
    && Number.isFinite(p.lng) && Number.isFinite(p.lat)
    && typeof p.name === 'string' && typeof p.type === 'string'
}

/**
 * 保存后端下发的全部工程量坐标。缓存按账号隔离，切换账号后旧账号的点位不会被读到；
 * 本机手动定位记录（STORAGE_KEY）保持独立且优先级更高，其它页面行为不变。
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

/**
 * 读取工程坐标：本机手动定位 > 后端下发点位 > 静态数据。
 * 无有效坐标返回 null。
 */
export function engineeringPosition(row: ProjectTypeRow): GeoPosition | null {
  const override = readOverrides()[String(row.id)]
  if (override) return override
  const apiPoint = readApiPoints().find((point) => String(point.id) === String(row.id))
  if (apiPoint) return { lng: apiPoint.lng, lat: apiPoint.lat }
  const lng = Number(row.longitude)
  const lat = Number(row.dimension)
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng === 0 || lat === 0) return null
  return { lng, lat }
}

/**
 * 保存工程坐标：同步内存数据与本机记录，首页点位、详情地图即时生效。
 * 后端 /api/projectType/update 的 DTO 暂不含坐标字段，接口就绪后只需替换本函数的持久化实现。
 */
export function saveEngineeringPosition(row: ProjectTypeRow, position: GeoPosition): GeoPosition {
  const overrides = readOverrides()
  overrides[String(row.id)] = position
  writeOverrides(overrides)
  row.longitude = String(position.lng)
  row.dimension = String(position.lat)
  return position
}
