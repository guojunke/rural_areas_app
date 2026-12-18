import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import EmptyState from './EmptyState'
import MediaLightbox from './MediaLightbox'
import type { MediaItem } from './media'
import type { ProjectTypeRow } from '../constant/rural_areas-data'
import {
  IMAGE_KIND_LABELS,
  UPLOAD_CATEGORY_LABELS,
  consumeImageNotice,
  imageUploadEnabled,
  listEngineeringImages,
  serverImagesAvailable,
  uploadEngineeringImages,
  type UploadCategory,
} from '../services/engineeringImages'
import './EngineeringPhotos.css'

type Notice = { text: string; ok: boolean }

const UPLOAD_CATEGORIES: UploadCategory[] = ['environment', 'drawing']

/**
 * 工程图片：只展示服务器上的图片，按工程量绑定；上传只写服务器，不做任何本机缓存。
 * 目录数据替换由 CatalogProvider 的 key={version} 重挂载路由子树完成，
 * 组件每次挂载直接重读运行时数据即可，无需再订阅 version（重复订阅会导致 DOM 删除冲突）。
 */
export default function EngineeringPhotos({ engineering }: { engineering: ProjectTypeRow }) {
  // 上传成功后目录刷新会重挂载子树，提示由模块级一次性消息跨重挂载带过来
  const [notice, setNotice] = useState<Notice | null>(() => {
    const message = consumeImageNotice()
    return message ? { text: message, ok: true } : null
  })
  const [uploading, setUploading] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  // 后端 uploadImages 必填 category，决定图片归入现场照片还是设计图纸
  const [category, setCategory] = useState<UploadCategory>('environment')
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  // 每次挂载都从运行时目录数据重读，不保留任何本机图片状态
  const images = listEngineeringImages(engineering)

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

  async function handleFiles(event: ChangeEvent<HTMLInputElement>, uploadCategory: UploadCategory) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = '' // 允许再次选择同一文件
    if (files.length === 0) return
    setUploading(true)
    setNotice(null)
    try {
      const result = await uploadEngineeringImages(engineering, files, uploadCategory)
      // 上传接口只返回成功，图片由 CatalogProvider 重新拉取整棵树后重建
      setNotice({ text: result.message, ok: true })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : '上传失败，请稍后重试', ok: false })
    } finally {
      setUploading(false)
    }
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    // 不替换成本地兜底图：只标注加载失败，避免把本机图片混入服务器数据
    event.currentTarget.closest('.eng-photos__thumb')?.classList.add('is-failed')
  }

  const canUpload = imageUploadEnabled()
  const hasServer = serverImagesAvailable()

  return (
    <section className="eng-photos" aria-label="工程图片">
      <div className="eng-photos__head">
        <h3>工程图片</h3>
        <span className="eng-photos__badge tabular">{images.length}</span>
        {canUpload && (
          <button
            type="button"
            className="eng-photos__add"
            onClick={() => setSheetOpen(true)}
            disabled={uploading}
          >
            {uploading ? '正在上传…' : '上传图片'}
          </button>
        )}
      </div>
      {/* <p className="eng-photos__hint">
        {hasServer
          ? '图片来自服务器（现场照片 / 设计图纸 / 定位图标），按工程量自动绑定；上传后立即从服务器刷新，不在本机保存。只有施工单位角色可以上传，单张不超过 10 MB。'
          : '登录后查看该工程量在服务器上的图片。'}
      </p> */}

      {images.length === 0 ? (
        <EmptyState
          title={hasServer ? '服务器暂无工程图片' : '暂无服务器图片'}
          description={hasServer ? '点击上传，拍照或从图库选择' : '请使用真实账号登录，图片从服务器实时获取'}
          compact
          icon="notice"
        />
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
                  // /file/download?fileName= 地址推断不出真实文件名，显式传入供下载使用
                  fileName: image.name,
                })}
              >
                <img src={image.url} alt="" loading="lazy" onError={handleImageError} />
              </button>
              <span className="eng-photos__caption">
                {image.kind ? IMAGE_KIND_LABELS[image.kind] : '服务器图片'}
              </span>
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
              <span>先选择图片类型，再选择来源；图片只保存在服务器</span>
            </div>
            <div className="eng-photos__categories" role="group" aria-label="图片类型">
              {UPLOAD_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="eng-photos__category"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {UPLOAD_CATEGORY_LABELS[item]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="eng-photos__sheet-item is-primary"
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
        onChange={(event) => { void handleFiles(event, category) }}
      />
      <input
        ref={galleryRef}
        className="eng-photos__file-input"
        type="file"
        accept="image/*"
        multiple
        aria-label="从图库选择工程图片"
        onChange={(event) => { void handleFiles(event, category) }}
      />

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </section>
  )
}
