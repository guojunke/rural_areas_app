import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import ContourBanner from './ContourBanner'
import MediaLightbox from './MediaLightbox'
import { latestMedia, type MediaItem } from './media'
import './MediaCarousel.css'

type MediaCarouselProps = {
  /**
   * 后端现场影音（已按「是否app显示」过滤）。传入空数组表示确实没有可展示的数据；
   * 不传 / null 表示接口未取到，此时回落到本机演示数据。
   */
  items?: MediaItem[] | null
}

/** 现场影音轮播：展示「是否app显示=是」的记录（最多 3 条），未取到接口数据时回落演示媒体 */
export default function MediaCarousel({ items }: MediaCarouselProps) {
  const media: MediaItem[] = items ?? latestMedia(3)
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [dragOffset, setDragOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [lightbox, setLightbox] = useState<MediaItem | null>(null)
  const [mediaError, setMediaError] = useState<Set<number>>(() => new Set())

  function markMediaError(index: number) {
    setMediaError((current) => new Set(current).add(index))
  }
  const dragState = useRef<{ x: number; y: number; id: number; active: boolean } | null>(null)
  const suppressClick = useRef(false)
  const viewportWidth = useRef(1)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setReduceMotion(event.matches)
    motion.addEventListener('change', onChange)
    return () => motion.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (paused || reduceMotion || media.length < 2) return
    const timer = window.setInterval(() => setActive((current) => (current + 1) % media.length), 6000)
    return () => window.clearInterval(timer)
  }, [paused, reduceMotion, media.length, active])

  function goTo(direction: -1 | 1) {
    if (media.length === 0) return
    setActive((current) => (current + direction + media.length) % media.length)
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragState.current = { x: event.clientX, y: event.clientY, id: event.pointerId, active: false }
    viewportWidth.current = event.currentTarget.clientWidth || 1
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = dragState.current
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.active) {
      if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return
      start.active = true
      setDragging(true)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const atEdge = (active === 0 && dx > 0) || (active === media.length - 1 && dx < 0)
    setDragOffset(atEdge ? dx * 0.3 : dx)
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const start = dragState.current
    dragState.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (start.active) {
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
    }
    setDragging(false)
    setDragOffset(0)
    const threshold = Math.min(60, viewportWidth.current * 0.12)
    if (start.active && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy)) {
      goTo(dx < 0 ? 1 : -1)
    }
  }

  function handleViewportClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (suppressClick.current) { suppressClick.current = false; return }
    if (lightbox !== null) return
    const rect = event.currentTarget.getBoundingClientRect()
    goTo(event.clientX - rect.left < rect.width / 2 ? -1 : 1)
  }

  if (media.length === 0) {
    return (
      <ContourBanner className="home-carousel__banner">
        <div className="media-carousel__placeholder" role="img" aria-label="暂无可展示的现场影音">
          <span>暂无可展示的现场影音</span>
        </div>
      </ContourBanner>
    )
  }

  return (
    <>
      <ContourBanner className="home-carousel__banner">
        <div
          className={`media-carousel__viewport${dragging ? ' is-dragging' : ''}`}
          role="group"
          aria-label="现场影音轮播"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { dragState.current = null; setDragging(false); setDragOffset(0) }}
          onClick={handleViewportClick}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setPaused(false)
          }}
        >
          <div
            className="media-carousel__track"
            style={{ transform: `translateX(calc(-${active * 100}% + ${dragOffset}px))`, transition: dragging ? 'none' : undefined }}
          >
            {media.map((item, index) => (
              <div className="media-carousel__slide" key={`${item.url}-${index}`} aria-hidden={index !== active}>
                <button
                  type="button"
                  className="media-carousel__media"
                  onClick={(event) => { event.stopPropagation(); setLightbox(item) }}
                  aria-label={`放大查看：${item.alt}`}
                >
                  {item.kind === 'video' ? (
                    <video src={item.url} muted loop playsInline preload="metadata" onError={() => markMediaError(index)} />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.alt}
                      loading={index === 0 ? 'eager' : 'lazy'}
                      onError={() => markMediaError(index)}
                    />
                  )}
                  {mediaError.has(index) && (
                    <span className="media-carousel__error" role="status">
                      <span className="media-carousel__error-icon" aria-hidden="true">▧</span>
                      <span>媒体暂不可用</span>
                    </span>
                  )}
                  <span className="media-carousel__zoom" aria-hidden="true">⤢</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {!reduceMotion && media.length > 1 && (
          <div className="home-carousel__timer" aria-hidden="true">
            <span key={active} style={{ animationPlayState: paused ? 'paused' : 'running' }} />
          </div>
        )}

        <div className="home-carousel__caption" aria-live="polite">
          {/* <span className="home-carousel__caption-tag">现场影音</span> */}
          <span className="home-carousel__caption-text">{media[active]?.alt ?? ''}</span>
        </div>

        <div className="home-carousel__controls">
          <button type="button" className="home-carousel__arrow" onClick={() => goTo(-1)} aria-label="上一张">←</button>
          <div className="home-carousel__dots" role="group" aria-label="选择媒体">
            {media.map((item, index) => (
              <button
                type="button"
                key={`${item.url}-dot-${index}`}
                className={index === active ? 'is-active' : ''}
                onClick={() => setActive(index)}
                aria-label={`第 ${index + 1} 张`}
                aria-current={index === active}
              />
            ))}
          </div>
          <span className="home-carousel__count tabular" aria-hidden="true">
            {String(active + 1).padStart(2, '0')} / {String(media.length).padStart(2, '0')}
          </span>
          <button type="button" className="home-carousel__arrow" onClick={() => goTo(1)} aria-label="下一张">→</button>
        </div>
      </ContourBanner>

      {lightbox !== null && (
        <MediaLightbox item={lightbox} onClose={() => setLightbox(null)} />
      )}
    </>
  )
}
