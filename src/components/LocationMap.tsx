import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import './LocationMap.css'

// Key 从环境变量读取：.env.local 中 VITE_AMAP_KEY
const AMapKey = (import.meta.env.VITE_AMAP_KEY ?? '').trim()
const hasKey = AMapKey.length > 0

type EngineeringPoint = {
  id: number
  name: string
  type: string
  lng: number
  lat: number
}

declare global {
  interface Window {
    AMap?: any
  }
}

function loadAMap(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.AMap) { resolve(); return }
    const existing = document.getElementById('amap-js')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('高德地图脚本加载失败')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.id = 'amap-js'
    // 必须加载 Geolocation 插件，否则右下角定位控件不存在
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(AMapKey)}&plugin=AMap.Geolocation`
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('高德地图脚本加载失败'))
    document.head.appendChild(script)
  })
}

/** 从工程量提取有效坐标点（longitude 经度 / dimension 纬度） */
function collectPoints(): EngineeringPoint[] {
  return alive(DB_DATA.project_type)
    .map((row) => {
      const lng = Number(row.longitude)
      const lat = Number(row.dimension)
      return { id: row.id, name: row.name, type: row.type, lng, lat }
    })
    .filter((point) => Number.isFinite(point.lng) && Number.isFinite(point.lat) && point.lng !== 0 && point.lat !== 0)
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

export default function LocationMap() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const geolocationRef = useRef<any>(null)
  const nearbyStarRef = useRef<any>(null)
  const [visible, setVisible] = useState(false)
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(hasKey ? 'idle' : 'error')
  const [locating, setLocating] = useState(false)
  // 静态数据源，用 useMemo 稳定引用
  const points = useMemo(() => collectPoints(), [])

  /** 调用高德定位插件锁定当前位置；失败时给出可重试提示 */
  const locateCurrent = useCallback(() => {
    const geolocation = geolocationRef.current
    const map = mapRef.current
    if (!geolocation || !map) return
    const getPosition = geolocation.getCurrentPosition ?? geolocation.getCurrent
    if (typeof getPosition !== 'function') return
    setLocating(true)
    getPosition.call(geolocation, (status: string, result: any) => {
      setLocating(false)
      if (status !== 'complete' || !result?.position) {
        if (points.length > 0) map.setFitView()
        return
      }
      const position = result.position
      map.setCenter([position.lng, position.lat])
      map.setZoom(14)
      nearbyStarRef.current?.setMap(null)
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
    })
  }, [points])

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
    if (!visible || !hasKey || !containerRef.current || mapRef.current) return
    let cancelled = false
    setMapState('loading')

    loadAMap()
      .then(() => {
        if (cancelled || !containerRef.current || !window.AMap || mapRef.current) return
        const AMap = window.AMap
        const map = new AMap.Map(containerRef.current, {
          zoom: 12,
          center: [113.49, 32.98],
        })
        mapRef.current = map
        setMapState('ready')

        const infoWindow = new AMap.InfoWindow({ isCustom: true, offset: new AMap.Pixel(0, -28) })

        for (const point of points) {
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

        // 右下角"锁定当前位置"控件：高德 Geolocation 插件自带 UI
        const geolocation = new AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
          showButton: false, // 用自绘按钮替代，样式与主题一致且位置稳定
          showMarker: true,
        })
        map.addControl(geolocation)
        geolocationRef.current = geolocation

        // 初始化后自动定位一次；失败时提示用户点击右下角按钮重试
        locateCurrent()
      })
      .catch(() => { if (!cancelled) setMapState('error') })

    return () => {
      cancelled = true
      nearbyStarRef.current?.setMap(null)
      nearbyStarRef.current = null
      mapRef.current?.destroy?.()
      mapRef.current = null
    }
  }, [visible, points, locateCurrent])

  return (
    <div className="location-map">
      <div className="location-map__canvas" ref={containerRef} aria-label="工程点位与当前位置地图">
        {!hasKey ? (
          <div className="location-map__fallback" role="status">
            <div className="location-map__grid" aria-hidden="true" />
            <span className="location-map__pin" aria-hidden="true" />
            <p className="location-map__fallback-title">地图未配置</p>
            <p className="location-map__fallback-text">请配置 VITE_AMAP_KEY 后重启开发服务器。</p>
          </div>
        ) : mapState === 'loading' || (visible && mapState === 'idle') ? (
          <p className="location-map__hint" role="status">正在加载地图…</p>
        ) : mapState === 'error' ? (
          <div className="location-map__fallback" role="status">
            <div className="location-map__grid" aria-hidden="true" />
            <p className="location-map__fallback-title">地图加载失败</p>
            <p className="location-map__fallback-text">请检查网络连接与地图 Key 配置。</p>
          </div>
        ) : null}

        {/* 右下角"锁定当前位置"按钮：自绘，位置稳定且不受高德 UI 隐藏影响 */}
        {hasKey && mapState === 'ready' && (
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
    </div>
  )
}
