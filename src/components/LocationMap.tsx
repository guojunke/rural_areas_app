import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import { hasAMapKey, loadAMap } from '../services/amap'
import { engineeringPosition, readApiPoints, type GeoPosition } from '../services/position'
import { useCatalogVersion } from '../services/catalogStore'
import './LocationMap.css'

export type MapPoint = {
  id: number | string
  name: string
  type: string
  lng: number
  lat: number
  tenderId?: number | null
  projectId?: number | null
}

type LocationMapProps = {
  /** 不传时展示首页全部工程点位（含本机更新记录） */
  points?: MapPoint[]
  /** 只展示该标段下的点位；不传不过滤（详情页 / 总览） */
  tenderId?: number | null
  center?: [number, number]
  zoom?: number
  /** 初始化后是否自动定位到设备当前位置 */
  autoLocate?: boolean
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
      id: point.id, name: point.name, type: point.type,
      tenderId: point.tenderId ?? null, projectId: point.projectId ?? null,
      lng: point.lng, lat: point.lat,
    })
  }
  for (const row of alive(DB_DATA.project_type)) {
    const position = engineeringPosition(row)
    if (!position) continue
    points.set(String(row.id), {
      id: row.id, name: row.name, type: row.type,
      tenderId: row.tender_id, projectId: row.project_id,
      lng: position.lng, lat: position.lat,
    })
  }
  return [...points.values()]
}

/** 各工程类型对应的 marker 内联 SVG 路径（data URL 内不解析 CSS 变量） */
const TYPE_MARKER_PATHS: Record<string, string> = {
  ROAD: 'M8 3.5 5 20.5M16 3.5l3 17M12 5v2.5M12 11v2.5M12 17v2.5',
  BRIDGE: 'M3 15c3.6-6.5 6.2-9 9-9s5.4 2.5 9 9M3 18h18M7 15v3M12 12.5V18M17 15v3',
  WELL: 'M12 14a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM7.5 14h9M12 9.5V4.5M8 4.5h8',
  GREEN: 'm3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.5v13M15 6.5v13',
  PIPE: 'M5 4v16M19 4v16M9 7h6M9 12h6M9 17h6',
  DAM: 'M5 19 9 5h6l4 14M5 19h14M9.5 12h5',
  POOL: 'M12 3.5c3 3.4 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5.6 5-9zM9.5 12.5c.8 1 1.8 1.5 2.5 1.5',
  ELEC: 'M13 2.5 5.5 13h4.5L10 21.5 18.5 10h-4.5L13 2.5z',
  SMART: 'M7 7h10v10H7zM12 1v3M12 20v3M1 12h3M20 12h3M10 12h4',
}

const FALLBACK_MARKER_PATH = 'M4 20V6l8-3 8 3v14M4 20h16M9 20v-5h6v5'

/** 按工程类型生成 marker SVG data URL；蓝色描边白填充，与主题一致 */
function markerIconFor(type: string): string {
  const path = TYPE_MARKER_PATHS[type] ?? FALLBACK_MARKER_PATH
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1179b0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10" fill="#fff" stroke="#1179b0" stroke-width="1.2"/>
    <path d="${path}"/>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** 首页位置服务与工程详情共用的地图：点位、视野、定位行为均可由调用方配置 */
export default function LocationMap({
  points,
  tenderId,
  center,
  zoom,
  autoLocate = true,
  showLocateControl = true,
  onLocate,
  compact = false,
  ariaLabel = '工程点位与当前位置地图',
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const geolocationRef = useRef<any>(null)
  const infoWindowRef = useRef<any>(null)
  /** 点位标记按 id 复用：目录刷新只增删差异点，绝不重建地图实例 */
  const markersRef = useRef<Map<string, any>>(new Map())
  const [visible, setVisible] = useState(false)
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(hasAMapKey ? 'idle' : 'error')
  const [locating, setLocating] = useState(false)
  // 目录数据到位后 version 变化，重新汇总点位；调用方传入的点位数组请用 useMemo 稳定引用
  const catalogVersion = useCatalogVersion()
  const currentPoints = useMemo(() => {
    // version 只用于触发重算，闭包内显式消费避免 exhaustive-deps 误报
    void catalogVersion
    const source = points ?? collectPoints()
    // 首页按当前登录账号所属标段过滤；详情页不传 tenderId，保留当前工程点
    if (tenderId == null) return source
    return source.filter((point) => point.tenderId === tenderId)
  }, [points, catalogVersion, tenderId])
  const pointsRef = useRef(currentPoints)
  useEffect(() => { pointsRef.current = currentPoints }, [currentPoints])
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
            if (pointsRef.current.length > 0) map.setFitView()
            return
          }
          const position = result.position
          if (!Number.isFinite(position.lng) || !Number.isFinite(position.lat)) return
          map.setCenter([position.lng, position.lat])
          map.setZoom(14)
          onLocate?.({ lng: position.lng, lat: position.lat })
        } catch {
          // 第三方 SDK 在地图销毁期抛出的异常不应冒泡成未处理的 Promise rejection
        }
      })
    } catch {
      if (mapRef.current === map) setLocating(false)
    }
  }, [onLocate])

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
    const markers = markersRef.current
    const infoWindowRefLocal = infoWindowRef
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
        infoWindowRef.current = new AMap.InfoWindow({ isCustom: true, offset: new AMap.Pixel(0, -28) })
        // 点击地图空白处关闭点位弹框
        map.on('click', () => { infoWindowRef.current?.close() })
        setMapState('ready')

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
      markers.clear()
      infoWindowRefLocal.current = null
      try { mapRef.current?.destroy?.() } catch { /* SDK 销毁期内部异常不应冒泡 */ }
      mapRef.current = null
      geolocationRef.current = null
    }
  }, [visible, centerLng, centerLat, mapZoom, autoLocate, locateCurrent])

  // 调用方指定中心（详情页当前工程）后，地图视野跟随到该坐标；
  // 位置保存后页面不刷新，新坐标通过本 effect 把地图中心切到工程点位，不再停留在设备定位处。
  useEffect(() => {
    const map = mapRef.current
    if (mapState !== 'ready' || !map || center == null) return
    map.setCenter([center[0], center[1]])
    map.setZoom(mapZoom)
  }, [center, mapState, mapZoom])

  /** 点位增量同步：目录刷新时只增删变化的标记，地图视野与已加载瓦片保持不变 */
  useEffect(() => {
    const map = mapRef.current
    if (mapState !== 'ready' || !map || !window.AMap) return
    const AMap = window.AMap

    const nextIds = new Set<string>()
    for (const point of currentPoints) {
      const id = String(point.id)
      nextIds.add(id)
      const marker = markersRef.current.get(id)
      const iconUrl = markerIconFor(point.type)
      const icon = new AMap.Icon({ size: new AMap.Size(28, 28), image: iconUrl, imageSize: new AMap.Size(28, 28) })
      if (marker) {
        marker.__point = point
        marker.setPosition([point.lng, point.lat])
        marker.setIcon(icon)
        marker.setTitle(point.name)
        continue
      }
      const next = new AMap.Marker({
        position: [point.lng, point.lat],
        map,
        icon,
        title: point.name,
      })
      next.__point = point
      next.on('click', () => {
        const current = next.__point as MapPoint
        const infoWindow = infoWindowRef.current
        if (!infoWindow) return
        const content = document.createElement('div')
        content.className = 'amap-info-card'
        content.innerHTML =
          `<button type="button" class="amap-info-close" aria-label="关闭" title="关闭">×</button>` +
          `<div class="amap-info-body">` +
          `<strong class="amap-info-name">${current.name}</strong>` +
          `<span class="amap-info-type">${engineeringTypeLabel(current.type)}</span>` +
          `</div>`
        const closeBtn = content.querySelector('.amap-info-close')
        closeBtn?.addEventListener('click', (event) => {
          event.stopPropagation()
          infoWindow.close()
        })
        infoWindow.setContent(content)
        infoWindow.open(map, [current.lng, current.lat])
      })
      markersRef.current.set(id, next)
    }

    for (const [id, marker] of markersRef.current) {
      if (nextIds.has(id)) continue
      marker.setMap(null)
      markersRef.current.delete(id)
    }
  }, [currentPoints, mapState])

  return (
    <div className={`location-map${compact ? ' location-map--compact' : ''}`}>
      {/* 高德 SDK 独占容器：React 不渲染任何子节点，避免第三方重排 DOM 后卸载时 removeChild 冲突 */}
      <div
        className={`location-map__canvas${mapState === 'ready' ? ' is-ready' : ''}`}
        ref={containerRef}
        aria-label={ariaLabel}
      />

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

      {/* 提示常驻 DOM，地图就绪后淡出，与 canvas 淡入同步，避免一闪而过 */}
      {hasAMapKey && (
        <p
          className={`location-map__hint${mapState === 'ready' || mapState === 'error' ? ' is-hidden' : ''}`}
          role="status"
          aria-hidden={mapState === 'ready' || mapState === 'error'}
        >
          正在加载地图…
        </p>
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
