import { useEffect, useRef, useState } from 'react'
import QuickIcon from './QuickIcon'
import type { MediaItem } from './media'
import './MediaLightbox.css'

type MediaLightboxProps = {
  items: MediaItem[]
  index: number
  onClose: () => void
  onChange: (index: number) => void
}

/** 居中大图浮层：查看图片 / 播放视频，Esc 关闭、左右切换、焦点归还 */
export default function MediaLightbox({ items, index, onClose, onChange }: MediaLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const current = items[index]
  // 记录失败项的索引而非布尔值：切换媒体时自然失效，无需 effect 同步
  const [failedIndex, setFailedIndex] = useState<number | null>(null)
  const failed = failedIndex === index

  useEffect(() => {
    if (!current) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') onChange((index - 1 + items.length) % items.length)
      if (event.key === 'ArrowRight') onChange((index + 1) % items.length)
      if (event.key === 'Tab') {
        // 焦点陷阱：只保留关闭与左右切换按钮
        const focusables = Array.from(
          document.querySelectorAll<HTMLElement>('.media-viewer button'),
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [current, index, items.length, onClose, onChange])

  if (!current) return null

  return (
    <div className="media-viewer" role="dialog" aria-modal="true" aria-label="媒体查看器" onClick={onClose}>
      <div className="media-viewer__panel" onClick={(event) => event.stopPropagation()}>
        <div className="media-viewer__bar">
          <span className="media-viewer__title">施工进度影像</span>
          <span className="media-viewer__count tabular">{index + 1} / {items.length}</span>
          <button ref={closeRef} type="button" className="media-viewer__close" onClick={onClose} aria-label="关闭">
            <QuickIcon name="query" />
          </button>
        </div>

        <div className="media-viewer__stage">
          {failed ? (
            <div className="media-viewer__error" role="status">
              <span className="media-viewer__error-icon" aria-hidden="true">▧</span>
              <p>媒体暂不可用</p>
            </div>
          ) : current.kind === 'video' ? (
            <video src={current.url} controls autoPlay playsInline aria-label={current.alt} onError={() => setFailedIndex(index)} />
          ) : (
            <img src={current.url} alt={current.alt} onError={() => setFailedIndex(index)} />
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                className="media-viewer__nav media-viewer__nav--prev"
                onClick={() => onChange((index - 1 + items.length) % items.length)}
                aria-label="上一个"
              >
                ←
              </button>
              <button
                type="button"
                className="media-viewer__nav media-viewer__nav--next"
                onClick={() => onChange((index + 1) % items.length)}
                aria-label="下一个"
              >
                →
              </button>
            </>
          )}
        </div>

        <p className="media-viewer__caption">{current.alt}</p>
      </div>
    </div>
  )
}
