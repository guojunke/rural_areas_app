import type { GeoPosition } from './position'

/** 高德 JS API：Key 从环境变量读取；脚本与定位插件全局只加载一次 */
const AMapKey = (import.meta.env.VITE_AMAP_KEY ?? '').trim()
export const hasAMapKey = AMapKey.length > 0

declare global {
  interface Window {
    AMap?: any
  }
}

/** 出行方式：与高德导航链接的 mode 参数同名，两端（H5 / 安卓壳）共用一套取值 */
export type NavigationMode = 'car' | 'bus' | 'walk' | 'ride'

/** 传给安卓壳 amapNavigate 的参数，坐标为 GCJ-02 */
type NavigationPayload = {
  lng: number
  lat: number
  name: string
  mode: NavigationMode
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
 * 高德官方 H5 导航地址。浏览器打开后它会先尝试唤起高德 App，
 * 没装则直接展示网页版算路结果 —— 这本身就是浏览器侧的兜底。
 * 坐标为 GCJ-02（与高德定位、地图打点口径一致），src 为调用方标识。
 *
 * @param callnative 是否允许落地页自己唤起 App。安卓壳已由原生判断安装状态，
 *                   传 false 可避免装不上时多一次无效唤起。
 */
export function amapNavigationUrl(
  position: GeoPosition,
  name: string,
  mode: NavigationMode = 'car',
  callnative = true,
): string {
  const params = new URLSearchParams({
    to: `${position.lng},${position.lat},${name}`,
    mode,
    src: 'biyang',
    coordinate: 'gaode',
    callnative: callnative ? '1' : '0',
  })
  return `https://uri.amap.com/navigation?${params.toString()}`
}

/**
 * 打开高德导航，返回是否已接管这次点击（调用方据此 preventDefault）。
 *
 * 兜底链：
 * 1. 安卓壳（biyangapp）注入了 BiyangBridge.amapNavigate —— 由原生查高德安装状态：
 *    装了就直接拉起导航页，没装或拉起失败时原生自动降级到网页版，全程留在本 App 内；
 * 2. 纯浏览器 / iOS / 桥不可用 —— 跳高德官方落地页，由它自己尝试唤起 App 再兜底网页版。
 */
export function openAmapNavigation(
  position: GeoPosition,
  name: string,
  mode: NavigationMode = 'car',
): boolean {
  const bridge = window.BiyangBridge
  if (typeof bridge?.amapNavigate === 'function') {
    try {
      const payload: NavigationPayload = {
        lng: position.lng,
        lat: position.lat,
        name: name.trim() || '目的地',
        mode,
      }
      bridge.amapNavigate(JSON.stringify(payload))
      return true
    } catch {
      // 桥调用异常（如老版本壳没实现该方法）时继续走下面的网页版兜底
    }
  }
  window.location.href = amapNavigationUrl(position, name, mode)
  return true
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
