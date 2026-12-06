import type { ProjectTypeRow } from '../constant/rural_areas-data'

/** 地图坐标：与首页口径一致，longitude 为经度、dimension 为纬度 */
export type GeoPosition = { lng: number; lat: number }

const STORAGE_KEY = 'biyang.engineering.positions'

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

/** 读取工程坐标：优先本机更新记录，其次静态数据；无有效坐标返回 null */
export function engineeringPosition(row: ProjectTypeRow): GeoPosition | null {
  const override = readOverrides()[String(row.id)]
  if (override) return override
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
