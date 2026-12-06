import type { GeoPosition } from './position'

/** 高德 JS API：Key 从环境变量读取；脚本与定位插件全局只加载一次 */
const AMapKey = (import.meta.env.VITE_AMAP_KEY ?? '').trim()
export const hasAMapKey = AMapKey.length > 0

declare global {
  interface Window {
    AMap?: any
  }
}

export function loadAMap(): Promise<void> {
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
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(AMapKey)}&plugin=AMap.Geolocation`
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('高德地图脚本加载失败'))
    document.head.appendChild(script)
  })
}

/**
 * 高德导航 URI：手机端唤起高德地图 App 并直接算路，未安装时降级为网页版。
 * 坐标为 GCJ-02（与高德定位、地图打点口径一致），src 为调用方标识。
 */
export function amapNavigationUrl(position: GeoPosition, name: string): string {
  const params = new URLSearchParams({
    to: `${position.lng},${position.lat},${name}`,
    mode: 'car',
    src: 'biyang',
    coordinate: 'gaode',
    callnative: '1',
  })
  return `https://uri.amap.com/navigation?${params.toString()}`
}

/** 获取当前设备位置（高德插件返回 GCJ-02 坐标，可直接用于地图打点） */
export function getCurrentPosition(): Promise<GeoPosition> {
  if (!hasAMapKey) return Promise.reject(new Error('地图 Key 未配置'))
  return loadAMap().then(() => new Promise<GeoPosition>((resolve, reject) => {
    const AMap = window.AMap
    if (!AMap?.Geolocation) { reject(new Error('定位插件不可用')); return }
    const geolocation = new AMap.Geolocation({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
      showButton: false,
      showMarker: false,
    })
    const getPosition = geolocation.getCurrentPosition ?? geolocation.getCurrent
    if (typeof getPosition !== 'function') { reject(new Error('定位插件不可用')); return }
    getPosition.call(geolocation, (status: string, result: any) => {
      const position = result?.position
      if (status === 'complete' && position
        && Number.isFinite(position.lng) && Number.isFinite(position.lat)) {
        resolve({ lng: position.lng, lat: position.lat })
      } else {
        reject(new Error('未获取到当前位置，请检查定位权限'))
      }
    })
  }))
}
