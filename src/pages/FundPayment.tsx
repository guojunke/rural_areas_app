import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as XLSX from 'xlsx'
import EmptyState from '../components/EmptyState'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../context/auth-context'
import {
  fetchEnabledFundPayment,
  fetchFundPaymentFile,
  isOwnerUser,
  type FundPaymentInfo,
} from '../services/fundPayment'
import './ListPage.css'
import './FundPayment.css'

const MIN_ZOOM = 60
const MAX_ZOOM = 300
const ZOOM_STEP = 20

type SheetData = {
  name: string
  html: string
  rowCount: number
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '表格加载失败，请稍后重试'
}

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)))
}

/** 用 SheetJS 解析表格文件并导出 HTML，保留合并单元格与格式化后的文本 */
function parseWorkbook(buffer: ArrayBuffer): SheetData[] {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' })
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name]
    const fullHtml = XLSX.utils.sheet_to_html(sheet, { editable: false })
    const tableMatch = fullHtml.match(/<table[\s\S]*<\/table>/i)
    const html = tableMatch ? tableMatch[0] : fullHtml
    const rowCount = (html.match(/<tr[\s>]/gi) || []).length
    return { name, html, rowCount }
  })
}

type ZoomAnchor = { x: number; y: number }

type SheetViewportProps = {
  html: string
  zoom: number
  anchorRef: { current: ZoomAnchor | null }
  onZoomAt: (value: number, anchor: ZoomAnchor) => void
}

/** 纯 HTML 表格预览：外层原生滚动，内层按缩放比例 scale，支持双指捏合 / 滚轮缩放（以指针位置为锚点） */
function SheetViewport({ html, zoom, anchorRef, onZoomAt }: SheetViewportProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(zoom)
  const previousZoomRef = useRef(zoom)
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  zoomRef.current = zoom

  // 缩放后保持锚点位置不动：把锚点处的内容坐标换算成新的滚动偏移
  useLayoutEffect(() => {
    const previous = previousZoomRef.current
    previousZoomRef.current = zoom
    if (previous === zoom) return
    const viewport = viewportRef.current
    if (!viewport) return
    const ratio = zoom / previous
    const anchor = anchorRef.current ?? {
      x: viewport.clientWidth / 2,
      y: viewport.clientHeight / 2,
    }
    const contentX = viewport.scrollLeft + anchor.x
    const contentY = viewport.scrollTop + anchor.y
    viewport.scrollLeft = contentX * ratio - anchor.x
    viewport.scrollTop = contentY * ratio - anchor.y
    anchorRef.current = null
  }, [zoom, anchorRef])

  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return undefined
    const measure = () => {
      const width = sheet.offsetWidth
      const height = sheet.offsetHeight
      setNatural((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(sheet)
    return () => observer.disconnect()
  }, [html])

  useEffect(() => {
    viewportRef.current?.scrollTo(0, 0)
  }, [html])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return undefined
    let startDistance = 0
    let startZoom = 100
    const distanceOf = (touches: TouchList) => Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY,
    )
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        startDistance = distanceOf(event.touches)
        startZoom = zoomRef.current
      }
    }
    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || startDistance <= 0) return
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      const anchorX = (event.touches[0].clientX + event.touches[1].clientX) / 2 - rect.left
      const anchorY = (event.touches[0].clientY + event.touches[1].clientY) / 2 - rect.top
      onZoomAt(
        clampZoom(startZoom * (distanceOf(event.touches) / startDistance)),
        { x: anchorX, y: anchorY },
      )
    }
    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) startDistance = 0
    }
    viewport.addEventListener('touchstart', handleTouchStart, { passive: true })
    viewport.addEventListener('touchmove', handleTouchMove, { passive: false })
    viewport.addEventListener('touchend', handleTouchEnd)
    viewport.addEventListener('touchcancel', handleTouchEnd)
    return () => {
      viewport.removeEventListener('touchstart', handleTouchStart)
      viewport.removeEventListener('touchmove', handleTouchMove)
      viewport.removeEventListener('touchend', handleTouchEnd)
      viewport.removeEventListener('touchcancel', handleTouchEnd)
    }
  }, [onZoomAt])

  // 桌面端：Ctrl/Command + 滚轮缩放
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return undefined
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const direction = event.deltaY < 0 ? 1 : -1
      const rect = viewport.getBoundingClientRect()
      onZoomAt(
        clampZoom(zoomRef.current + direction * ZOOM_STEP),
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
      )
    }
    viewport.addEventListener('wheel', handleWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', handleWheel)
  }, [onZoomAt])

  const scale = zoom / 100

  return (
    <div ref={viewportRef} className="fund-page__viewer">
      <div
        className="fund-page__canvas"
        style={{
          width: natural.width * scale,
          height: natural.height * scale,
        }}
      >
        <div
          ref={sheetRef}
          className="fund-page__sheet"
          style={{
            transform: `scale(${scale})`,
            visibility: natural.width > 0 ? 'visible' : 'hidden',
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  )
}

/** 资金拨付：仅业主可见，默认加载当前启用的表格并用 SheetJS 只读预览 */
export default function FundPayment() {
  const { user } = useAuth()
  const owner = isOwnerUser(user)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState<FundPaymentInfo | null>(null)
  const [sheets, setSheets] = useState<SheetData[]>([])
  const [activeSheet, setActiveSheet] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [fullscreen, setFullscreen] = useState(false)
  const anchorRef = useRef<ZoomAnchor | null>(null)

  // 按钮缩放以可视区域中心为锚点
  const changeZoom = useCallback((value: number) => {
    anchorRef.current = null
    setZoom(clampZoom(value))
  }, [])

  // 滚轮 / 捏合缩放以指针或双指中点为锚点
  const zoomAt = useCallback((value: number, anchor: ZoomAnchor) => {
    anchorRef.current = anchor
    setZoom(clampZoom(value))
  }, [])

  const load = useCallback(async () => {
    if (!owner) return
    setLoading(true)
    setError('')
    setSheets([])
    setActiveSheet(0)
    anchorRef.current = null
    setZoom(100)
    setFullscreen(false)
    try {
      const current = await fetchEnabledFundPayment()
      setInfo(current)
      if (!current) return
      const buffer = await fetchFundPaymentFile(current.id)
      const parsed = parseWorkbook(buffer)
      if (parsed.length === 0) {
        setError('表格内容为空')
        return
      }
      setSheets(parsed)
    } catch (caught) {
      setInfo(null)
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [owner])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!fullscreen) return undefined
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

  const currentSheet = sheets[Math.min(activeSheet, Math.max(sheets.length - 1, 0))]

  const selectSheet = (index: number) => {
    setActiveSheet(index)
    anchorRef.current = null
    setZoom(100)
  }

  const renderSheetArea = () => {
    if (!currentSheet) return null
    return (
      <div className="fund-page__sheet-area">
        {sheets.length > 1 && (
          <div className="fund-page__tabs" role="tablist" aria-label="工作表">
            {sheets.map((sheet, index) => (
              <button
                key={`${sheet.name}-${index}`}
                type="button"
                role="tab"
                aria-selected={index === activeSheet}
                className={`fund-page__tab${index === activeSheet ? ' is-active' : ''}`}
                onClick={() => selectSheet(index)}
              >
                {sheet.name}
              </button>
            ))}
          </div>
        )}

        <div className="fund-page__tools">
          <span className="fund-page__sheet-name">
            {currentSheet.name} · 共 {currentSheet.rowCount} 行
          </span>
          <div className="fund-page__zoom" aria-label="缩放控制">
            <button
              type="button"
              disabled={zoom <= MIN_ZOOM}
              aria-label="缩小"
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
            >
              −
            </button>
            <button
              type="button"
              className="fund-page__zoom-value"
              title="点击恢复 100%"
              onClick={() => changeZoom(100)}
            >
              {zoom}%
            </button>
            <button
              type="button"
              disabled={zoom >= MAX_ZOOM}
              aria-label="放大"
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
            >
              +
            </button>
          </div>
        </div>

        <SheetViewport
          key={`${currentSheet.name}-${activeSheet}`}
          html={currentSheet.html}
          zoom={zoom}
          anchorRef={anchorRef}
          onZoomAt={zoomAt}
        />

        <button
          type="button"
          className="fund-page__expand"
          onClick={() => setFullscreen(true)}
          aria-label="全屏查看表格"
          title="全屏查看表格"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
          </svg>
        </button>
      </div>
    )
  }

  return (
    <main className="shell list-page fund-page">
      <PageHeader
        title="资金拨付"
        eyebrow="资金管理"
        crumbs={[{ label: '资金拨付' }]}
      />

      {!owner ? (
        <EmptyState
          title="无权查看"
          description="资金拨付仅业主账号可查看"
          icon="fund"
        />
      ) : loading ? (
        <p className="fund-page__status" role="status">加载中…</p>
      ) : error ? (
        <div className="fund-page__error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { void load() }}>重新加载</button>
        </div>
      ) : !info ? (
        <EmptyState
          title="暂无资金拨付数据"
          description="后台尚未发布可查看的表格"
          icon="fund"
        />
      ) : sheets.length === 0 ? (
        <p className="fund-page__status" role="status">表格解析中…</p>
      ) : (
        <>
          <div className="fund-page__meta">
            <div className="fund-page__meta-main">
              <span className="fund-page__file-name" title={info.fileName}>{info.fileName}</span>
              {info.gmtCreate && (
                <span className="fund-page__time">更新时间：{info.gmtCreate}</span>
              )}
            </div>
            <div className="fund-page__meta-actions">
              <span className="fund-page__hint">只读预览 · 双指/滚轮缩放</span>
            </div>
          </div>

          {!fullscreen && renderSheetArea()}

          {fullscreen && createPortal(
            <div className="fund-page__fullscreen" role="dialog" aria-modal="true" aria-label="表格全屏查看">
              {currentSheet && (
                <SheetViewport
                  key={`fullscreen-${currentSheet.name}-${activeSheet}`}
                  html={currentSheet.html}
                  zoom={zoom}
                  anchorRef={anchorRef}
                  onZoomAt={zoomAt}
                />
              )}

              <div className="fund-page__fullscreen-top">
                <span className="fund-page__fullscreen-title" title={currentSheet?.name}>
                  {currentSheet?.name} · 共 {currentSheet?.rowCount ?? 0} 行
                </span>
              </div>

              <div className="fund-page__fullscreen-controls">
                <div className="fund-page__zoom fund-page__zoom--float" aria-label="缩放控制">
                  <button
                    type="button"
                    disabled={zoom <= MIN_ZOOM}
                    aria-label="缩小"
                    onClick={() => changeZoom(zoom - ZOOM_STEP)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="fund-page__zoom-value"
                    title="点击恢复 100%"
                    onClick={() => changeZoom(100)}
                  >
                    {zoom}%
                  </button>
                  <button
                    type="button"
                    disabled={zoom >= MAX_ZOOM}
                    aria-label="放大"
                    onClick={() => changeZoom(zoom + ZOOM_STEP)}
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="fund-page__expand fund-page__expand--active"
                onClick={() => setFullscreen(false)}
                aria-label="退出全屏"
                aria-pressed="true"
                title="退出全屏"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M4 9h5V4M20 9h-5V4M15 20v-5h5M9 20v-5H4" />
                </svg>
              </button>
            </div>,
            document.body,
          )}
        </>
      )}
    </main>
  )
}
