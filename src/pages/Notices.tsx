import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import { compressImage, MAX_IMAGE_SIZE } from '../services/imageFiles'
import {
  NOTICE_STATUS_LABELS,
  canDeleteNotice,
  canIssue,
  canReply,
  canReviewNotice,
  countSupervisorNotices,
  createSupervisorNotice,
  deleteSupervisorNotice,
  listSupervisorNotices,
  replySupervisorNotice,
  reviewSupervisorNotice,
  type NoticeImage,
  type NoticeStatus,
  type SupervisorNotice,
} from '../services/supervisorNotices'
import './ListPage.css'
import './Notices.css'

type Filter = 'all' | NoticeStatus
type FormMode = { type: 'create' } | { type: 'reply'; noticeId: string; resubmit: boolean }
type ReviewTarget = { id: string; decision: 'approve' | 'reject' }

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'pending', label: '待回复' },
  { id: 'replied', label: '待审核' },
  { id: 'approved', label: '已通过' },
  { id: 'rejected', label: '已驳回' },
]
const MAX_IMAGE_COUNT = 9

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

/** 监理通知单：监理发起 → 施工单位回复 → 监理通过/驳回 → 驳回后重新回复；业主可删除 */
export default function Notices() {
  const { user } = useAuth()
  const [rows, setRows] = useState<SupervisorNotice[]>(() => listSupervisorNotices())
  const [counts, setCounts] = useState(() => countSupervisorNotices())
  const [filter, setFilter] = useState<Filter>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<FormMode>({ type: 'create' })
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<NoticeImage[]>([])
  const [formError, setFormError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<SupervisorNotice | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const modalOpen = formOpen || Boolean(reviewTarget) || Boolean(deleteTarget) || sheetOpen || Boolean(preview)

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (preview) setPreview(null)
      else if (sheetOpen) setSheetOpen(false)
      else if (deleteTarget) setDeleteTarget(null)
      else if (reviewTarget) setReviewTarget(null)
      else setFormOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, preview, sheetOpen, deleteTarget, reviewTarget])

  function refresh() {
    setRows(listSupervisorNotices())
    setCounts(countSupervisorNotices())
  }

  function openCreate() {
    setFormMode({ type: 'create' })
    setFormTitle('')
    setFormContent('')
    setFormImages([])
    setFormError('')
    setFormOpen(true)
  }

  function openReply(row: SupervisorNotice, resubmit: boolean) {
    setFormMode({ type: 'reply', noticeId: row.id, resubmit })
    setFormTitle('')
    setFormContent(resubmit ? row.replyContent : '')
    setFormImages(resubmit ? row.replyImages : [])
    setFormError('')
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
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
      const next: NoticeImage[] = urls.map((url, index) => ({
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        name: images[index].name || `现场图片_${index + 1}.jpg`,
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

  function handleFormSubmit() {
    if (formMode.type === 'create' && !formTitle.trim()) {
      setFormError('请填写通知事项')
      return
    }
    if (!formContent.trim()) {
      setFormError(formMode.type === 'create' ? '请填写通知内容' : '请填写回复内容')
      return
    }
    const ok = formMode.type === 'create'
      ? createSupervisorNotice({
        title: formTitle,
        content: formContent,
        images: formImages,
        issuer: user?.displayName ?? '项目监理部',
      })
      : replySupervisorNotice(
        formMode.noticeId,
        { content: formContent, images: formImages, replier: user?.displayName ?? '标段一施工项目部' },
        formMode.resubmit,
      )
    if (!ok) {
      setFormError('保存失败，请检查浏览器存储设置')
      return
    }
    setFormOpen(false)
    setFilter('all')
    refresh()
  }

  function openReview(row: SupervisorNotice, decision: 'approve' | 'reject') {
    setReviewTarget({ id: row.id, decision })
    setReviewComment('')
    setReviewError('')
  }

  function handleReview() {
    if (!reviewTarget) return
    if (reviewTarget.decision === 'reject' && !reviewComment.trim()) {
      setReviewError('请填写驳回原因，便于施工单位修改后重新回复')
      return
    }
    const ok = reviewSupervisorNotice(
      reviewTarget.id,
      reviewTarget.decision,
      reviewComment,
      user?.displayName ?? '项目监理部',
    )
    if (!ok) {
      setReviewError('操作失败，请检查浏览器存储设置')
      return
    }
    setReviewTarget(null)
    setReviewComment('')
    refresh()
  }

  function openDelete(row: SupervisorNotice) {
    setDeleteError('')
    setDeleteTarget(row)
  }

  function handleDelete() {
    if (!deleteTarget) return
    if (!deleteSupervisorNotice(deleteTarget.id)) {
      setDeleteError('删除失败，请稍后重试')
      return
    }
    setDeleteTarget(null)
    refresh()
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  function openPreview(image: NoticeImage, row: SupervisorNotice, scope: '通知' | '回复') {
    setPreview({
      url: image.url,
      kind: 'image',
      alt: `${row.title} · ${scope} · ${image.name}`,
      businessType: 'supervisor-notice',
      businessId: row.engineeringId,
    })
  }

  const visibleRows = filter === 'all' ? rows : rows.filter((row) => row.status === filter)

  return (
    <main className="shell list-page notices-page">
      <PageHeader
        title="监理通知单"
        eyebrow="通知管理"
        crumbs={[{ label: '监理通知单' }]}
        description="监理发起图文通知，施工单位回复；监理通过或驳回，驳回可重新回复，业主可删除。"
      />

      <div className="notices__toolbar">
        <div className="notices__filters" role="tablist" aria-label="通知单状态">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={filter === item.id ? 'is-active' : ''}
              onClick={() => setFilter(item.id)}
            >
              {item.label}<span className="tabular">{counts[item.id]}</span>
            </button>
          ))}
        </div>
        {canIssue() && (
          <button type="button" className="notices__create" onClick={openCreate}>发起通知单</button>
        )}
      </div>

      {visibleRows.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? '暂无监理通知单' : `暂无${NOTICE_STATUS_LABELS[filter]}的通知单`}
          description={filter === 'all' ? '点击「发起通知单」发布第一条通知' : '切换上方标签查看其他状态'}
          icon="notice-order"
        />
      ) : (
        <ul className="notices__list">
          {visibleRows.map((row) => (
            <li className="notices__item" key={row.id}>
              <div className="notices__item-head">
                <div className="notices__item-meta">
                  <h3>{row.title}</h3>
                  <p>
                    {row.engineeringId ? (
                      <>
                        <Link to={`/engineering/${row.engineeringId}`}>{row.engineeringName}</Link>
                        <span aria-hidden="true"> · </span>{row.tenderName}
                        <span aria-hidden="true"> · </span>
                      </>
                    ) : null}
                    {row.issuer}<span aria-hidden="true"> · </span>{formatDate(row.createdAt)}
                  </p>
                </div>
                <span className={`notices__status is-${row.status}`}>{NOTICE_STATUS_LABELS[row.status]}</span>
              </div>

              <p className="notices__content">{row.content}</p>

              {row.images.length > 0 && (
                <div className="notices__thumbs">
                  {row.images.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="notices__thumb"
                      aria-label={`查看通知图片：${item.name}`}
                      onClick={() => openPreview(item, row, '通知')}
                    >
                      <img src={item.url} alt="" loading="lazy" onError={handleImageError} />
                    </button>
                  ))}
                </div>
              )}

              {row.replyContent && (
                <div className="notices__reply">
                  <p className="notices__reply-head">施工单位回复 · {row.replier} · {formatDate(row.repliedAt)}</p>
                  <p className="notices__reply-content">{row.replyContent}</p>
                  {row.replyImages.length > 0 && (
                    <div className="notices__thumbs">
                      {row.replyImages.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="notices__thumb"
                          aria-label={`查看回复图片：${item.name}`}
                          onClick={() => openPreview(item, row, '回复')}
                        >
                          <img src={item.url} alt="" loading="lazy" onError={handleImageError} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {row.reviewComment && (
                <p className={`notices__comment${row.status === 'rejected' ? ' is-reject' : ''}`}>
                  {row.status === 'rejected' ? '驳回原因' : '审核意见'}：{row.reviewComment}
                </p>
              )}
              {row.reviewedAt && (
                <p className="notices__reviewed">{row.reviewer} · {formatDate(row.reviewedAt)}</p>
              )}

              <div className="notices__actions">
                {row.status === 'pending' && canReply() && (
                  <button type="button" className="is-primary" onClick={() => openReply(row, false)}>回复通知单</button>
                )}
                {row.status === 'rejected' && canReply() && (
                  <button type="button" className="is-primary" onClick={() => openReply(row, true)}>重新回复</button>
                )}
                {row.status === 'replied' && canReviewNotice() && (
                  <>
                    <button type="button" className="is-primary" onClick={() => openReview(row, 'approve')}>通过</button>
                    <button type="button" onClick={() => openReview(row, 'reject')}>驳回</button>
                  </>
                )}
                {canDeleteNotice() && (
                  <button type="button" className="is-delete" onClick={() => openDelete(row)}>删除</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* 发起通知单 / 施工单位回复 / 驳回后重新回复：文字与图片分开填写 */}
      {formOpen && createPortal(
        <div className="notices__backdrop" onClick={() => setFormOpen(false)}>
          <div
            className="notices__modal"
            role="dialog"
            aria-modal="true"
            aria-label={formMode.type === 'create' ? '发起监理通知单' : '回复监理通知单'}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="notices__modal-head">
              <strong>{formMode.type === 'create' ? '发起通知单' : formMode.resubmit ? '重新回复' : '回复通知单'}</strong>
              <button type="button" className="notices__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            {formMode.type === 'create' && (
              <label className="notices__field">
                <span>通知事项</span>
                <input value={formTitle} onChange={(event) => setFormTitle(event.target.value)} placeholder="如：K0+120 段路基压实度整改" />
              </label>
            )}
            <label className="notices__field">
              <span>{formMode.type === 'create' ? '通知内容' : '回复内容'}</span>
              <textarea
                value={formContent}
                rows={5}
                onChange={(event) => setFormContent(event.target.value)}
                placeholder={formMode.type === 'create' ? '填写通知事项的具体要求与整改时限' : '填写执行情况和整改结果'}
              />
            </label>
            <div className="notices__field">
              <span>现场图片（可拍照或从图库选择，选填）</span>
              <div className="notices__form-images">
                {formImages.map((item) => (
                  <span className="notices__form-image" key={item.id}>
                    <img src={item.url} alt="" onError={handleImageError} />
                    <button
                      type="button"
                      aria-label={`移除图片：${item.name}`}
                      onClick={() => setFormImages((current) => current.filter((image) => image.id !== item.id))}
                    >×</button>
                  </span>
                ))}
                <button
                  type="button"
                  className="notices__image-add"
                  onClick={() => setSheetOpen(true)}
                  disabled={processing || formImages.length >= MAX_IMAGE_COUNT}
                >
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {formError && <p className="notices__error" role="alert">{formError}</p>}
            <div className="notices__modal-actions">
              <button type="button" onClick={() => setFormOpen(false)}>取消</button>
              <button type="button" className="is-primary" onClick={handleFormSubmit} disabled={processing}>
                {formMode.type === 'create' ? '发布通知' : formMode.resubmit ? '重新提交' : '提交回复'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 监理通过或驳回，驳回原因必填 */}
      {reviewTarget && createPortal(
        <div className="notices__backdrop" onClick={() => setReviewTarget(null)}>
          <div className="notices__modal notices__modal--small" role="dialog" aria-modal="true" aria-label="审核回复" onClick={(event) => event.stopPropagation()}>
            <div className="notices__modal-head">
              <strong>{reviewTarget.decision === 'approve' ? '确认通过' : '驳回回复'}</strong>
              <button type="button" className="notices__modal-close" aria-label="关闭" onClick={() => setReviewTarget(null)}>×</button>
            </div>
            {reviewTarget.decision === 'approve' ? (
              <p className="notices__confirm">确认施工单位的回复内容与现场图片符合通知要求，予以通过？</p>
            ) : (
              <label className="notices__field">
                <span>驳回原因（必填）</span>
                <textarea value={reviewComment} rows={4} onChange={(event) => setReviewComment(event.target.value)} placeholder="请说明驳回原因，施工单位修改后可重新回复" />
              </label>
            )}
            {reviewTarget.decision === 'approve' && (
              <label className="notices__field">
                <span>审核意见（选填）</span>
                <textarea value={reviewComment} rows={3} onChange={(event) => setReviewComment(event.target.value)} placeholder="可填写审核说明" />
              </label>
            )}
            {reviewError && <p className="notices__error" role="alert">{reviewError}</p>}
            <div className="notices__modal-actions">
              <button type="button" onClick={() => setReviewTarget(null)}>取消</button>
              <button
                type="button"
                className={reviewTarget.decision === 'approve' ? 'is-primary' : 'is-danger'}
                onClick={handleReview}
              >
                确认{reviewTarget.decision === 'approve' ? '通过' : '驳回'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 业主删除确认 */}
      {deleteTarget && createPortal(
        <div className="notices__backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="notices__modal notices__modal--small" role="dialog" aria-modal="true" aria-label="删除通知单" onClick={(event) => event.stopPropagation()}>
            <div className="notices__modal-head">
              <strong>删除通知单</strong>
              <button type="button" className="notices__modal-close" aria-label="关闭" onClick={() => setDeleteTarget(null)}>×</button>
            </div>
            <p className="notices__confirm">确定删除「{deleteTarget.title}」？删除后不可恢复。</p>
            {deleteError && <p className="notices__error" role="alert">{deleteError}</p>}
            <div className="notices__modal-actions">
              <button type="button" onClick={() => setDeleteTarget(null)}>取消</button>
              <button type="button" className="is-danger" onClick={handleDelete}>确认删除</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 拍照 / 图库选择 */}
      {sheetOpen && createPortal(
        <div className="notices__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="notices__sheet" role="dialog" aria-modal="true" aria-label="添加现场图片" onClick={(event) => event.stopPropagation()}>
            <div className="notices__sheet-head">
              <strong>添加现场图片</strong>
              <span>单张不超过 10 MB，最多 9 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input ref={cameraRef} className="notices__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传现场图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="notices__file-input" type="file" accept="image/*" multiple aria-label="从图库选择现场图片" onChange={(event) => { void handleFiles(event) }} />

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </main>
  )
}
