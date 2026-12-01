import { useEffect, useRef, useState } from 'react'
import './LocationMap.css'

// Key 从环境变量读取：在项目根目录 .env.local 里填 VITE_AMAP_KEY，保存后重启 dev server。
// 留空时不加载高德 SDK，位置服务只显示"未获取到位置"。
const AMapKey = (import.meta.env.VITE_AMAP_KEY ?? '').trim()
const hasKey = AMapKey.length > 0

type LocationInfo = {
  lng: number
  lat: number
  system: string
  address?: string
}

declare global {
  interface Window {
    AMap?: any
  }
}

function loadAMap(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.AMap) {
      resolve()
      return
    }

    const existing = document.getElementById('amap-js')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('高德地图脚本加载失败')), { once: true })
      return
    }

    const script = document.createElement('script')
    script.id = 'amap-js'
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(AMapKey)}&plugin=AMap.Geolocation`
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('高德地图脚本加载失败'))
    document.head.appendChild(script)
  })
}

export default function LocationMap() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const [location, setLocation] = useState<LocationInfo | null>(null)
  const [error, setError] = useState(() =>
    hasKey ? '' : '未获取到位置',
  )
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(hasKey ? 'loading' : 'idle')

  // 配置 Key 后加载高德 SDK，用官方定位插件获取 GCJ-02 坐标并落点。
  useEffect(() => {
    if (!hasKey || !containerRef.current) return
    let cancelled = false

    loadAMap()
      .then(() => {
        if (cancelled || !containerRef.current || !window.AMap) return
        const AMap = window.AMap
        const map = new AMap.Map(containerRef.current, {
          zoom: 12,
          center: [113.49, 32.98],
        })
        mapRef.current = map
        setMapState('ready')

        const geolocation = new AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
        map.addControl(geolocation)
        const getPosition = geolocation.getCurrentPosition ?? geolocation.getCurrent
        if (typeof getPosition !== 'function') {
          setError('当前地图 SDK 不支持定位插件')
          return
        }

        getPosition.call(geolocation, (status: string, result: any) => {
          if (cancelled || status !== 'complete') {
            if (!cancelled) setError('定位未授权或超时，请查看浏览器位置权限')
            return
          }

          const position = result.position
          setLocation({
            lng: position.lng,
            lat: position.lat,
            system: 'GCJ-02',
            address: result.formattedAddress,
          })
          map.setCenter(position)
          map.setZoom(15)
          new AMap.Marker({ position, map, title: '当前位置' })
        })
      })
      .catch(() => {
        if (!cancelled) {
          setMapState('error')
          setError('地图加载失败')
        }
      })

    return () => {
      cancelled = true
      mapRef.current?.destroy?.()
      mapRef.current = null
    }
  }, [])

  return (
    <div className="location-map">
      <div className="location-map__canvas" ref={containerRef} aria-label="当前位置地图">
        {!hasKey ? (
          <div className="location-map__fallback" role="status">
            <div className="location-map__grid" aria-hidden="true" />
            <span className="location-map__pin" aria-hidden="true" />
            <p className="location-map__fallback-title">定位未授权</p>
            <p className="location-map__fallback-text">
              请查看浏览器位置权限后重试。
            </p>
          </div>
        ) : null}
      </div>

      <div className="location-map__info">
        <div className="location-map__info-head">
          <span className="location-map__badge" aria-hidden="true" />
          <span>当前位置</span>
        </div>
        {location ? (
          <>
            <p className="location-map__coords tabular">
              {location.lat.toFixed(5)}° N<br />
              {location.lng.toFixed(5)}° E
            </p>
            <p className="location-map__meta">{location.system}{location.address ? ` · ${location.address}` : ''}</p>
          </>
        ) : (
          <p className="location-map__meta">{error || '正在获取位置…'}</p>
        )}
      </div>

      {hasKey && mapState === 'loading' ? (
        <p className="location-map__hint" role="status">正在加载地图…</p>
      ) : null}
    </div>
  )
}
