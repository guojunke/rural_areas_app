import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import EmptyState from './EmptyState'
import MediaLightbox from './MediaLightbox'
import type { MediaItem } from './media'
import heroImage from '../assets/hero.png'
import type { ProjectTypeRow } from '../constant/rural_areas-data'
import {
  ENGINEERING_IMAGE_LIMITS,
  fetchRemoteEngineeringImages,
  hydrateEngineeringImages,
  imageApiEnabled,
  listEngineeringImages,
  removeEngineeringImage,
  uploadEngineeringImages,
  type EngineeringImage,
} from '../services/engineeringImages'
import './EngineeringPhotos.css'

type Notice = { text: string; ok: boolean }
type PhotoState = { id: number; images: EngineeringImage[]; notice: Notice | null }

function readImages(row: ProjectTypeRow): EngineeringImage[] {
  hydrateEngineeringImages(row)
  return listEngineeringImages(row)
}

/** 工程图片：拍照/图库上传、缩略图回显、点击查看大图 */
export default function EngineeringPhotos({ engineering }: { engineering: ProjectTypeRow }) {
  // 图片与提示按工程 id 存放，切换到另一项工程时旧状态自动失效，无需重置 effect
  const [photoState, setPhotoState] = useState<PhotoState>(() => ({
    id: engineering.id,
    images: readImages(engineering),
    notice: null,
  }))
  const [uploading, setUploading] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const stateMatches = photoState.id === engineering.id
  const images = stateMatches ? photoState.images : readImages(engineering)
  const notice = stateMatches ? photoState.notice : null

  // 接口可用时补充读取库内图片（异步，失败静默降级）
  useEffect(() => {
    let cancelled = false
    if (imageApiEnabled()) {
      void fetchRemoteEngineeringImages(engineering).then((remote) => {
        if (cancelled || remote.length === 0) return
        setPhotoState((state) => {
          const current = state.id === engineering.id ? state.images : readImages(engineering)
          const known = new Set(current.map((image) => image.url))
          return {
            id: engineering.id,
            images: [...current, ...remote.filter((image) => !known.has(image.url))],
            notice: state.notice,
          }
        })
      })
    }
    return () => { cancelled = true }
  }, [engineering])

  // 上传面板打开时锁定背景滚动，支持 Esc 关闭
  useEffect(() => {
    if (!sheetOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSheetOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [sheetOpen])

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = '' // 允许再次选择同一文件
    if (files.length === 0) return
    setUploading(true)
    setPhotoState((state) => ({ ...state, id: engineering.id, notice: null }))
    try {
      const result = await uploadEngineeringImages(engineering, files)
      setPhotoState((state) => {
        const current = state.id === engineering.id ? state.images : readImages(engineering)
        return {
          id: engineering.id,
          images: [
            ...result.images,
            ...current.filter((image) => !result.images.some((next) => next.id === image.id)),
          ],
          notice: { text: result.message, ok: true },
        }
      })
    } catch (error) {
      setPhotoState((state) => ({
        ...state,
        id: engineering.id,
        notice: { text: error instanceof Error ? error.message : '上传失败，请稍后重试', ok: false },
      }))
    } finally {
      setUploading(false)
    }
  }

  function handleRemove(image: EngineeringImage) {
    if (!removeEngineeringImage(engineering, image)) {
      setPhotoState((state) => ({
        ...state,
        id: engineering.id,
        notice: { text: '移除失败，请稍后重试', ok: false },
      }))
      return
    }
    setPhotoState((state) => {
      const current = state.id === engineering.id ? state.images : readImages(engineering)
      return {
        id: engineering.id,
        images: current.filter((item) => item.id !== image.id),
        notice: { text: '已移除本机图片，库内图片不受影响', ok: true },
      }
    })
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  const full = images.length >= ENGINEERING_IMAGE_LIMITS.maxCount

  return (
    <section className="eng-photos" aria-label="工程图片">
      <div className="eng-photos__head">
        <h3>工程图片</h3>
        <span className="eng-photos__badge tabular">{images.length}/{ENGINEERING_IMAGE_LIMITS.maxCount}</span>
        <button
          type="button"
          className="eng-photos__add"
          onClick={() => setSheetOpen(true)}
          disabled={uploading || full}
        >
          {uploading ? '正在上传…' : '上传图片'}
        </button>
      </div>
      <p className="eng-photos__hint">
        支持拍照或从图库选择；库内图片初始自动读取，新增图片上传后立即回显。单张不超过 10 MB，最多 9 张。
      </p>

      {images.length === 0 ? (
        <EmptyState title="暂无工程图片" description="点击上传，拍照或从图库选择" compact icon="notice" />
      ) : (
        <ul className="eng-photos__grid">
          {images.map((image) => (
            <li className="eng-photos__item" key={image.id}>
              <button
                type="button"
                className="eng-photos__thumb"
                aria-label={`查看图片：${image.name}`}
                onClick={() => setPreview({
                  url: image.url,
                  kind: 'image',
                  alt: `${engineering.name} · ${image.name}`,
                  businessType: 'project_type_icon',
                  businessId: engineering.id,
                })}
              >
                <img src={image.url} alt="" loading="lazy" onError={handleImageError} />
              </button>
              <span className="eng-photos__caption">
                {image.source === 'local' ? '本机上传' : '库内图片'}
              </span>
              {image.source === 'local' && (
                <button
                  type="button"
                  className="eng-photos__remove"
                  aria-label={`删除图片：${image.name}`}
                  onClick={() => handleRemove(image)}
                >×</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {notice && (
        <p className={`eng-photos__notice${notice.ok ? '' : ' is-error'}`} role="status">{notice.text}</p>
      )}

      {sheetOpen && createPortal(
        <div className="eng-photos__backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="eng-photos__sheet"
            role="dialog"
            aria-modal="true"
            aria-label="添加工程图片"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="eng-photos__sheet-head">
              <strong>添加工程图片</strong>
              <span>拍照或从图库选择，最多 9 张</span>
            </div>
            <button
              type="button"
              className="eng-photos__sheet-item"
              onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}
            >拍照</button>
            <button
              type="button"
              className="eng-photos__sheet-item"
              onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}
            >从图库选择</button>
            <button type="button" className="eng-photos__sheet-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input
        ref={cameraRef}
        className="eng-photos__file-input"
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        aria-label="拍照上传工程图片"
        onChange={(event) => { void handleFiles(event) }}
      />
      <input
        ref={galleryRef}
        className="eng-photos__file-input"
        type="file"
        accept="image/*"
        multiple
        aria-label="从图库选择工程图片"
        onChange={(event) => { void handleFiles(event) }}
      />

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </section>
  )
}
