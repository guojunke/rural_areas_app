import { useCallback, useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import {
  NOTICE_PHASE_LABELS,
  NOTICE_STATUS_LABELS,
  MAX_NOTICE_IMAGE_COUNT,
  canReplyNotice,
  canReviewNotice,
  fetchNoticeDetail,
  fetchNoticePermissions,
  noticeImageUrl,
  prepareNoticeImages,
  replyNotice,
  reviewNotice,
  validateNoticeImages,
  type NoticeDetail as NoticeDetailData,
  type NoticeEntry,
  type NoticeImage,
  type NoticePermissions,
} from '../services/supervisorNotices'
import './ListPage.css'
import './WorkLogs.css'
import './WorkLogDetail.css'
import './NoticeDetail.css'

const BACK_PATH = '/notices'

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后重试'
}

/** 通知单详情独立页：时间线展示发起与每轮回复，回复 / 重新回复 / 审核在此完成。 */
export default function NoticeDetail() {
  const { id = '' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const demo = Boolean(user?.demo)
  const requestKey = id

  const [permissions, setPermissions] = useState<NoticePermissions>({
    canIssue: false, canReply: false, canReview: false,
  })
  const [detail, setDetail] = useState<NoticeDetailData | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [processing, setProcessing] = useState(false)

  const [reviewTarget, setReviewTarget] = useState<'approve' | 'reject' | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [resubmit, setResubmit] = useState(false)
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<NoticeImage[]>([])
  const [formError, setFormError] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const loading = Boolean(id) && loadedKey !== requestKey
  const reviewAllowed = canReviewNotice(permissions)
  const replyAllowed = canReplyNotice(permissions)
  const modalOpen = Boolean(reviewTarget) || formOpen || sheetOpen || Boolean(preview)

  const load = useCallback(async () => {
    if (!id) return
    try {
      const value = await fetchNoticeDetail(demo, id)
      setDetail(value)
      setError('')
      setLoadedKey(id)
    } catch (caught) {
      setDetail(null)
      setError(messageOf(caught))
      setLoadedKey(id)
    }
  }, [demo, id])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    let active = true
    void fetchNoticePermissions(demo).then((value) => {
      if (active) setPermissions(value)
    }).catch(() => {
      if (active) setPermissions({ canIssue: false, canReply: false, canReview: false })
    })
    return () => {
      active = false
    }
  }, [demo])

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (preview) setPreview(null)
      else if (sheetOpen) setSheetOpen(false)
      else if (formOpen) setFormOpen(false)
      else setReviewTarget(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, preview, sheetOpen, formOpen])

  async function handleReview() {
    if (!detail || !reviewTarget) return
    if (reviewTarget === 'reject' && !reviewComment.trim()) {
      setReviewError('请填写操作意见，便于施工单位修改后重新回复')
      return
    }
    setProcessing(true)
    setReviewError('')
    try {
      await reviewNotice(demo, detail.id, reviewTarget, reviewComment)
      setReviewTarget(null)
      setReviewComment('')
      navigate(BACK_PATH, { replace: true })
    } catch (caught) {
      setReviewError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  function openReply(isResubmit: boolean) {
    const latest = detail?.entries[detail.entries.length - 1]
    setResubmit(isResubmit)
    setFormContent(isResubmit ? latest?.content ?? '' : '')
    setFormImages(isResubmit ? latest?.images ?? [] : [])
    setFormError('')
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const invalid = validateNoticeImages(files, formImages.length)
    if (invalid) {
      setFormError(invalid)
      return
    }
    const room = MAX_NOTICE_IMAGE_COUNT - formImages.length
    setProcessing(true)
    setFormError('')
    try {
      const images = await prepareNoticeImages(files.slice(0, room))
      setFormImages((current) => [...current, ...images])
      if (files.length > room) setFormError(`已达 ${MAX_NOTICE_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
    } catch {
      setFormError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  async function handleReply() {
    if (!detail) return
    if (!formContent.trim()) {
      setFormError('请填写回复内容')
      return
    }
    setProcessing(true)
    setFormError('')
    try {
      await replyNotice(demo, detail.id, {
        content: formContent.trim(), images: formImages,
      }, resubmit)
      setFormOpen(false)
      navigate(BACK_PATH, { replace: true })
    } catch (caught) {
      setFormError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  function openPreview(image: NoticeImage, alt: string) {
    setPreview({
      url: noticeImageUrl(image),
      kind: 'image',
      alt,
      businessType: 'supervisor_notice_entry',
      businessId: typeof detail?.id === 'number' ? detail.id : null,
    })
  }

  const seqParam = Number(searchParams.get('seq'))
  const displayNo = Number.isInteger(seqParam) && seqParam > 0 ? seqParam : (detail?.serialNo ?? 1)
  const pageTitle = detail ? `第 ${displayNo} 号通知单` : '通知单详情'
  const entries = detail ? [...detail.entries].sort((a, b) => b.round - a.round) : []
  const showReview = Boolean(detail?.status === 'replied' && reviewAllowed)
  const showReply = Boolean(detail?.status === 'pending' && replyAllowed)
  const showResubmit = Boolean(detail?.status === 'rejected' && replyAllowed)

  function renderEntry(entry: NoticeEntry) {
    return (
      <li className="worklogs__timeline-item" key={entry.id}>
        <div className="worklogs__timeline-head">
          <strong>第 {entry.round} 轮 · {NOTICE_PHASE_LABELS[entry.phase]}</strong>
          <span className={`worklogs__status is-${entry.status}`}>{NOTICE_STATUS_LABELS[entry.status]}</span>
        </div>
        <p className="worklogs__detail-meta">{entry.userName} · {formatDate(entry.submitTime)}</p>
        <p className="worklogs__detail-content">{entry.content}</p>
        {entry.images.length > 0 && (
          <div className="worklogs__detail-images">
            {entry.images.map((image, index) => (
              <button
                key={image.id ?? `${image.url}-${index}`}
                type="button"
                className="worklogs__thumb"
                aria-label={`查看图片：${image.name}`}
                onClick={() => openPreview(image, `第 ${entry.round} 轮 · ${image.name}`)}
              >
                <img src={noticeImageUrl(image)} alt="" onError={handleImageError} />
              </button>
            ))}
          </div>
        )}
        {(entry.reviewComment || entry.reviewerName) && (
          <p className="worklogs__reject">
            {entry.status === 'rejected' ? '驳回原因' : '审核意见'}：{entry.reviewComment || '未填写'}
            {entry.reviewerName && ` · ${entry.reviewerName} · ${formatDate(entry.reviewedAt)}`}
          </p>
        )}
      </li>
    )
  }

  return (
    <main className="shell list-page worklog-detail list-page--viewport">
      <PageHeader
        title={pageTitle}
        eyebrow="通知管理"
        crumbs={[
          { label: '监理通知单', to: BACK_PATH },
          { label: '通知单详情' },
        ]}
        hideMeta
        action={
          <button type="button" className="worklog-detail__back" onClick={() => navigate(BACK_PATH)}>返回列表</button>
        }
      />

      <div className="list-page__scroll">
        {!id ? (
          <p className="worklogs__error" role="alert">通知单地址无效</p>
        ) : loading ? (
          <p className="worklogs__loading">加载中…</p>
        ) : error ? (
          <p className="worklogs__error" role="alert">{error}</p>
        ) : detail && (
          <section className="worklog-detail__panel">
            <h2 className="notice-detail__title">{detail.title}</h2>
            <p className="notice-detail__meta">发起人 {detail.issuerName} · 最近提交 {formatDate(detail.submitTime)}</p>
            <ol className="worklogs__timeline">
              {entries.map(renderEntry)}
            </ol>
          </section>
        )}
      </div>

      {(showReview || showReply || showResubmit) && (
        <div className="list-page__footer">
          <div className="list-page__footer-inner worklog-detail__actionbar-buttons">
            {showReview && (
              <>
                <button type="button" className="is-primary" onClick={() => {
                  setReviewTarget('approve')
                  setReviewComment('')
                  setReviewError('')
                }}>审核通过</button>
                <button type="button" onClick={() => {
                  setReviewTarget('reject')
                  setReviewComment('')
                  setReviewError('')
                }}>驳回</button>
              </>
            )}
            {showReply && (
              <button type="button" className="is-primary" onClick={() => openReply(false)}>回复通知单</button>
            )}
            {showResubmit && (
              <button type="button" className="is-primary" onClick={() => openReply(true)}>修改并重新回复</button>
            )}
          </div>
        </div>
      )}

      {reviewTarget && createPortal(
        <div className="worklogs__backdrop" onClick={() => setReviewTarget(null)}>
          <div className="worklogs__modal worklogs__modal--small" role="dialog" aria-modal="true" aria-label="审核通知单回复" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{reviewTarget === 'approve' ? '审核通过' : '驳回回复'}</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setReviewTarget(null)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>操作意见{reviewTarget === 'reject' ? '（必填）' : '（选填）'}</span>
              <textarea value={reviewComment} rows={4} onChange={(event) => setReviewComment(event.target.value)} placeholder="请填写审核意见" />
            </label>
            {reviewError && <p className="worklogs__error" role="alert">{reviewError}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setReviewTarget(null)}>取消</button>
              <button
                type="button"
                className={reviewTarget === 'approve' ? 'is-primary' : 'is-danger'}
                onClick={() => void handleReview()}
                disabled={processing}
              >
                确认{reviewTarget === 'approve' ? '通过' : '驳回'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {formOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setFormOpen(false)}>
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label={resubmit ? '重新回复通知单' : '回复通知单'} onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{resubmit ? '重新回复通知单' : '回复通知单'}</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>文字内容</span>
              <textarea value={formContent} rows={6} onChange={(event) => setFormContent(event.target.value)} placeholder="填写执行情况和整改结果" />
            </label>
            <div className="worklogs__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="worklogs__form-images">
                {formImages.map((image, index) => (
                  <span className="worklogs__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={noticeImageUrl(image)} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setFormImages((current) => current.filter((_, i) => i !== index))}>×</button>
                  </span>
                ))}
                <button type="button" className="worklogs__image-add" onClick={() => setSheetOpen(true)} disabled={processing || formImages.length >= MAX_NOTICE_IMAGE_COUNT}>
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {formError && <p className="worklogs__error" role="alert">{formError}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setFormOpen(false)}>取消</button>
              <button type="button" className="is-primary" onClick={() => void handleReply()} disabled={processing}>
                {resubmit ? '重新提交' : '提交回复'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="worklogs__sheet" role="dialog" aria-modal="true" aria-label="添加回复图片" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__sheet-head">
              <strong>添加回复图片</strong>
              <span>单张不超过 10 MB，最多 {MAX_NOTICE_IMAGE_COUNT} 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input ref={cameraRef} className="worklogs__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传回复图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="worklogs__file-input" type="file" accept="image/*" multiple aria-label="从图库选择回复图片" onChange={(event) => { void handleFiles(event) }} />
      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </main>
  )
}
