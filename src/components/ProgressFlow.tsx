import { assetUrl, FLOW_STAGES } from '../constant/business'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import MediaLightbox from './MediaLightbox'
import type { MediaItem } from './media'
import './ProgressFlow.css'

type ProgressFlowProps = {
  /** 当前阶段索引（0-based）：索引之前的阶段视为已完成 */
  current: number
  /** 可选：覆盖默认阶段定义 */
  stages?: readonly string[]
  /** 是否显示节点附件抽屉，可由登录权限控制 */
  showAttachments?: boolean
}

type Attachment = {
  name: string
  description: string
  kind: 'image' | 'file'
  url?: string
}

type ImageAttachment = Attachment & {
  kind: 'image'
  url: string
}

type ReviewDecision = 'approved' | 'rejected'

const MOCK_ATTACHMENTS: readonly (readonly Attachment[])[] = [
  [
    { name: '施工现场.jpg', description: '现场照片 · 2.4 MB', kind: 'image', url: assetUrl('project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg') },
    { name: '施工申报表.pdf', description: 'PDF 文档 · 356 KB', kind: 'file' },
  ],
  [
    { name: '监理现场.jpg', description: '现场照片 · 1.8 MB', kind: 'image', url: assetUrl('video/2026-11/6637f4756765135943eb770b36e70a52_9371a83ad76344e3a4c4b96a89e4a979.jpeg') },
    { name: '监理意见.pdf', description: 'PDF 文档 · 228 KB', kind: 'file' },
  ],
  [
    { name: '工程确认.jpg', description: '验收照片 · 2.1 MB', kind: 'image', url: assetUrl('project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg') },
    { name: '确认单.pdf', description: 'PDF 文档 · 412 KB', kind: 'file' },
  ],
  [
    { name: '竣工现场.jpg', description: '现场照片 · 2.4 MB', kind: 'image', url: assetUrl('project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg') },
    { name: '验收记录.pdf', description: 'PDF 文档 · 508 KB', kind: 'file' },
  ],
  [
    { name: '归档清单.pdf', description: 'PDF 文档 · 196 KB', kind: 'file' },
  ],
]

/** 通用审批流程时间轴：所有详情页共用，流程一致、只换数据 */
export default function ProgressFlow({
  current,
  stages = FLOW_STAGES,
  showAttachments = true,
}: ProgressFlowProps) {
  const [expandedStages, setExpandedStages] = useState<ReadonlySet<number>>(() => new Set())
  const [reviewDecisions, setReviewDecisions] = useState<Record<number, ReviewDecision>>({})
  const [reviewComments, setReviewComments] = useState<Record<number, string>>({})
  const [pendingReview, setPendingReview] = useState<{ index: number; decision: ReviewDecision } | null>(null)
  const [reviewCommentDraft, setReviewCommentDraft] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [imagePreview, setImagePreview] = useState<MediaItem | null>(null)
  const reviewDialogCloseRef = useRef<HTMLButtonElement>(null)
  const total = stages.length
  const percent = Math.round((Math.min(current, total) / total) * 100)

  useEffect(() => {
    if (!pendingReview) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    reviewDialogCloseRef.current?.focus({ preventScroll: true })
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setPendingReview(null)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pendingReview])

  function toggleAttachments(index: number) {
    setExpandedStages((expanded) => {
      const next = new Set(expanded)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  function openReview(index: number, decision: ReviewDecision) {
    setPendingReview({ index, decision })
    setReviewCommentDraft(reviewComments[index] ?? '')
    setReviewError('')
  }

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pendingReview) return

    const comment = reviewCommentDraft.trim()
    if (pendingReview.decision === 'rejected' && !comment) {
      setReviewError('驳回时必须填写审核意见')
      return
    }

    setReviewDecisions((decisions) => ({ ...decisions, [pendingReview.index]: pendingReview.decision }))
    setReviewComments((comments) => ({ ...comments, [pendingReview.index]: comment }))
    setPendingReview(null)
  }

  function closeReview() {
    setPendingReview(null)
    setReviewError('')
  }

  return (
    <div className="progress-flow">
      <div className="progress-flow__meta">
        <span>审批流程</span>
        <strong className="tabular">{percent}% · {Math.min(current, total)}/{total} 阶段</strong>
      </div>
      <ol className="progress-flow__list">
        {stages.map((stage, index) => {
          const state = index < current ? 'done' : index === current ? 'active' : 'pending'
          const attachments = MOCK_ATTACHMENTS[index % MOCK_ATTACHMENTS.length]
          const imageAttachments = attachments.filter(
            (attachment): attachment is ImageAttachment => attachment.kind === 'image' && Boolean(attachment.url),
          )
          const imageItems: MediaItem[] = imageAttachments.map((attachment) => ({
            url: attachment.url,
            kind: 'image',
            alt: attachment.name,
            businessType: 'progress-flow',
            businessId: index,
          }))
          const expanded = expandedStages.has(index)
          const decision = reviewDecisions[index]
          const drawerId = `progress-flow-attachments-${index}`
          return (
            <li className={`progress-flow__item is-${state}`} key={`${stage}-${index}`}>
              <div className={`progress-flow__step is-${state}`}>
                <span className="progress-flow__node" aria-hidden="true">
                  {state === 'done' ? '✓' : index + 1}
                </span>
                <span className="progress-flow__label">
                  {stage}
                  {state === 'active' && <em>进行中</em>}
                  {state === 'pending' && <em>待办理</em>}
                  {decision && <em className={`is-${decision}`}>{decision === 'approved' ? '已通过' : '已驳回'}</em>}
                </span>
                {showAttachments && (
                  <button
                    type="button"
                    className="progress-flow__toggle"
                    aria-expanded={expanded}
                    aria-controls={drawerId}
                    onClick={() => toggleAttachments(index)}
                  >
                    附件 {attachments.length}
                    <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                  </button>
                )}
              </div>
              {showAttachments && expanded && (
                <div className="progress-flow__drawer" id={drawerId}>
                  <ul className="progress-flow__attachments">
                    {attachments.map((attachment) => (
                      <li className="progress-flow__attachment" key={attachment.name}>
                        {attachment.kind === 'image' && attachment.url ? (
                          <button
                            type="button"
                            className="progress-flow__image-link"
                            aria-label={`查看图片：${attachment.name}`}
                            onClick={() => {
                              const imageIndex = imageAttachments.findIndex((image) => image.name === attachment.name)
                              setImagePreview(imageItems[imageIndex] ?? null)
                            }}
                          >
                            <img src={attachment.url} alt="" />
                          </button>
                        ) : (
                          <span className="progress-flow__file-icon" aria-hidden="true">PDF</span>
                        )}
                        <span className="progress-flow__attachment-info">
                          <strong>{attachment.name}</strong>
                          <small>{attachment.description}</small>
                        </span>
                        {attachment.kind === 'image' && <span className="progress-flow__attachment-type">图片</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {state === 'active' && (
                <div className="progress-flow__review">
                  <div className="progress-flow__review-head">
                    <span className="progress-flow__review-title">{decision ? '审核结果' : '节点审核'}</span>
                    <div className="progress-flow__review-actions">
                      <button type="button" className="progress-flow__review-button is-approve" onClick={() => openReview(index, 'approved')}>
                        通过
                      </button>
                      <button type="button" className="progress-flow__review-button is-reject" onClick={() => openReview(index, 'rejected')}>
                        驳回
                      </button>
                    </div>
                  </div>
                  {reviewComments[index] && (
                    <p className="progress-flow__review-comment">
                      <strong>意见：</strong>
                      <span>{reviewComments[index]}</span>
                    </p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {pendingReview && (
        createPortal(
          <div className="progress-flow__dialog-backdrop" onClick={closeReview}>
            <section
              className={`progress-flow__dialog is-${pendingReview.decision}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="progress-flow-review-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="progress-flow__dialog-top">
                <span className="progress-flow__dialog-icon" aria-hidden="true">
                  {pendingReview.decision === 'approved' ? '✓' : '!'}
                </span>
                <button ref={reviewDialogCloseRef} type="button" className="progress-flow__dialog-close" onClick={closeReview} aria-label="关闭审核窗口">×</button>
              </div>
              <p className="progress-flow__dialog-eyebrow">流程节点审核</p>
              <h3 id="progress-flow-review-title">
                {pendingReview.decision === 'approved' ? '确认通过审核？' : '填写驳回意见'}
              </h3>
              <p className="progress-flow__dialog-description">
                {pendingReview.decision === 'approved'
                  ? '确认当前节点材料符合要求后提交审核结果。'
                  : '请说明需要补充或修改的内容，便于经办人及时处理。'}
              </p>
              <div className="progress-flow__dialog-stage">
                <span>当前节点</span>
                <strong>{stages[pendingReview.index]}</strong>
              </div>
              <form onSubmit={submitReview}>
                <div className="progress-flow__comment-heading">
                  <label className="progress-flow__comment-label" htmlFor="progress-flow-review-comment">
                    审核意见
                  </label>
                  <span className={`progress-flow__comment-requirement${pendingReview.decision === 'rejected' ? ' is-required' : ''}`}>
                    {pendingReview.decision === 'rejected' ? '必填' : '选填'}
                  </span>
                </div>
                <textarea
                  id="progress-flow-review-comment"
                  value={reviewCommentDraft}
                  onChange={(event) => {
                    setReviewCommentDraft(event.target.value)
                    setReviewError('')
                  }}
                  placeholder={pendingReview.decision === 'rejected' ? '请具体说明驳回原因' : '可填写审核说明'}
                  rows={4}
                  maxLength={500}
                  aria-invalid={Boolean(reviewError)}
                  aria-describedby={reviewError ? 'progress-flow-review-error' : 'progress-flow-review-hint'}
                />
                <div className="progress-flow__comment-footer">
                  {reviewError ? (
                    <p className="progress-flow__dialog-error" id="progress-flow-review-error" role="alert">{reviewError}</p>
                  ) : (
                    <p id="progress-flow-review-hint">
                      {pendingReview.decision === 'rejected' ? '请填写具体原因，提交后将记录在该节点。' : '意见会与审核结果一并记录。'}
                    </p>
                  )}
                  <span className="progress-flow__comment-count">{reviewCommentDraft.length}/500</span>
                </div>
                {pendingReview.decision === 'rejected' && (
                  <div className="progress-flow__suggestions" aria-label="常用驳回意见">
                    <span>快速填写</span>
                    {['资料不完整', '请补充现场照片', '内容需要修改'].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setReviewCommentDraft((comment) => comment.trim() ? `${comment.trim()}；${suggestion}` : suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
                <div className="progress-flow__dialog-actions">
                  <button type="button" className="progress-flow__dialog-cancel" onClick={closeReview}>取消</button>
                  <button type="submit" className={`progress-flow__dialog-submit is-${pendingReview.decision}`}>
                    {pendingReview.decision === 'approved' ? '确认通过' : '确认驳回'}
                  </button>
                </div>
              </form>
            </section>
          </div>,
          document.body,
        )
      )}
      {imagePreview && (
        <MediaLightbox
          item={imagePreview}
          onClose={() => setImagePreview(null)}
        />
      )}
    </div>
  )
}
