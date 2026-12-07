import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import { hasAMapKey, loadAMap } from '../services/amap'
import { engineeringPosition, readApiPoints, type GeoPosition } from '../services/position'
import './LocationMap.css'

export type MapPoint = {
  id: number | string
  name: string
  type: string
  lng: number
  lat: number
}

type LocationMapProps = {
  /** 不传时展示首页全部工程点位（含本机更新记录） */
  points?: MapPoint[]
  center?: [number, number]
  zoom?: number
  /** 初始化后是否自动定位到设备当前位置 */
  autoLocate?: boolean
  /** 定位后是否在东侧 500 米补充演示星标（首页保留，详情页关闭） */
  showNearbyStar?: boolean
  showLocateControl?: boolean
  onLocate?: (position: GeoPosition) => void
  compact?: boolean
  ariaLabel?: string
}

/**
 * 汇总有效坐标点：后端下发的全部工程量点位 + 静态工程量（含本机手动定位）。
 * 同 id 时手动定位优先；后端点位已按 dimension=经度 / longitude=纬度 归一。
 */
function collectPoints(): MapPoint[] {
  const points = new Map<string, MapPoint>()
  for (const point of readApiPoints()) {
    points.set(String(point.id), {
      id: point.id, name: point.name, type: point.type, lng: point.lng, lat: point.lat,
    })
  }
  for (const row of alive(DB_DATA.project_type)) {
    const position = engineeringPosition(row)
    if (!position) continue
    points.set(String(row.id), {
      id: row.id, name: row.name, type: row.type, lng: position.lng, lat: position.lat,
    })
  }
  return [...points.values()]
}

/** 沿指定方位计算地表距离后的经纬度坐标 */
function offsetCoordinates(lng: number, lat: number, distanceMeters: number, bearingDegrees: number): [number, number] {
  const earthRadius = 6_371_008.8
  const toRadians = (degrees: number) => degrees * Math.PI / 180
  const toDegrees = (radians: number) => radians * 180 / Math.PI
  const startLat = toRadians(lat)
  const startLng = toRadians(lng)
  const bearing = toRadians(bearingDegrees)
  const angularDistance = distanceMeters / earthRadius
  const targetLat = Math.asin(
    Math.sin(startLat) * Math.cos(angularDistance)
      + Math.cos(startLat) * Math.sin(angularDistance) * Math.cos(bearing),
  )
  const targetLng = startLng + Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(startLat),
    Math.cos(angularDistance) - Math.sin(startLat) * Math.sin(targetLat),
  )

  return [toDegrees(targetLng), toDegrees(targetLat)]
}

/** 红色五角星 SVG marker */
const STAR_ICON = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24">
    <path fill="#e63946" stroke="#fff" stroke-width="1.2" d="M12 2.2l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.6l-5.9 2.8 1.2-6.6L2.4 9.2l6.7-.9z"/>
   </svg>`,
)}`

/** 首页位置服务与工程详情共用的地图：点位、视野、定位行为均可由调用方配置 */
export default function LocationMap({
  points,
  center,
  zoom,
  autoLocate = true,
  showNearbyStar = true,
  showLocateControl = true,
  onLocate,
  compact = false,
  ariaLabel = '工程点位与当前位置地图',
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const geolocationRef = useRef<any>(null)
  const nearbyStarRef = useRef<any>(null)
  const [visible, setVisible] = useState(false)
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(hasAMapKey ? 'idle' : 'error')
  const [locating, setLocating] = useState(false)
  // 静态数据源或未传点位时只计算一次；调用方传入的点位数组请用 useMemo 稳定引用
  const currentPoints = useMemo(() => points ?? collectPoints(), [points])
  const [centerLng, centerLat] = center ?? [113.49, 32.98]
  const mapZoom = zoom ?? 12

  /** 调用高德定位插件锁定当前位置；失败时回到工程点位视野 */
  const locateCurrent = useCallback(() => {
    const geolocation = geolocationRef.current
    const map = mapRef.current
    if (!geolocation || !map) return
    const getPosition = geolocation.getCurrentPosition ?? geolocation.getCurrent
    if (typeof getPosition !== 'function') return
    setLocating(true)
    try {
      getPosition.call(geolocation, (status: string, result: any) => {
        // 定位是异步的：期间目录刷新可能重挂载组件并 destroy 地图。
        // 此时必须丢弃回调，否则 SDK 会在已销毁的 map 上执行并抛出
        // “Cannot read properties of undefined (reading 'getAllOverlays')”之类的内部异常。
        if (mapRef.current !== map) return
        setLocating(false)
        try {
          if (status !== 'complete' || !result?.position) {
            if (currentPoints.length > 0) map.setFitView()
            return
          }
          const position = result.position
          if (!Number.isFinite(position.lng) || !Number.isFinite(position.lat)) return
          map.setCenter([position.lng, position.lat])
          map.setZoom(14)
          onLocate?.({ lng: position.lng, lat: position.lat })
          nearbyStarRef.current?.setMap(null)
          nearbyStarRef.current = null
          if (!showNearbyStar) return
          const nearbyPosition = offsetCoordinates(position.lng, position.lat, 500, 90)
          const markerSize = 20
          const nearbyStar = new window.AMap.Marker({
            position: nearbyPosition,
            map,
            zIndex: 200,
            offset: new window.AMap.Pixel(-markerSize / 2, -markerSize / 2),
            icon: new window.AMap.Icon({
              size: new window.AMap.Size(markerSize, markerSize),
              image: STAR_ICON,
              imageSize: new window.AMap.Size(markerSize, markerSize),
            }),
            title: '距当前位置东侧约500米',
          })
          nearbyStarRef.current = nearbyStar
        } catch {
          // 第三方 SDK 在地图销毁期抛出的异常不应冒泡成未处理的 Promise rejection
        }
      })
    } catch {
      if (mapRef.current === map) setLocating(false)
    }
  }, [currentPoints, showNearbyStar, onLocate])

  // 进入可视区域才初始化地图
  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '120px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || !hasAMapKey || !containerRef.current || mapRef.current) return
    let cancelled = false
    setMapState('loading')

    loadAMap()
      .then(() => {
        if (cancelled || !containerRef.current || !window.AMap || mapRef.current) return
        const AMap = window.AMap
        const map = new AMap.Map(containerRef.current, {
          zoom: mapZoom,
          center: [centerLng, centerLat],
        })
        mapRef.current = map
        setMapState('ready')

        const infoWindow = new AMap.InfoWindow({ isCustom: true, offset: new AMap.Pixel(0, -28) })

        for (const point of currentPoints) {
          const marker = new AMap.Marker({
            position: [point.lng, point.lat],
            map,
            icon: new AMap.Icon({ size: new AMap.Size(28, 28), image: STAR_ICON, imageSize: new AMap.Size(28, 28) }),
            title: point.name,
          })
          marker.on('click', () => {
            infoWindow.setContent(
              `<div style="padding:10px 14px;background:#fff;border-radius:12px;box-shadow:0 8px 28px rgba(120,61,18,.16);font:14px/1.6 -apple-system,'PingFang SC',sans-serif;min-width:180px">` +
              `<strong style="color:#2b1a10">${point.name}</strong><br/>` +
              `<span style="color:#7c6556;font-size:12px">${engineeringTypeLabel(point.type)}</span></div>`,
            )
            infoWindow.open(map, [point.lng, point.lat])
          })
        }

        // 右下角定位控件：高德 Geolocation 插件提供定位能力，按钮自绘以保持主题一致
        const geolocation = new AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
          showButton: false,
          showMarker: true,
        })
        map.addControl(geolocation)
        geolocationRef.current = geolocation

        if (autoLocate) locateCurrent()
      })
      .catch(() => { if (!cancelled) setMapState('error') })

    return () => {
      cancelled = true
      nearbyStarRef.current?.setMap(null)
      nearbyStarRef.current = null
      try { mapRef.current?.destroy?.() } catch { /* SDK 销毁期内部异常不应冒泡 */ }
      mapRef.current = null
      geolocationRef.current = null
    }
  }, [visible, currentPoints, centerLng, centerLat, mapZoom, autoLocate, locateCurrent])

  return (
    <div className={`location-map${compact ? ' location-map--compact' : ''}`}>
      {/* 高德 SDK 独占容器：React 不渲染任何子节点，避免第三方重排 DOM 后卸载时 removeChild 冲突 */}
      <div className="location-map__canvas" ref={containerRef} aria-label={ariaLabel} />

      {/* 状态层与控件作为兄弟覆盖层，不参与地图容器的 DOM 管理 */}
      {!hasAMapKey ? (
        <div className="location-map__fallback" role="status">
          <div className="location-map__grid" aria-hidden="true" />
          <span className="location-map__pin" aria-hidden="true" />
          <p className="location-map__fallback-title">地图未配置</p>
          <p className="location-map__fallback-text">请配置 VITE_AMAP_KEY 后重启开发服务器。</p>
        </div>
      ) : mapState === 'error' ? (
        <div className="location-map__fallback" role="status">
          <div className="location-map__grid" aria-hidden="true" />
          <p className="location-map__fallback-title">地图加载失败</p>
          <p className="location-map__fallback-text">请检查网络连接与地图 Key 配置。</p>
        </div>
      ) : null}

      {hasAMapKey && (mapState === 'loading' || (visible && mapState === 'idle')) && (
        <p className="location-map__hint" role="status">正在加载地图…</p>
      )}

      {hasAMapKey && showLocateControl && mapState === 'ready' && (
        <button
          type="button"
          className={`location-map__locate${locating ? ' is-locating' : ''}`}
          onClick={locateCurrent}
          aria-label="锁定当前位置"
          title="锁定当前位置"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="3.2" />
            <circle cx="12" cy="12" r="8" strokeDasharray="3 2.4" />
            <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" />
          </svg>
        </button>
      )}
    </div>
  )
}
