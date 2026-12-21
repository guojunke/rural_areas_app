import { useCallback, useEffect, useRef, useState } from 'react'
// 必须用 legacy 构建：通用构建依赖 Promise.try / URL.parse / Math.sumPrecise /
// Uint8Array.fromBase64 等新 API，旧版 Android WebView 一运行就崩；legacy 内置 core-js 垫片。
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import QuickIcon from './QuickIcon'
import MediaLightbox from './MediaLightbox'
import { isNativeApp } from '../services/attachment'
import type { MediaItem } from './media'
import { downloadKnowledgeAttachment, type KnowledgeAttachment, type KnowledgeKind } from '../services/knowledgeApi'
import './DocumentViewer.css'

// Vite 会把它打包成独立 worker；PDF 解析放到 worker，避免滚动时卡主线程
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()

type ViewerKind = 'pdf' | 'image' | 'other'

type DocumentViewerProps = {
  attachment: KnowledgeAttachment
  kind: KnowledgeKind
  /** 详情页 / 抽屉的额外类名 */
  className?: string
  /** 沉浸全屏（PDF）：外层只切换样式，同一实例不重新加载 PDF */
  immersive?: boolean
  onToggleImmersive?: () => void
}

function viewerKindOf(attachment: KnowledgeAttachment): ViewerKind {
  if (attachment.isPdf) return 'pdf'
  if (attachment.isImage) return 'image'
  return 'other'
}

const clampZoom = (value: number): number => Math.min(2.5, Math.max(0.5, Math.round(value * 100) / 100))

/** 清空滚动容器；不用 replaceChildren，兼容更老的 WebView */
function clearPages(container: HTMLElement): void {
  while (container.firstChild) container.removeChild(container.firstChild)
}

/** PDF 沿用 pdfjs 逐页渲染；图片复用 MediaLightbox 全屏看图；其余格式只给下载引导 */
export default function DocumentViewer({
  attachment, kind, className = '', immersive = false, onToggleImmersive,
}: DocumentViewerProps) {
  const viewerKind = viewerKindOf(attachment)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<HTMLDivElement[]>([])
  const renderTasks = useRef<RenderTask[]>([])
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [pdfStarted, setPdfStarted] = useState(false)
  const [numPages, setNumPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState('')
  const [rendering, setRendering] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [notice, setNotice] = useState('')
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null)
  const loading = viewerKind === 'pdf' && pdfStarted && !pdf && !error

  // PDF 只加载一次；缩放/跳转不重复请求
  useEffect(() => {
    if (viewerKind !== 'pdf' || !pdfStarted) return
    let cancelled = false
    let task: PDFDocumentLoadingTask
    try {
      // getDocument 的同步部分会访问新 API（如 Promise.withResolvers），失败时必须就地兜底；
      // 若让异常从 effect 冒泡，React Router 会把整条路由替换成「页面暂时打不开」。
      task = pdfjsLib.getDocument({ url: attachment.url })
    } catch {
      setError('PDF 加载失败，请下载后查看')
      return
    }
    task.promise.then((doc) => {
      if (cancelled) { void task.destroy(); return }
      setPdf(doc)
      setNumPages(doc.numPages)
    }).catch(() => {
      if (cancelled) return
      setError('PDF 加载失败，请下载后查看')
    })
    return () => {
      cancelled = true
      renderTasks.current.forEach((item) => { try { item.cancel() } catch { /* 已结束 */ } })
      renderTasks.current = []
      void task.destroy().catch(() => {})
    }
  }, [attachment.url, pdfStarted, viewerKind])

  // 逐页渲染为 canvas：用原生滚动容器承载，翻页/缩放全部可控
  useEffect(() => {
    if (viewerKind !== 'pdf' || !pdf || !immersive) return
    const container = scrollRef.current
    if (!container) return
    let cancelled = false
    const tasks: RenderTask[] = []
    renderTasks.current = tasks
    pageRefs.current = []
    clearPages(container)
    setRendering(true)

    const draw = async (): Promise<void> => {
      try {
        const availableWidth = Math.max(260, container.clientWidth - 32)
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        for (let number = 1; number <= pdf.numPages; number += 1) {
          if (cancelled) return
          const page = await pdf.getPage(number)
          if (cancelled) return
          const width = page.getViewport({ scale: 1 }).width
          const viewport = page.getViewport({ scale: (availableWidth / width) * zoom * dpr })
          const holder = document.createElement('div')
          holder.className = 'doc-viewer__page'
          const canvas = document.createElement('canvas')
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          canvas.style.width = `${Math.floor(viewport.width / dpr)}px`
          canvas.style.height = `${Math.floor(viewport.height / dpr)}px`
          const label = document.createElement('span')
          label.className = 'doc-viewer__page-no'
          label.textContent = String(number)
          holder.append(canvas, label)
          container.appendChild(holder)
          pageRefs.current.push(holder)
          const task = page.render({ canvas, viewport })
          tasks.push(task)
          await task.promise.catch(() => { /* 取消渲染时忽略 */ })
        }
      } catch {
        // 旧 WebView 缺 API / 页面异常时只在预览区提示，不把整页交给路由错误边界
        if (!cancelled) setError('PDF 渲染失败，请下载后查看')
      } finally {
        if (!cancelled) setRendering(false)
      }
    }
    void draw()
    return () => {
      cancelled = true
      tasks.forEach((task) => { try { task.cancel() } catch { /* 已结束 */ } })
      clearPages(container)
      pageRefs.current = []
    }
  }, [immersive, pdf, zoom, viewerKind])

  // 滚动时同步当前页码
  useEffect(() => {
    if (viewerKind !== 'pdf' || !immersive) return
    const container = scrollRef.current
    if (!container) return
    let frame = 0
    const onScroll = (): void => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const top = container.scrollTop + 48
        let active = 0
        pageRefs.current.forEach((page, index) => {
          if (page.offsetTop <= top) active = index
        })
        setCurrentPage(active + 1)
      })
    }
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      container.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [immersive, numPages, viewerKind])

  const goToPage = useCallback((number: number): void => {
    const target = Math.min(Math.max(number, 1), numPages || 1)
    const page = pageRefs.current[target - 1]
    const container = scrollRef.current
    if (!page || !container) return
    container.scrollTo({ top: Math.max(0, page.offsetTop - 8), behavior: 'smooth' })
    setCurrentPage(target)
  }, [numPages])

  const changeZoom = useCallback((delta: number): void => {
    setZoom((value) => clampZoom(value + delta))
  }, [])

  /** 图片走项目统一的微信式全屏看图组件：双指缩放、放大拖拽、下载 */
  function openLightbox(): void {
    setLightboxItem({
      url: attachment.url,
      kind: 'image',
      alt: attachment.fileName,
      businessType: 'policy_document',
      businessId: null,
      fileName: attachment.fileName,
    })
  }

  async function handleDownload(): Promise<void> {
    if (downloading) return
    setDownloading(true)
    setNotice('正在下载…')
    try {
      const outcome = await downloadKnowledgeAttachment(attachment)
      setNotice(outcome === 'saved' ? '已开始下载' : outcome === 'opened' ? '已在新窗口打开' : '下载失败，请稍后重试')
    } catch {
      setNotice('下载失败，请稍后重试')
    } finally {
      setDownloading(false)
    }
  }

  if (viewerKind === 'other') {
    const native = isNativeApp()
    return (
      <div className={`doc-viewer doc-viewer--placeholder ${className}`} data-doc-viewer="other">
        <div className="doc-viewer__placeholder" role="status">
          <span className="doc-viewer__sheet-icon"><QuickIcon name={kind} /></span>
          <strong className="doc-viewer__placeholder-title">该文件不支持在线查看</strong>
          <span className="doc-viewer__placeholder-name" title={attachment.fileName}>
            {attachment.fileName}
          </span>
          <span className="doc-viewer__placeholder-desc">
            {native ? (
              <>
                <span className="doc-viewer__placeholder-phrase">Word、表格、压缩包等格式可调用系统应用打开，</span>
                <wbr />
                <span className="doc-viewer__placeholder-phrase">也可下载到本地后查看。</span>
              </>
            ) : (
              <span className="doc-viewer__placeholder-phrase">暂不支持在线查看，可下载到本地后用其他应用打开。</span>
            )}
          </span>
          {notice && <p className="doc-viewer__foot" role="status" aria-live="polite">{notice}</p>}
        </div>
      </div>
    )
  }

  if (viewerKind === 'image') {
    return (
      <>
        <button
          type="button"
          className={`doc-viewer__image-thumbnail ${className}`}
          onClick={openLightbox}
          aria-label={`放大查看：${attachment.fileName}`}
          title="点击放大查看"
        >
          <img src={attachment.url} alt={attachment.fileName} />
        </button>
        {lightboxItem && <MediaLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />}
      </>
    )
  }

  if (!immersive) {
    return (
      <button
        type="button"
        className={`doc-viewer__pdf-entry ${className}`}
        onClick={() => {
          setPdfStarted(true)
          onToggleImmersive?.()
        }}
        aria-label={`点击查看文件内容：${attachment.fileName}`}
      >
        点击查看文件内容
      </button>
    )
  }

  return (
    <>
      <div className={`doc-viewer ${immersive ? 'is-immersive' : ''} ${className}`} data-doc-viewer={viewerKind}>
        <div className="doc-viewer__toolbar" role="toolbar" aria-label="文件查看工具">
          <button type="button" onClick={() => goToPage(currentPage - 1)} disabled={currentPage <= 1} aria-label="上一页" title="上一页">‹</button>
          <span className="doc-viewer__page-indicator tabular" aria-live="polite">
            <input
              type="number"
              min={1}
              max={numPages || 1}
              value={currentPage}
              aria-label="当前页码"
              onChange={(event) => goToPage(Number(event.target.value) || 1)}
            />
            <span>/ {numPages || '—'}</span>
          </span>
          <button type="button" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= numPages} aria-label="下一页" title="下一页">›</button>
          <span className="doc-viewer__spacer" />
          {onToggleImmersive && (
            <button
              type="button"
              className="doc-viewer__text-btn doc-viewer__immersive"
              onClick={onToggleImmersive}
              title={immersive ? '退出全屏' : '全屏查看 PDF'}
            >{immersive ? '退出全屏' : '⤢ 全屏'}</button>
          )}
          <button type="button" onClick={() => changeZoom(-0.25)} disabled={zoom <= 0.5} aria-label="缩小" title="缩小">−</button>
          <span className="doc-viewer__zoom tabular">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => changeZoom(0.25)} disabled={zoom >= 2.5} aria-label="放大" title="放大">＋</button>
          <button type="button" className="doc-viewer__fit" onClick={() => setZoom(1)} title="恢复适应宽度">适应</button>
          <button
            type="button"
            className="doc-viewer__text-btn doc-viewer__window"
            onClick={() => window.open(attachment.url, '_blank', 'noopener,noreferrer')}
            title="在新窗口打开"
          >新窗口</button>
          <button
            type="button"
            className="doc-viewer__text-btn"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-busy={downloading}
            title={attachment.fileName}
          >{downloading ? '下载中…' : '下载'}</button>
        </div>

        <div className="doc-viewer__scroll" ref={scrollRef} tabIndex={0} aria-label="文件内容，可滚动翻页">
          {loading ? (
            <p className="doc-viewer__status">正在加载 PDF…</p>
          ) : error ? (
            <p className="doc-viewer__status is-error">{error}</p>
          ) : null}
        </div>
        {(rendering || notice) && (
          <p className="doc-viewer__foot" role="status" aria-live="polite">{rendering ? '正在绘制页面…' : notice}</p>
        )}
      </div>
    </>
  )
}
