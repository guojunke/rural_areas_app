import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import {
  LOG_KIND_LABELS,
  LOG_STATUS_LABELS,
  MAX_IMAGE_COUNT,
  canReview,
  canSubmit,
  fetchPermissions,
  fetchWorkLogDetail,
  imageUrl,
  prepareImages,
  resubmitWorkLog,
  reviewWorkLog,
  validateImages,
  type LogKind,
  type WorkLogDetail as WorkLogDetailData,
  type WorkLogEntry,
  type WorkLogImage,
  type WorkLogPermissions,
} from '../services/workLogs'
import './ListPage.css'
import './WorkLogs.css'
import './WorkLogDetail.css'

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后重试'
}

function listPath(kind: LogKind): string {
  return `/work-logs/${kind}`
}

/** 时间线按轮次倒序：最新一次上报排在最前。 */
function byLatestFirst(a: WorkLogEntry, b: WorkLogEntry): number {
  return b.round - a.round || b.submitTime.localeCompare(a.submitTime)
}

/** 日志详情独立页：时间线可正常滚动，审核 / 驳回 / 重新上报在此完成。 */
export default function WorkLogDetail() {
  const { kind: kindParam, id = '' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const demo = Boolean(user?.demo)
  const kind: LogKind | null = kindParam === 'construction' || kindParam === 'supervision' ? kindParam : null
  const backPath = kind ? listPath(kind) : '/'
  const requestKey = `${kind ?? ''}/${id}`

  const [permissions, setPermissions] = useState<WorkLogPermissions>({ canSubmit: [], canReview: [] })
  const [detail, setDetail] = useState<WorkLogDetailData | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [processing, setProcessing] = useState(false)

  const [reviewTarget, setReviewTarget] = useState<'approve' | 'reject' | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<WorkLogImage[]>([])
  const [formError, setFormError] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const reviewAllowed = kind ? canReview(permissions, kind) : false
  const submitAllowed = kind ? canSubmit(permissions, kind) : false
  const modalOpen = Boolean(reviewTarget) || formOpen || sheetOpen || Boolean(preview)
  const loading = Boolean(kind && id) && loadedKey !== requestKey

  useEffect(() => {
    if (!kind || !id) return
    let active = true
    void fetchWorkLogDetail(demo, id).then((value) => {
      if (active) {
        setDetail(value)
        setError('')
        setLoadedKey(requestKey)
      }
    }).catch((caught: unknown) => {
      if (active) {
        setDetail(null)
        setError(messageOf(caught))
        setLoadedKey(requestKey)
      }
    })
    return () => {
      active = false
    }
  }, [demo, id, kind, requestKey])

  useEffect(() => {
    let active = true
    void fetchPermissions(demo).then((value) => {
      if (active) setPermissions(value)
    }).catch(() => {
      if (active) setPermissions({ canSubmit: [], canReview: [] })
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

  /** 审核完成回到列表：驳回后日志变为 rejected，审核人已无权再打开该详情，刷新会报「无权查看该日志」。 */
  async function handleReview() {
    if (!detail || !reviewTarget) return
    if (reviewTarget === 'reject' && !reviewComment.trim()) {
      setReviewError('请填写操作意见，便于上报人修改后重新上报')
      return
    }
    setProcessing(true)
    setReviewError('')
    try {
      await reviewWorkLog(demo, detail.id, reviewTarget, reviewComment)
      setReviewTarget(null)
      setReviewComment('')
      navigate(backPath, { replace: true })
    } catch (caught) {
      setReviewError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  function openResubmit() {
    if (!detail) return
    const latest = [...detail.entries].sort(byLatestFirst)[0]
    setFormContent(latest?.content ?? '')
    setFormImages(latest?.images ?? [])
    setFormError('')
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const invalid = validateImages(files, formImages.length)
    if (invalid) {
      setFormError(invalid)
      return
    }
    const room = MAX_IMAGE_COUNT - formImages.length
    setProcessing(true)
    setFormError('')
    try {
      const images = await prepareImages(files.slice(0, room))
      setFormImages((current) => [...current, ...images])
      if (files.length > room) setFormError(`已达 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
    } catch {
      setFormError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  async function handleResubmit() {
    if (!detail) return
    if (!formContent.trim()) {
      setFormError('请填写日志内容')
      return
    }
    setProcessing(true)
    setFormError('')
    try {
      await resubmitWorkLog(demo, detail.id, { content: formContent.trim(), images: formImages })
      setFormOpen(false)
      navigate(backPath, { replace: true })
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

  function openPreview(image: WorkLogImage, alt: string) {
    setPreview({
      url: imageUrl(image),
      kind: 'image',
      alt,
      businessType: 'work_log_entry',
      businessId: typeof detail?.id === 'number' ? detail.id : null,
    })
  }

  const seqParam = Number(searchParams.get('seq'))
  const displayNo = Number.isInteger(seqParam) && seqParam > 0 ? seqParam : (detail?.serialNo ?? 1)
  const pageTitle = detail ? `第 ${displayNo} 篇日志` : '日志详情'
  const timelineEntries = detail ? [...detail.entries].sort(byLatestFirst) : []
  const showReview = Boolean(detail?.status === 'pending' && reviewAllowed)
  const showResubmit = Boolean(detail?.status === 'rejected' && submitAllowed)

  return (
    <main className="shell list-page worklog-detail list-page--viewport">
      <PageHeader
        title={pageTitle}
        eyebrow="工作日志"
        crumbs={[
          { label: kind ? LOG_KIND_LABELS[kind] : '工作日志', to: backPath },
          { label: '日志详情' },
        ]}
        hideMeta
        action={
          <button type="button" className="worklog-detail__back" onClick={() => navigate(backPath)}>返回列表</button>
        }
      />

      <div className="list-page__scroll">
      {!kind || !id ? (
        <p className="worklogs__error" role="alert">日志地址无效</p>
      ) : loading ? (
        <p className="worklogs__loading">加载中…</p>
      ) : error ? (
        <p className="worklogs__error" role="alert">{error}</p>
      ) : detail && (
        <>
          <section className="worklog-detail__panel">
            <ol className="worklogs__timeline">
              {timelineEntries.map((entry) => (
                <li className="worklogs__timeline-item" key={entry.id}>
                  <div className="worklogs__timeline-head">
                    <strong>第 {entry.round} 次上报</strong>
                    <span className={`worklogs__status is-${entry.status}`}>{LOG_STATUS_LABELS[entry.status]}</span>
                  </div>
                  <p className="worklogs__detail-meta">{formatDate(entry.submitTime)}</p>
                  <p className="worklogs__detail-content">{entry.content}</p>
                  {entry.images.length > 0 && (
                    <div className="worklogs__detail-images">
                      {entry.images.map((image, index) => (
                        <button
                          key={image.id ?? `${image.url}-${index}`}
                          type="button"
                          className="worklogs__thumb"
                          aria-label={`查看图片：${image.name}`}
                          onClick={() => openPreview(image, `第 ${entry.round} 次上报 · ${image.name}`)}
                        >
                          <img src={imageUrl(image)} alt="" onError={handleImageError} />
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
              ))}
            </ol>
          </section>
        </>
      )}
      </div>

      {(showReview || showResubmit) && (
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
            {showResubmit && (
              <button type="button" className="is-primary" onClick={openResubmit}>修改并重新上报</button>
            )}
          </div>
        </div>
      )}

      {reviewTarget && createPortal(
        <div className="worklogs__backdrop" onClick={() => setReviewTarget(null)}>
          <div className="worklogs__modal worklogs__modal--small" role="dialog" aria-modal="true" aria-label="审核日志" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>{reviewTarget === 'approve' ? '审核通过' : '驳回日志'}</strong>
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
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label="重新上报日志" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>重新上报日志</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>文字内容</span>
              <textarea value={formContent} rows={6} onChange={(event) => setFormContent(event.target.value)} placeholder="填写本次施工/监理情况" />
            </label>
            <div className="worklogs__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="worklogs__form-images">
                {formImages.map((image, index) => (
                  <span className="worklogs__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={imageUrl(image)} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setFormImages((current) => current.filter((_, i) => i !== index))}>×</button>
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
              <button type="button" className="is-primary" onClick={() => void handleResubmit()} disabled={processing}>提交上报</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="worklogs__sheet" role="dialog" aria-modal="true" aria-label="添加日志图片" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__sheet-head">
              <strong>添加日志图片</strong>
              <span>单张不超过 10 MB，最多 {MAX_IMAGE_COUNT} 张</span>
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
