import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import {
  PRECISE_ACCURACY_M,
  amapNavigationUrl,
  hasAMapKey,
  isTrustedLocation,
  loadAMap,
  locationAccuracyHint,
  openAmapNavigation,
  requestAMapLocation,
  requestNativeLocation,
} from '../services/amap'
import { hasNativeLocation } from '../services/nativeBridge'
import { engineeringPosition, readApiPoints, type GeoPosition } from '../services/position'
import { useCatalogVersion } from '../services/catalogStore'
import { engineeringDetailPath } from '../router/paths'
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
  /** 是否显示"全屏查看"按钮（默认显示，点击铺满整个可视区） */
  showFullscreenControl?: boolean
  onLocate?: (position: GeoPosition) => void
  compact?: boolean
  ariaLabel?: string
  /** 弹框内点位名称是否可点击跳转工程详情（默认 true；详情页自身地图传 false，仅保留导航） */
  nameLinkToDetail?: boolean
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
  showFullscreenControl = true,
  onLocate,
  compact = false,
  ariaLabel = '工程点位与当前位置地图',
  nameLinkToDetail = true,
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const mapRef = useRef<any>(null)
  const infoWindowRef = useRef<any>(null)
  /** 点位标记按 id 复用：目录刷新只增删差异点，绝不重建地图实例 */
  const markersRef = useRef<Map<string, any>>(new Map())
  /** 设备当前位置标记（蓝点 + 呼吸光晕），只建一次、定位成功后移动 */
  const meMarkerRef = useRef<any>(null)
  const [visible, setVisible] = useState(false)
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(hasAMapKey ? 'idle' : 'error')
  const [locating, setLocating] = useState(false)
  /** 定位失败/精度不足的轻提示（自动定位时不打扰用户，仅手动点击后展示） */
  const [locateNotice, setLocateNotice] = useState<string | null>(null)
  const noticeTimerRef = useRef<number | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  /** 全屏时为让 position: fixed 相对视口，被临时“压平”的祖先元素（卸载时还原） */
  const flattenedAncestorsRef = useRef<HTMLElement[]>([])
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

  /** 全屏/退出全屏：先关掉点位弹框，避免弹框留在旧像素位置 */
  const toggleFullscreen = useCallback(() => {
    try { infoWindowRef.current?.close?.() } catch { /* SDK 销毁期内部异常忽略 */ }
    setFullscreen((value) => !value)
  }, [])

  // 全屏期间锁定背景滚动，并支持 Esc 退出
  useEffect(() => {
    if (!fullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [fullscreen])

  // 祖先若有 transform / filter / contain（如首页的入场动画 .reveal），
  // position: fixed 会改以该祖先为包含块而铺不满视口；全屏时在绘制前临时压平这些祖先。
  // 压平后保持终态（不随退出全屏还原），避免重新触发入场动画造成闪动；卸载时统一还原。
  useLayoutEffect(() => {
    if (!fullscreen) return
    const root = containerRef.current
    if (!root) return
    const flattened = flattenedAncestorsRef.current
    let node = root.parentElement
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node)
      const blocksFixed =
        style.transform !== 'none' ||
        style.perspective !== 'none' ||
        style.filter !== 'none' ||
        (style.backdropFilter && style.backdropFilter !== 'none') ||
        (style.contain && style.contain !== 'none') ||
        /transform|perspective|filter|contain/.test(style.willChange)
      if (blocksFixed && !flattened.includes(node)) {
        node.style.setProperty('transform', 'none', 'important')
        node.style.setProperty('animation', 'none', 'important')
        node.style.setProperty('opacity', '1', 'important')
        node.style.setProperty('filter', 'none', 'important')
        node.style.setProperty('perspective', 'none', 'important')
        node.style.setProperty('contain', 'none', 'important')
        flattened.push(node)
      }
      node = node.parentElement
    }
  }, [fullscreen])

  // 组件卸载时恢复祖先的内联样式
  useEffect(() => () => {
    for (const node of flattenedAncestorsRef.current) {
      node.style.removeProperty('transform')
      node.style.removeProperty('animation')
      node.style.removeProperty('opacity')
      node.style.removeProperty('filter')
      node.style.removeProperty('perspective')
      node.style.removeProperty('contain')
    }
    flattenedAncestorsRef.current = []
  }, [])

  // 容器尺寸变化（切换全屏 / 横竖屏 / 窗口缩放）后通知高德重算画布与视野
  useEffect(() => {
    if (mapState !== 'ready') return
    const map = mapRef.current
    if (!map) return
    let frame = 0
    const resize = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        if (mapRef.current !== map) return
        try { map.resize?.() } catch { /* 忽略高德内部异常 */ }
      })
    }
    resize()
    if (!fullscreen) return () => window.cancelAnimationFrame(frame)
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
    }
  }, [fullscreen, mapState])

  // 卸载时清掉提示定时器
  useEffect(() => () => {
    if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current)
  }, [])

  const showLocateNotice = useCallback((text: string) => {
    setLocateNotice(text)
    if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setLocateNotice(null), 4000)
  }, [])

  /**
   * 调用高德定位插件锁定当前位置；失败时回到工程点位视野。
   * manual=false 为地图初始化后的自动定位（失败/精度低静默处理），true 为用户点击按钮。
   */
  const locateCurrent = useCallback((manual = false) => {
    const map = mapRef.current
    if (!map) return

    /** 定位结果不可信时收尾：自动定位回到工程点位视野，手动定位给出原因提示 */
    const handleUntrusted = (message: string) => {
      if (manual) {
        showLocateNotice(message)
        return
      }
      if (pointsRef.current.length > 0) {
        try { map.setFitView() } catch { /* SDK 销毁期内部异常忽略 */ }
      }
    }

    /** 当前位置标记：小号蓝点 + 白色描边 + 呼吸光晕，叠加在工程点位之上 */
    const placeMeMarker = (lng: number, lat: number) => {
      const AMap = window.AMap
      if (!AMap) return
      const position: [number, number] = [lng, lat]
      const existing = meMarkerRef.current
      if (existing) {
        existing.setPosition(position)
        return
      }
      // content 用普通元素而非 innerHTML 拼接：高德会直接接管该节点
      const content = document.createElement('div')
      content.className = 'location-map__me'
      const halo = document.createElement('span')
      halo.className = 'location-map__me-halo'
      const dot = document.createElement('span')
      dot.className = 'location-map__me-dot'
      content.append(halo, dot)
      const marker = new AMap.Marker({
        position,
        map,
        content,
        offset: new AMap.Pixel(-10, -10),
        zIndex: 120,
        bubble: false,
        clickable: false,
      })
      meMarkerRef.current = marker
    }

    /** 定位结果落地：地图异步期间可能已重挂载，必须校验实例还是同一个 */
    const apply = (lng: number, lat: number, accuracy: number) => {
      if (mapRef.current !== map) return
      placeMeMarker(lng, lat)
      map.setCenter([lng, lat])
      // 30 米内放大到 17、米级到 16；粗定位只到 13，否则视野放大后偏差更刺眼
      const zoomLevel = accuracy > 0 && accuracy <= 30
        ? 17
        : accuracy > 0 && accuracy <= PRECISE_ACCURACY_M
          ? 16
          : 13
      map.setZoom(zoomLevel)
      if (manual) setLocateNotice(null)
      onLocate?.({ lng, lat })
    }

    /** 高德 H5 定位（浏览器 / iOS / 老版本壳 / 原生失败回落的路径），输出已统一为 GCJ-02 */
    const locateByAmap = () => {
      requestAMapLocation()
        .then((located) => {
          if (mapRef.current !== map) return
          setLocating(false)
          if (!isTrustedLocation(located)) {
            handleUntrusted(locationAccuracyHint(located))
            return
          }
          apply(located.lng, located.lat, located.accuracy)
        })
        .catch((error) => {
          if (mapRef.current !== map) return
          setLocating(false)
          handleUntrusted(error instanceof Error
            ? error.message
            : '未获取到当前位置，请检查定位权限或到开阔处重试')
        })
    }

    setLocating(true)
    // App 内优先走原生桥：WebView 的 H5 定位常被降级成 IP 定位（误差公里级），
    // 原生优先等 GPS / 融合定位 fix；原生失败或精度不够再回落高德 H5 定位。
    if (hasNativeLocation()) {
      requestNativeLocation()
        .then((position) => {
          if (mapRef.current !== map) return
          setLocating(false)
          if (!isTrustedLocation(position)) {
            handleUntrusted(locationAccuracyHint(position))
            return
          }
          apply(position.lng, position.lat, position.accuracy)
        })
        .catch((error) => {
          console.warn('[map] 原生定位失败，回落高德 H5 定位：', error)
          if (mapRef.current === map) locateByAmap()
          else setLocating(false)
        })
      return
    }
    locateByAmap()
  }, [onLocate, showLocateNotice])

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

        // 定位统一走 services/amap（原生桥优先、H5 兜底）；不再把高德 Geolocation 挂成地图控件：
        // 控件会自行画标记/平移地图，且粗定位被拒后仍会把视野带走
        if (autoLocate) locateCurrent()
      })
      .catch(() => { if (!cancelled) setMapState('error') })

    return () => {
      cancelled = true
      markers.clear()
      try { meMarkerRef.current?.setMap?.(null) } catch { /* SDK 销毁期内部异常忽略 */ }
      meMarkerRef.current = null
      infoWindowRefLocal.current = null
      try { mapRef.current?.destroy?.() } catch { /* SDK 销毁期内部异常不应冒泡 */ }
      mapRef.current = null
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

        const closeBtn = document.createElement('button')
        closeBtn.type = 'button'
        closeBtn.className = 'amap-info-close'
        closeBtn.setAttribute('aria-label', '关闭')
        closeBtn.title = '关闭'
        closeBtn.textContent = '×'
        closeBtn.addEventListener('click', (event) => {
          event.stopPropagation()
          infoWindow.close()
        })

        const body = document.createElement('div')
        body.className = 'amap-info-body'

        // 首页允许点击名称跳转工程详情；详情页地图只保留导航，名称用普通文本
        const numericId = typeof current.id === 'number' ? current.id : Number(current.id)
        const detailPath = nameLinkToDetail && Number.isFinite(numericId)
          ? engineeringDetailPath(numericId, current.tenderId ?? undefined, current.type)
          : null
        const nameEl = document.createElement(detailPath ? 'a' : 'strong')
        nameEl.className = `amap-info-name${detailPath ? ' amap-info-name--link' : ''}`
        nameEl.textContent = current.name
        if (detailPath) {
          const link = nameEl as HTMLAnchorElement
          link.href = detailPath
          link.title = '查看工程详情'
          link.addEventListener('click', (event) => {
            event.preventDefault()
            event.stopPropagation()
            infoWindow.close()
            navigate(detailPath)
          })
        }

        const metaRow = document.createElement('div')
        metaRow.className = 'amap-info-meta'
        const typeEl = document.createElement('span')
        typeEl.className = 'amap-info-type'
        typeEl.textContent = engineeringTypeLabel(current.type)
        metaRow.append(typeEl)

        // 导航：与工程详情页导航按钮同一套逻辑（原生桥优先，浏览器走网页版兜底）
        const position: GeoPosition = { lng: current.lng, lat: current.lat }
        const navEl = document.createElement('a')
        navEl.className = 'amap-info-nav'
        navEl.href = amapNavigationUrl(position, current.name)
        navEl.target = '_blank'
        navEl.rel = 'noopener noreferrer'
        navEl.title = '在高德地图中导航'
        navEl.setAttribute('aria-label', `在高德地图中导航到${current.name}`)
        navEl.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          '<path d="M20.5 3.5 3.5 10.8l7.2 2.5 2.5 7.2z"/>' +
          '<path d="m10.7 13.3 9.8-9.8"/>' +
          '</svg><span>导航</span>'
        navEl.addEventListener('click', (event) => {
          event.stopPropagation()
          if (openAmapNavigation(position, current.name)) event.preventDefault()
        })
        metaRow.append(navEl)
        body.append(nameEl, metaRow)

        content.append(closeBtn, body)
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
  }, [currentPoints, mapState, navigate, nameLinkToDetail])

  return (
    <div
      className={`location-map${compact ? ' location-map--compact' : ''}${fullscreen ? ' location-map--fullscreen' : ''}`}
    >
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

      {/* 定位失败/精度不足提示：与加载提示同位置风格，仅手动点击定位后短暂出现 */}
      {locateNotice && (
        <p className="location-map__notice" role="status">
          {locateNotice}
        </p>
      )}

      {hasAMapKey && mapState === 'ready' && (showLocateControl || showFullscreenControl) && (
        <div className="location-map__controls">
          {showLocateControl && (
            <button
              type="button"
              className={`location-map__control location-map__locate${locating ? ' is-locating' : ''}`}
              onClick={() => locateCurrent(true)}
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
          {showFullscreenControl && (
            <button
              type="button"
              className={`location-map__control location-map__expand${fullscreen ? ' is-active' : ''}`}
              onClick={toggleFullscreen}
              aria-label={fullscreen ? '退出全屏' : '全屏查看地图'}
              aria-pressed={fullscreen}
              title={fullscreen ? '退出全屏' : '全屏查看地图'}
            >
              {fullscreen ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M4 9h5V4M20 9h-5V4M15 20v-5h5M9 20v-5H4" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
                </svg>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
