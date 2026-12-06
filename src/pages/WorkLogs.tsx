import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import { compressImage, MAX_IMAGE_SIZE } from '../services/imageFiles'
import {
  LOG_KIND_LABELS,
  LOG_STATUS_LABELS,
  canReview,
  canSubmit,
  createWorkLog,
  listWorkLogs,
  resubmitWorkLog,
  reviewWorkLog,
  type LogKind,
  type LogStatus,
  type WorkLog,
  type WorkLogImage,
} from '../services/workLogs'
import './ListPage.css'
import './WorkLogs.css'

type Filter = 'all' | LogStatus
type FormMode = { type: 'create' } | { type: 'resubmit'; logId: string }
type ReviewTarget = { id: string; decision: 'approve' | 'reject' }
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'pending', label: '待审核' },
  { id: 'approved', label: '已通过' },
  { id: 'rejected', label: '已驳回' },
]
const MAX_IMAGE_COUNT = 9

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

/** 施工日志 / 监理日志共用页：上报 → 审核 → 通过/驳回 → 重新上报 */
export default function WorkLogs({ kind }: { kind: LogKind }) {
  const { user } = useAuth()
  const [logs, setLogs] = useState<WorkLog[]>(() => listWorkLogs(kind))
  const [filter, setFilter] = useState<Filter>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<FormMode>({ type: 'create' })
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<WorkLogImage[]>([])
  const [formError, setFormError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [detailTarget, setDetailTarget] = useState<WorkLog | null>(null)
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const modalOpen = formOpen || Boolean(reviewTarget) || Boolean(detailTarget) || sheetOpen || Boolean(preview)

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (preview) setPreview(null)
      else if (sheetOpen) setSheetOpen(false)
      else if (detailTarget) setDetailTarget(null)
      else if (reviewTarget) setReviewTarget(null)
      else setFormOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, preview, sheetOpen, detailTarget, reviewTarget])

  function refresh() {
    setLogs(listWorkLogs(kind))
  }

  function openCreate() {
    setFormMode({ type: 'create' })
    setFormTitle(`${LOG_KIND_LABELS[kind]} ${new Date().toLocaleDateString('zh-CN')}`)
    setFormContent('')
    setFormImages([])
    setFormError('')
    setFormOpen(true)
  }

  function openResubmit(log: WorkLog) {
    setFormMode({ type: 'resubmit', logId: log.id })
    setFormTitle(log.title)
    setFormContent(log.content)
    setFormImages(log.images)
    setFormError('')
    setDetailTarget(null)
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = '' // 允许再次选择同一文件
    if (files.length === 0) return
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) {
      setFormError('请选择图片文件')
      return
    }
    if (images.some((file) => file.size > MAX_IMAGE_SIZE)) {
      setFormError('单张图片不能超过 10 MB')
      return
    }
    const room = MAX_IMAGE_COUNT - formImages.length
    if (room <= 0) {
      setFormError(`最多上传 ${MAX_IMAGE_COUNT} 张图片`)
      return
    }
    setProcessing(true)
    setFormError('')
    try {
      const urls = await Promise.all(images.slice(0, room).map(compressImage))
      const next: WorkLogImage[] = urls.map((url, index) => ({
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        name: images[index].name || `日志图片_${index + 1}.jpg`,
        url,
      }))
      setFormImages((current) => [...current, ...next])
      if (images.length > room) setFormError(`已达 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
    } catch {
      setFormError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  function handleSubmit() {
    if (!formContent.trim()) {
      setFormError('请填写日志内容')
      return
    }
    const draft = {
      title: formTitle.trim() || `${LOG_KIND_LABELS[kind]} ${new Date().toLocaleDateString('zh-CN')}`,
      content: formContent.trim(),
      images: formImages,
      author: user?.displayName ?? '现场人员',
    }
    const ok = formMode.type === 'create'
      ? createWorkLog(kind, draft)
      : resubmitWorkLog(kind, formMode.logId, draft)
    if (!ok) {
      setFormError('保存失败，请检查浏览器存储设置')
      return
    }
    setFormOpen(false)
    setFilter('all')
    refresh()
  }

  function handleReview() {
    if (!reviewTarget) return
    const ok = reviewWorkLog(kind, reviewTarget.id, reviewTarget.decision, reviewComment)
    if (!ok) return
    setReviewTarget(null)
    setReviewComment('')
    refresh()
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  function openPreview(image: WorkLogImage, log: WorkLog) {
    setPreview({
      url: image.url,
      kind: 'image',
      alt: `${log.title} · ${image.name}`,
      businessType: 'work-log',
      businessId: null,
    })
  }

  const visibleLogs = filter === 'all' ? logs : logs.filter((log) => log.status === filter)
  const countOf = (id: Filter) => (id === 'all' ? logs.length : logs.filter((log) => log.status === id).length)

  return (
    <main className="shell list-page worklogs-page">
      <PageHeader
        title={LOG_KIND_LABELS[kind]}
        eyebrow="工作日志"
        crumbs={[{ label: LOG_KIND_LABELS[kind] }]}
        description="文字与图片分开填写，上报后由上级审核；通过后可查看，驳回后可修改并重新上报。"
      />

      <div className="worklogs__toolbar">
        <div className="worklogs__filters" role="tablist" aria-label="日志状态">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={filter === item.id ? 'is-active' : ''}
              onClick={() => setFilter(item.id)}
            >
              {item.label}<span className="tabular">{countOf(item.id)}</span>
            </button>
          ))}
        </div>
        <button type="button" className="worklogs__create" onClick={openCreate} disabled={!canSubmit()}>
          <QuickIcon name="notice" />
          上报日志
        </button>
      </div>

      {visibleLogs.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? `暂无${LOG_KIND_LABELS[kind]}` : `暂无${LOG_STATUS_LABELS[filter]}的日志`}
          description="点击「上报日志」填写文字并添加图片"
          icon="notice"
        />
      ) : (
        <ul className="worklogs__list">
          {visibleLogs.map((log) => (
            <li className="worklogs__item" key={log.id}>
              <div className="worklogs__item-head">
                <div className="worklogs__item-meta">
                  <h3>{log.title}</h3>
                  <p>{log.author} · {formatDate(log.createdAt)}</p>
                </div>
                <span className={`worklogs__status is-${log.status}`}>{LOG_STATUS_LABELS[log.status]}</span>
              </div>
              <p className="worklogs__content">{log.content}</p>
              {log.images.length > 0 && (
                <div className="worklogs__thumbs">
                  {log.images.slice(0, 3).map((image) => (
                    <button
                      key={image.id}
                      type="button"
                      className="worklogs__thumb"
                      aria-label={`查看图片：${image.name}`}
                      onClick={() => openPreview(image, log)}
                    >
                      <img src={image.url} alt="" loading="lazy" onError={handleImageError} />
                    </button>
                  ))}
                  {log.images.length > 3 && <span className="worklogs__more">+{log.images.length - 3}</span>}
                </div>
              )}
              {log.status === 'rejected' && (
                <p className="worklogs__reject">驳回原因：{log.reviewComment || '未填写'}</p>
              )}
              <div className="worklogs__actions">
                <button type="button" onClick={() => setDetailTarget(log)}>查看</button>
                {log.status === 'pending' && canReview() && (
                  <>
                    <button type="button" className="is-primary" onClick={() => { setReviewTarget({ id: log.id, decision: 'approve' }); setReviewComment('') }}>审核通过</button>
                    <button type="button" onClick={() => { setReviewTarget({ id: log.id, decision: 'reject' }); setReviewComment('') }}>驳回</button>
                  </>
                )}
                {log.status === 'rejected' && canSubmit() && (
                  <button type="button" className="is-primary" onClick={() => openResubmit(log)}>重新上报</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* 上报表单：文字与图片分开填写 */}
      {formOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setFormOpen(false)}>
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label={formMode.type === 'create' ? '上报日志' : '重新上报日志'} onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{formMode.type === 'create' ? '上报日志' : '重新上报日志'}</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>标题</span>
              <input type="text" value={formTitle} maxLength={60} onChange={(event) => setFormTitle(event.target.value)} placeholder="请输入日志标题" />
            </label>
            <label className="worklogs__field">
              <span>文字内容</span>
              <textarea value={formContent} rows={5} onChange={(event) => setFormContent(event.target.value)} placeholder="填写当天施工/监理情况" />
            </label>
            <div className="worklogs__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="worklogs__form-images">
                {formImages.map((image) => (
                  <span className="worklogs__form-image" key={image.id}>
                    <img src={image.url} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setFormImages((current) => current.filter((item) => item.id !== image.id))}>×</button>
                  </span>
                ))}
                <button type="button" className="worklogs__image-add" onClick={() => setSheetOpen(true)} disabled={processing || formImages.length >= MAX_IMAGE_COUNT}>
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {formError && <p className="worklogs__error" role="alert">{formError}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setFormOpen(false)}>取消</button>
              <button type="button" className="is-primary" onClick={handleSubmit} disabled={processing}>提交上报</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 审核：通过或驳回（驳回需填原因） */}
      {reviewTarget && createPortal(
        <div className="worklogs__backdrop" onClick={() => setReviewTarget(null)}>
          <div className="worklogs__modal worklogs__modal--small" role="dialog" aria-modal="true" aria-label="审核日志" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{reviewTarget.decision === 'approve' ? '审核通过' : '驳回日志'}</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setReviewTarget(null)}>×</button>
            </div>
            {reviewTarget.decision === 'reject' ? (
              <label className="worklogs__field">
                <span>驳回原因</span>
                <textarea value={reviewComment} rows={4} onChange={(event) => setReviewComment(event.target.value)} placeholder="请说明驳回原因，便于上报人修改后重新上报" />
              </label>
            ) : (
              <p className="worklogs__confirm">确认该日志内容无误并通过审核？</p>
            )}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setReviewTarget(null)}>取消</button>
              <button
                type="button"
                className={reviewTarget.decision === 'approve' ? 'is-primary' : 'is-danger'}
                onClick={handleReview}
                disabled={reviewTarget.decision === 'reject' && !reviewComment.trim()}
              >
                确认{reviewTarget.decision === 'approve' ? '通过' : '驳回'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 详情：审核通过后随时查看 */}
      {detailTarget && createPortal(
        <div className="worklogs__backdrop" onClick={() => setDetailTarget(null)}>
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label="日志详情" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{detailTarget.title}</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setDetailTarget(null)}>×</button>
            </div>
            <p className="worklogs__detail-meta">
              {detailTarget.author} · {formatDate(detailTarget.createdAt)} · {LOG_STATUS_LABELS[detailTarget.status]}
            </p>
            <p className="worklogs__detail-content">{detailTarget.content}</p>
            {detailTarget.images.length > 0 && (
              <div className="worklogs__detail-images">
                {detailTarget.images.map((image) => (
                  <button key={image.id} type="button" className="worklogs__thumb" aria-label={`查看图片：${image.name}`} onClick={() => openPreview(image, detailTarget)}>
                    <img src={image.url} alt="" onError={handleImageError} />
                  </button>
                ))}
              </div>
            )}
            {detailTarget.status === 'rejected' && <p className="worklogs__reject">驳回原因：{detailTarget.reviewComment || '未填写'}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setDetailTarget(null)}>关闭</button>
              {detailTarget.status === 'rejected' && canSubmit() && (
                <button type="button" className="is-primary" onClick={() => openResubmit(detailTarget)}>修改并重新上报</button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 拍照 / 图库选择 */}
      {sheetOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="worklogs__sheet" role="dialog" aria-modal="true" aria-label="添加日志图片" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__sheet-head">
              <strong>添加日志图片</strong>
              <span>单张不超过 10 MB，最多 9 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input ref={cameraRef} className="worklogs__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传日志图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="worklogs__file-input" type="file" accept="image/*" multiple aria-label="从图库选择日志图片" onChange={(event) => { void handleFiles(event) }} />

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </main>
  )
}
