/**
 * 坐标系转换：WGS-84（GPS / 浏览器定位原始坐标）→ GCJ-02（国测局坐标，高德地图使用）。
 * 与安卓壳 `NativeLocation.wgs84ToGcj02` 同一套公式，纯本地计算，不依赖高德在线转换接口。
 */

const EARTH_A = 6378245.0
const EARTH_EE = 0.006693421622965943
const PI = Math.PI

function outOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0
  ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0
  return ret
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0
  ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0
  return ret
}

/** 返回高德可直接使用的 GCJ-02 坐标；境外坐标原样返回 */
export function wgs84ToGcj02(lat: number, lng: number): { lng: number; lat: number } {
  if (outOfChina(lat, lng)) return { lng, lat }
  const deltaLat = transformLat(lng - 105.0, lat - 35.0)
  const deltaLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = (lat / 180.0) * PI
  let magic = Math.sin(radLat)
  magic = 1 - EARTH_EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  const offsetLat = (deltaLat * 180.0) / (((EARTH_A * (1 - EARTH_EE)) / (magic * sqrtMagic)) * PI)
  const offsetLng = (deltaLng * 180.0) / ((EARTH_A / sqrtMagic) * Math.cos(radLat) * PI)
  return { lng: lng + offsetLng, lat: lat + offsetLat }
}
