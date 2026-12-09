import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { downloadImage } from '../services/downloadImage'
import type { MediaItem } from './media'
import './MediaLightbox.css'

type MediaLightboxProps = {
  /** 只预览这一张，无左右切换 */
  item: MediaItem
  onClose: () => void
}

type Transform = { scale: number; x: number; y: number }

const MIN_SCALE = 1
const MAX_SCALE = 5

type Gesture = {
  startX: number
  startY: number
  originX: number
  originY: number
  pinchStart: number
  pinchScale: number
  moved: boolean
}

/** 全屏看图：单击任意处关闭；双指缩放、放大后拖拽平移；右下角下载 */
export default function MediaLightbox({ item, onClose }: MediaLightboxProps) {
  const [transform, setTransform] = useState<Transform>({ scale: 1, x: 0, y: 0 })
  const [failed, setFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [closing, setClosing] = useState(false)

  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<Gesture | null>(null)
  const dismissTimer = useRef<number | null>(null)
  /** 双指结束后抑制紧随的 click，避免松手时误关闭 */
  const suppressClick = useRef(false)

  const requestClose = useCallback(() => {
    if (dismissTimer.current !== null) return
    setClosing(true)
    dismissTimer.current = window.setTimeout(onClose, 140)
  }, [onClose])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        requestClose()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      if (dismissTimer.current !== null) window.clearTimeout(dismissTimer.current)
    }
  }, [requestClose])

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    event.currentTarget.setPointerCapture(event.pointerId)

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = {
        startX: (a.x + b.x) / 2,
        startY: (a.y + b.y) / 2,
        originX: transform.x,
        originY: transform.y,
        pinchStart: Math.hypot(a.x - b.x, a.y - b.y),
        pinchScale: transform.scale,
        moved: true,
      }
    } else {
      gesture.current = {
        startX: event.clientX,
        startY: event.clientY,
        originX: transform.x,
        originY: transform.y,
        pinchStart: 0,
        pinchScale: transform.scale,
        moved: false,
      }
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const active = gesture.current

    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const centerX = (a.x + b.x) / 2
      const centerY = (a.y + b.y) / 2
      const nextScale = Math.min(MAX_SCALE, Math.max(
        MIN_SCALE,
        active.pinchScale * (distance / (active.pinchStart || 1)),
      ))
      setTransform({
        scale: nextScale,
        x: active.originX + (centerX - active.startX),
        y: active.originY + (centerY - active.startY),
      })
      return
    }

    const dx = event.clientX - active.startX
    const dy = event.clientY - active.startY
    if (!active.moved && Math.hypot(dx, dy) < 6) return
    active.moved = true
    setDragging(true)
    // 只有放大后才允许拖拽平移；100% 时手指移动什么都不做，松手即关闭
    if (active.pinchScale > MIN_SCALE) {
      setTransform((current) => ({ ...current, x: active.originX + dx, y: active.originY + dy }))
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current
    pointers.current.delete(event.pointerId)
    gesture.current = null
    if (!active || pointers.current.size > 0) return
    setDragging(false)

    // 双指手势结束：抑制随后的 click，图片保持当前缩放
    if (active.pinchStart > 0) {
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
      setTransform((current) => (current.scale <= MIN_SCALE ? { scale: 1, x: 0, y: 0 } : current))
      return
    }

    // 拖拽过（放大后平移）不关闭
    if (active.moved) {
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
      return
    }

    // 单击关闭由 click 事件统一处理，避免触摸端 pointerup 与 click 重复触发
  }

  function handlePointerCancel() {
    pointers.current.clear()
    gesture.current = null
    setDragging(false)
  }

  function handleClick() {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    // 点图片或空白处都关闭，只有下载按钮通过 stopPropagation 豁免
    requestClose()
  }

  return createPortal(
    <div className={`media-viewer${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label="图片预览">
      <div
        className="media-viewer__stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClick={handleClick}
      >
        <div
          className="media-viewer__media"
          style={{
            transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
            transition: dragging ? 'none' : undefined,
          }}
        >
          {failed ? (
            <div className="media-viewer__error" role="status">图片暂不可用</div>
          ) : item.kind === 'video' ? (
            <video src={item.url} controls autoPlay playsInline aria-label={item.alt} onError={() => setFailed(true)} onClick={(e) => e.stopPropagation()} />
          ) : (
            <img src={item.url} alt={item.alt} draggable={false} onError={() => setFailed(true)} />
          )}
        </div>

        {item.kind === 'image' && !failed && (
          <button
            type="button"
            className="media-viewer__download"
            onPointerDown={(event) => event.stopPropagation()}
            onPointerMove={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              void downloadImage(item.url, item.fileName)
            }}
            aria-label="下载图片"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M12 3.5v11" />
              <path d="m7.5 10 4.5 4.5 4.5-4.5" />
              <path d="M4.5 17.5v3h15v-3" />
            </svg>
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
