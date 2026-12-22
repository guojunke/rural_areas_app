import type { GeoPosition } from './position'
import { hasNativeLocation } from './nativeBridge'
import { wgs84ToGcj02 } from './coord'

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

/**
 * 一次定位结果：在原坐标基础上补精度与来源，调用方据此判断“能不能信”。
 * 与 GeoPosition 兼容，旧的调用方可以继续只读 lng / lat。
 */
export type LocatedPosition = GeoPosition & {
  /** 精度半径（米）；上游没给时为正无穷 */
  accuracy: number
  /** 来源：native:gps / native:fused / native:network / h5 / ip … */
  source: string
  /** 精度 <= 100 米视为可信（农村野外 30~100 米属于正常水平） */
  precise: boolean
}

/** 高德 H5 定位里“够用”的精度阈值，米 */
export const PRECISE_ACCURACY_M = 100
/** 可采信的最大误差半径，米：超过这个量级多半是基站/WiFi 粗定位，宁可不定位也不把人带偏几百米 */
export const TRUSTED_ACCURACY_M = 300

/**
 * 高德 H5 定位统一参数（地图组件与位置服务共用）：
 * - noIpLocate: 3 所有终端禁止回落 IP 定位（IP 定位常偏到城区/区县级，误差公里级）；
 * - enableHighAccuracy + maximumAge 0：要 GPS/北斗新定位，不复用旧缓存；
 * - convert: false 关闭高德在线坐标转换（它依赖网络接口，失败时会静默返回 WGS-84，
 *   直接把 GPS 原始坐标画到高德底图上会整体偏 500~600 米），改由本地 [wgs84ToGcj02] 统一转；
 * - panToLocation: false 禁止 SDK 在拿结果后自行平移地图：结果是否可信由调用方校验，
 *   否则粗定位被拒后地图仍会被 SDK 悄悄带走。
 */
export const AMAP_GEOLOCATION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 12000,
  maximumAge: 0,
  convert: false,
  noIpLocate: 3,
  panToLocation: false,
  showCircle: false,
} as const

/** 结果是否足够可信（IP 级定位或误差超过阈值都不可信） */
export function isTrustedLocation(position: LocatedPosition): boolean {
  if (/^ip/i.test(position.source)) return false
  return !Number.isFinite(position.accuracy) || position.accuracy <= TRUSTED_ACCURACY_M
}

/** 不可信定位给用户看的原因；可用于 toast / 错误提示 */
export function locationAccuracyHint(position: LocatedPosition): string {
  if (/^ip/i.test(position.source)) return '仅获取到网络 IP 级位置，请开启系统定位后到室外开阔处重试'
  if (Number.isFinite(position.accuracy)) {
    return `定位精度较低（偏差约 ${Math.round(position.accuracy)} 米），请到室外开阔处重试`
  }
  return '定位精度不足，请到室外开阔处重试'
}

/** 原生定位回传的 JSON 结构（来自安卓壳 BiyangBridge.getLocation） */
type NativeLocationPayload = {
  ok?: boolean
  lng?: number
  lat?: number
  /** 米；-1 表示原生也没拿到精度 */
  accuracy?: number
  provider?: string
  code?: string
  message?: string
}

/** requestId → 结算函数：原生回传时按 id 找回对应的 Promise */
const pendingNativeLocations = new Map<string, (payload: NativeLocationPayload) => void>()

/**
 * 注册全局回调。原生取到位置后执行 window.BiyangLocation(requestId, json)，
 * 这里按 requestId 把结果还给对应的 Promise；同一个页面只注册一次。
 */
function ensureNativeLocationCallback(): void {
  if (typeof window.BiyangLocation === 'function') return
  window.BiyangLocation = (requestId: string, payload: string) => {
    const settle = pendingNativeLocations.get(requestId)
    if (!settle) return
    pendingNativeLocations.delete(requestId)
    let parsed: NativeLocationPayload
    try {
      parsed = JSON.parse(payload) as NativeLocationPayload
    } catch {
      parsed = { ok: false, code: 'BAD_PAYLOAD', message: '原生定位返回格式异常' }
    }
    settle(parsed)
  }
}

function toLocatedPosition(
  lng: number,
  lat: number,
  accuracy: number | undefined,
  source: string,
): LocatedPosition {
  const safeAccuracy = Number.isFinite(accuracy) && (accuracy as number) > 0
    ? (accuracy as number)
    : Number.POSITIVE_INFINITY
  return { lng, lat, accuracy: safeAccuracy, source, precise: safeAccuracy <= PRECISE_ACCURACY_M }
}

/**
 * 走安卓壳的原生定位桥取一次位置。
 * 优点：绕开 WebView 的 H5 定位限制（安全源、授权回调），原生一次 fix 通常 5~20 米。
 * 只在注入了 BiyangBridge.getLocation 的 App 内可用，浏览器里会直接 reject。
 */
export function requestNativeLocation(timeoutMs = 15000): Promise<LocatedPosition> {
  const bridge = window.BiyangBridge
  // 先取到方法引用再做判空，避免闭包里再访问可能为 undefined 的属性
  const requestLocation = bridge?.getLocation
  if (typeof requestLocation !== 'function') {
    return Promise.reject(new Error('原生定位桥不可用'))
  }
  ensureNativeLocationCallback()
  return new Promise<LocatedPosition>((resolve, reject) => {
    const requestId = `loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    // 原生侧自己有 12 秒结算兜底，这里再留一层，防止桥调用异常后永远挂住
    const timer = window.setTimeout(() => {
      pendingNativeLocations.delete(requestId)
      reject(new Error('原生定位超时'))
    }, timeoutMs)
    pendingNativeLocations.set(requestId, (payload) => {
      window.clearTimeout(timer)
      if (!payload.ok || !Number.isFinite(payload.lng) || !Number.isFinite(payload.lat)) {
        reject(new Error(payload.message || payload.code || '原生定位失败'))
        return
      }
      const source = `native:${payload.provider ?? 'unknown'}`
      resolve(toLocatedPosition(payload.lng as number, payload.lat as number, payload.accuracy, source))
    })
    try {
      // 用 call 保留接收者：JS 注入对象的方法不应被当成脱离对象的裸函数调
      requestLocation.call(bridge, requestId)
    } catch (error) {
      window.clearTimeout(timer)
      pendingNativeLocations.delete(requestId)
      reject(error instanceof Error ? error : new Error('原生定位调用失败'))
    }
  })
}

/**
 * 解析高德 Geolocation 回调，统一输出 GCJ-02 的 LocatedPosition。
 * - 浏览器 html5 原始结果是 WGS-84，这里本地转 GCJ-02（不依赖高德在线 convert）；
 * - sdk / ip 等其他来源本身按高德口径处理，不再转换（ip 会被 isTrustedLocation 拒绝）。
 */
export function parseAMapGeolocationResult(status: string, result: any): LocatedPosition {
  const position = result?.position
  if (status !== 'complete' || !position
    || !Number.isFinite(position.lng) || !Number.isFinite(position.lat)) {
    throw new Error(result?.message || '未获取到当前位置，请检查定位权限或到开阔处重试')
  }
  const source = String(result?.location_type ?? 'h5')
  const accuracy = Number(result?.accuracy)
  if (/^ip/i.test(source) || source === 'sdk') {
    return toLocatedPosition(position.lng, position.lat, accuracy, source)
  }
  const gcj = wgs84ToGcj02(position.lat, position.lng)
  return toLocatedPosition(gcj.lng, gcj.lat, accuracy, source)
}

/**
 * 高德 H5 定位（浏览器 / iOS / 老版本壳的路径）。
 * 禁用 IP 定位并强制高精度，避免高德静默降级成城市级坐标把点带偏。
 */
export function requestAMapLocation(): Promise<LocatedPosition> {
  if (!hasAMapKey) return Promise.reject(new Error('地图 Key 未配置'))
  return loadAMap().then(() => new Promise<LocatedPosition>((resolve, reject) => {
    const AMap = window.AMap
    if (!AMap?.Geolocation) { reject(new Error('定位插件不可用')); return }
    const geolocation = new AMap.Geolocation({
      ...AMAP_GEOLOCATION_OPTIONS,
      showButton: false,
      showMarker: false,
    })
    const getPosition = geolocation.getCurrentPosition ?? geolocation.getCurrent
    if (typeof getPosition !== 'function') { reject(new Error('定位插件不可用')); return }
    getPosition.call(geolocation, (status: string, result: any) => {
      try {
        resolve(parseAMapGeolocationResult(status, result))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('未获取到当前位置，请检查定位权限或到开阔处重试'))
      }
    })
  }))
}

/**
 * 获取当前设备位置（GCJ-02，可直接用于地图打点 / 保存工程坐标）。
 *
 * 分流规则：
 * - App 内（安卓壳注入了 BiyangBridge.getLocation）→ 优先原生一次 GPS fix；
 *   原生失败或结果精度不达标时，再回落高德 H5 定位重新取一次；
 * - 浏览器访问域名 / iOS / 老版本壳 → 高德 H5 定位；
 * - 最终结果若仍只是 IP 级或误差超过 [TRUSTED_ACCURACY_M]，直接报错而不是返回错点，
 *   避免把几百米外的坐标保存成工程位置。
 */
export async function getCurrentPosition(): Promise<LocatedPosition> {
  if (hasNativeLocation()) {
    try {
      const native = await requestNativeLocation()
      if (isTrustedLocation(native)) return native
      console.warn('[amap] 原生定位精度不足，改走高德 H5 定位：', locationAccuracyHint(native))
    } catch (error) {
      console.warn('[amap] 原生定位失败，回落高德 H5 定位：', error)
    }
  }
  const position = await requestAMapLocation()
  if (!isTrustedLocation(position)) {
    throw new Error(locationAccuracyHint(position))
  }
  return position
}