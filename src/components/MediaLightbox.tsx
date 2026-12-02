import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import QuickIcon from './QuickIcon'
import type { MediaItem } from './media'
import './MediaLightbox.css'

type MediaLightboxProps = {
  item: MediaItem
  onClose: () => void
}

/** 单张图片 / 单个视频预览，Esc 关闭并锁定页面滚动 */
export default function MediaLightbox({ item, onClose }: MediaLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const failed = failedUrl === item.url

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        const focusables = Array.from(
          document.querySelectorAll<HTMLElement>('.media-viewer button, .media-viewer video[controls]'),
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
  }, [item.url, onClose])

  return createPortal(
    <div className="media-viewer" role="dialog" aria-modal="true" aria-label={item.kind === 'image' ? '图片预览' : '视频播放'} onClick={onClose}>
      <div className="media-viewer__panel" onClick={(event) => event.stopPropagation()}>
        <div className="media-viewer__bar">
          <span className="media-viewer__title">{item.kind === 'image' ? '图片预览' : '视频播放'}</span>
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
          ) : item.kind === 'video' ? (
            <video src={item.url} controls autoPlay playsInline aria-label={item.alt} onError={() => setFailedUrl(item.url)} />
          ) : (
            <img src={item.url} alt={item.alt} onError={() => setFailedUrl(item.url)} />
          )}
        </div>

        <p className="media-viewer__caption">{item.alt}</p>
      </div>
    </div>,
    document.body,
  )
}
