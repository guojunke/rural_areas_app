import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import { compressImage, MAX_IMAGE_SIZE } from '../services/imageFiles'
import {
  APPROVAL_STATUS_LABELS,
  canApprove,
  canResubmit,
  countNodeApprovals,
  listNodeApprovals,
  resubmitNodeApproval,
  reviewNodeApproval,
  type ApprovalImage,
  type ApprovalStatus,
  type NodeApproval,
} from '../services/nodeApprovals'
import './ListPage.css'
import './Approvals.css'

type Filter = 'all' | ApprovalStatus
type ReviewTarget = { id: string; decision: 'approve' | 'reject' }

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: '待审批' },
  { id: 'approved', label: '已通过' },
  { id: 'rejected', label: '已驳回' },
  { id: 'all', label: '全部' },
]
const MAX_IMAGE_COUNT = 9

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

/** 监理施工关键节点审批：施工单位上报（文字+图片）→ 监理通过/驳回 → 驳回后重新上报 */
export default function Approvals() {
  const { user } = useAuth()
  const [rows, setRows] = useState<NodeApproval[]>(() => listNodeApprovals())
  const [counts, setCounts] = useState(() => countNodeApprovals())
  const [filter, setFilter] = useState<Filter>('pending')
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [resubmitTarget, setResubmitTarget] = useState<NodeApproval | null>(null)
  const [draftContent, setDraftContent] = useState('')
  const [draftImages, setDraftImages] = useState<ApprovalImage[]>([])
  const [draftError, setDraftError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const modalOpen = Boolean(reviewTarget) || Boolean(resubmitTarget) || sheetOpen || Boolean(preview)

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (preview) setPreview(null)
      else if (sheetOpen) setSheetOpen(false)
      else if (resubmitTarget) setResubmitTarget(null)
      else setReviewTarget(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, preview, sheetOpen, resubmitTarget, reviewTarget])

  function refresh() {
    setRows(listNodeApprovals())
    setCounts(countNodeApprovals())
  }

  function openReview(row: NodeApproval, decision: 'approve' | 'reject') {
    setReviewTarget({ id: row.id, decision })
    setReviewComment('')
    setReviewError('')
  }

  function handleReview() {
    if (!reviewTarget) return
    if (reviewTarget.decision === 'reject' && !reviewComment.trim()) {
      setReviewError('请填写驳回原因，便于施工单位修改后重新上报')
      return
    }
    const ok = reviewNodeApproval(
      reviewTarget.id,
      reviewTarget.decision,
      reviewComment,
      user?.displayName ?? '监理部',
    )
    if (!ok) {
      setReviewError('操作失败，请检查浏览器存储设置')
      return
    }
    setReviewTarget(null)
    setReviewComment('')
    refresh()
  }

  function openResubmit(row: NodeApproval) {
    setResubmitTarget(row)
    setDraftContent(row.content)
    setDraftImages(row.images)
    setDraftError('')
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) {
      setDraftError('请选择图片文件')
      return
    }
    if (images.some((file) => file.size > MAX_IMAGE_SIZE)) {
      setDraftError('单张图片不能超过 10 MB')
      return
    }
    const room = MAX_IMAGE_COUNT - draftImages.length
    if (room <= 0) {
      setDraftError(`最多上传 ${MAX_IMAGE_COUNT} 张图片`)
      return
    }
    setProcessing(true)
    setDraftError('')
    try {
      const urls = await Promise.all(images.slice(0, room).map(compressImage))
      const next: ApprovalImage[] = urls.map((url, index) => ({
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        name: images[index].name || `现场图片_${index + 1}.jpg`,
        url,
      }))
      setDraftImages((current) => [...current, ...next])
      if (images.length > room) setDraftError(`已达 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
    } catch {
      setDraftError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  function handleResubmit() {
    if (!resubmitTarget) return
    if (!draftContent.trim()) {
      setDraftError('请填写上报文字说明')
      return
    }
    const ok = resubmitNodeApproval(
      resubmitTarget.id,
      { content: draftContent, images: draftImages },
      user?.displayName ?? '标段一施工项目部',
    )
    if (!ok) {
      setDraftError('保存失败，请检查浏览器存储设置')
      return
    }
    setResubmitTarget(null)
    setFilter('pending')
    refresh()
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  function openPreview(image: ApprovalImage, row: NodeApproval) {
    setPreview({
      url: image.url,
      kind: 'image',
      alt: `${row.nodeName} · ${image.name}`,
      businessType: 'node-approval',
      businessId: row.engineeringId,
    })
  }

  const visibleRows = filter === 'all' ? rows : rows.filter((row) => row.status === filter)

  return (
    <main className="shell list-page approvals-page">
      <PageHeader
        title="监理施工关键节点审批"
        eyebrow="审批管理"
        crumbs={[{ label: '监理施工关键节点审批' }]}
        description="施工单位上报的关键节点工程量（文字说明 + 现场图片），由监理审批；通过后归档查看，驳回后可修改并重新上报。"
      />

      <div className="approvals__toolbar">
        <div className="approvals__filters" role="tablist" aria-label="审批状态">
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
        <p className="approvals__hint">
          <QuickIcon name="approval" />
          待审批 {counts.pending} 条
        </p>
      </div>

      {visibleRows.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? '暂无关键节点申报' : `暂无${APPROVAL_STATUS_LABELS[filter]}的申报`}
          description={filter === 'pending' ? '当前没有需要审批的申报' : '切换上方标签查看其他状态'}
          icon="approval"
        />
      ) : (
        <ul className="approvals__list">
          {visibleRows.map((row) => (
            <li className="approvals__item" key={row.id}>
              <div className="approvals__item-head">
                <div className="approvals__item-meta">
                  <h3>{row.nodeName}</h3>
                  <p>
                    <Link to={`/engineering/${row.engineeringId}`}>{row.engineeringName}</Link>
                    <span aria-hidden="true"> · </span>{row.tenderName}
                    <span aria-hidden="true"> · </span>{row.reporter}
                    <span aria-hidden="true"> · </span>{formatDate(row.createdAt)}
                  </p>
                </div>
                <span className={`approvals__status is-${row.status}`}>{APPROVAL_STATUS_LABELS[row.status]}</span>
              </div>

              <p className="approvals__content">{row.content}</p>

              {row.images.length > 0 && (
                <div className="approvals__thumbs">
                  {row.images.map((image) => (
                    <button
                      key={image.id}
                      type="button"
                      className="approvals__thumb"
                      aria-label={`查看图片：${image.name}`}
                      onClick={() => openPreview(image, row)}
                    >
                      <img src={image.url} alt="" loading="lazy" onError={handleImageError} />
                    </button>
                  ))}
                </div>
              )}

              {row.reviewComment && (
                <p className={`approvals__comment${row.status === 'rejected' ? ' is-reject' : ''}`}>
                  {row.status === 'rejected' ? '驳回原因' : '审批意见'}：{row.reviewComment}
                </p>
              )}
              {row.reviewedAt && (
                <p className="approvals__reviewed">{row.reviewer} · {formatDate(row.reviewedAt)}</p>
              )}

              {(row.status === 'pending' && canApprove()) || (row.status === 'rejected' && canResubmit()) ? (
                <div className="approvals__actions">
                  {row.status === 'pending' && canApprove() && (
                    <>
                      <button type="button" className="is-primary" onClick={() => openReview(row, 'approve')}>通过</button>
                      <button type="button" onClick={() => openReview(row, 'reject')}>驳回</button>
                    </>
                  )}
                  {row.status === 'rejected' && canResubmit() && (
                    <button type="button" className="is-primary" onClick={() => openResubmit(row)}>修改并重新上报</button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {/* 审批：通过或驳回（驳回原因必填） */}
      {reviewTarget && createPortal(
        <div className="approvals__backdrop" onClick={() => setReviewTarget(null)}>
          <div className="approvals__modal approvals__modal--small" role="dialog" aria-modal="true" aria-label="审批关键节点申报" onClick={(event) => event.stopPropagation()}>
            <div className="approvals__modal-head">
              <strong>{reviewTarget.decision === 'approve' ? '确认通过' : '驳回申报'}</strong>
              <button type="button" className="approvals__modal-close" aria-label="关闭" onClick={() => setReviewTarget(null)}>×</button>
            </div>
            {reviewTarget.decision === 'reject' ? (
              <label className="approvals__field">
                <span>驳回原因（必填）</span>
                <textarea value={reviewComment} rows={4} onChange={(event) => setReviewComment(event.target.value)} placeholder="请说明驳回原因，施工单位修改后可重新上报" />
              </label>
            ) : (
              <p className="approvals__confirm">确认该关键节点申报的文字与现场图片符合要求，予以通过？</p>
            )}
            {reviewTarget.decision === 'approve' && (
              <label className="approvals__field">
                <span>审批意见（选填）</span>
                <textarea value={reviewComment} rows={3} onChange={(event) => setReviewComment(event.target.value)} placeholder="可填写审批说明" />
              </label>
            )}
            {reviewError && <p className="approvals__error" role="alert">{reviewError}</p>}
            <div className="approvals__modal-actions">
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

      {/* 驳回后重新上报：文字与图片分开填写 */}
      {resubmitTarget && createPortal(
        <div className="approvals__backdrop" onClick={() => setResubmitTarget(null)}>
          <div className="approvals__modal" role="dialog" aria-modal="true" aria-label="重新上报关键节点" onClick={(event) => event.stopPropagation()}>
            <div className="approvals__modal-head">
              <strong>修改并重新上报</strong>
              <button type="button" className="approvals__modal-close" aria-label="关闭" onClick={() => setResubmitTarget(null)}>×</button>
            </div>
            <p className="approvals__resubmit-meta">{resubmitTarget.nodeName} · {resubmitTarget.engineeringName} · {resubmitTarget.tenderName}</p>
            <label className="approvals__field">
              <span>文字说明</span>
              <textarea value={draftContent} rows={5} onChange={(event) => setDraftContent(event.target.value)} placeholder="填写关键节点完成情况与工程量说明" />
            </label>
            <div className="approvals__field">
              <span>现场图片（可拍照或从图库选择，选填）</span>
              <div className="approvals__form-images">
                {draftImages.map((image) => (
                  <span className="approvals__form-image" key={image.id}>
                    <img src={image.url} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setDraftImages((current) => current.filter((item) => item.id !== image.id))}>×</button>
                  </span>
                ))}
                <button type="button" className="approvals__image-add" onClick={() => setSheetOpen(true)} disabled={processing || draftImages.length >= MAX_IMAGE_COUNT}>
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {draftError && <p className="approvals__error" role="alert">{draftError}</p>}
            <div className="approvals__modal-actions">
              <button type="button" onClick={() => setResubmitTarget(null)}>取消</button>
              <button type="button" className="is-primary" onClick={handleResubmit} disabled={processing}>重新上报</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 拍照 / 图库选择 */}
      {sheetOpen && createPortal(
        <div className="approvals__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="approvals__sheet" role="dialog" aria-modal="true" aria-label="添加现场图片" onClick={(event) => event.stopPropagation()}>
            <div className="approvals__sheet-head">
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

      <input ref={cameraRef} className="approvals__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传现场图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="approvals__file-input" type="file" accept="image/*" multiple aria-label="从图库选择现场图片" onChange={(event) => { void handleFiles(event) }} />

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </main>
  )
}
