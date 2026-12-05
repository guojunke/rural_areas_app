import { assetUrl, FLOW_STAGES } from '../constant/business'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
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

/** 申报单位现场上传的图片，图片源为本地 blob，组件卸载时释放 */
type UploadedImage = {
  id: string
  name: string
  url: string
  size: number
  source: 'camera' | 'gallery'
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
  const [uploadedImages, setUploadedImages] = useState<Record<number, UploadedImage[]>>({})
  const [uploadError, setUploadError] = useState('')
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const objectUrls = useRef<string[]>([])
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

  // 动作面板打开时锁定背景滚动，并支持 Esc 关闭
  useEffect(() => {
    if (!uploadSheetOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setUploadSheetOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [uploadSheetOpen])

  // 组件卸载时释放所有本地预览地址，避免内存泄漏
  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const MAX_IMAGE_SIZE = 10 * 1024 * 1024
  const MAX_IMAGE_COUNT = 9

  function formatSize(bytes: number) {
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`
  }

  /** 拍照或选图共用的处理：校验类型、大小、数量后生成可预览的本地地址 */
  function handleImages(event: ChangeEvent<HTMLInputElement>, stageIndex: number, source: 'camera' | 'gallery') {
    const files = Array.from(event.target.files ?? [])
    event.target.value = '' // 允许再次选择同一文件
    if (files.length === 0) return

    const existing = uploadedImages[stageIndex] ?? []
    const room = MAX_IMAGE_COUNT - existing.length
    if (room <= 0) {
      setUploadError(`每个节点最多上传 ${MAX_IMAGE_COUNT} 张图片`)
      return
    }

    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) {
      setUploadError('请选择图片文件')
      return
    }
    const oversized = images.find((file) => file.size > MAX_IMAGE_SIZE)
    if (oversized) {
      setUploadError('单张图片不能超过 10 MB')
      return
    }

    const accepted = images.slice(0, room)
    const next: UploadedImage[] = accepted.map((file, fileIndex) => {
      const url = URL.createObjectURL(file)
      objectUrls.current.push(url)
      return {
        id: `${Date.now()}-${stageIndex}-${fileIndex}`,
        name: file.name || `现场照片_${source === 'camera' ? '拍照' : '图库'}_${fileIndex + 1}.jpg`,
        url,
        size: file.size,
        source,
      }
    })
    setUploadedImages((current) => ({ ...current, [stageIndex]: [...(current[stageIndex] ?? []), ...next] }))
    setUploadError(images.length > room ? `已达到 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张` : '')
    // 上传后自动展开该节点的附件区，让结果立即可见
    setExpandedStages((expanded) => new Set(expanded).add(stageIndex))
  }

  function removeImage(stageIndex: number, id: string) {
    setUploadedImages((current) => {
      const target = (current[stageIndex] ?? []).find((image) => image.id === id)
      if (target) {
        URL.revokeObjectURL(target.url)
        objectUrls.current = objectUrls.current.filter((url) => url !== target.url)
      }
      return { ...current, [stageIndex]: (current[stageIndex] ?? []).filter((image) => image.id !== id) }
    })
    setUploadError('')
  }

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
          const mockAttachments = MOCK_ATTACHMENTS[index % MOCK_ATTACHMENTS.length]
          const uploaded = uploadedImages[index] ?? []
          const attachments: Attachment[] = [
            ...mockAttachments,
            ...uploaded.map((image) => ({
              name: image.name,
              description: `${image.source === 'camera' ? '现场拍照' : '图库选择'} · ${formatSize(image.size)}`,
              kind: 'image' as const,
              url: image.url,
            })),
          ]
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
                    {attachments.map((attachment) => {
                      const uploadedMatch = uploaded.find((image) => image.url === attachment.url)
                      return (
                        <li className="progress-flow__attachment" key={attachment.name}>
                          {attachment.kind === 'image' && attachment.url ? (
                            <button
                              type="button"
                              className="progress-flow__image-link"
                              aria-label={`查看图片：${attachment.name}`}
                              onClick={() => setImagePreview({
                                url: attachment.url ?? '',
                                kind: 'image',
                                alt: `${stages[index]} · ${attachment.name}`,
                                businessType: 'progress-flow',
                                businessId: index,
                              })}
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
                          {uploadedMatch ? (
                            <button
                              type="button"
                              className="progress-flow__attachment-remove"
                              onClick={() => removeImage(index, uploadedMatch.id)}
                              aria-label={`删除图片：${attachment.name}`}
                            >
                              删除
                            </button>
                          ) : (
                            attachment.kind === 'image' && <span className="progress-flow__attachment-type">图片</span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              {state === 'active' && showAttachments && (
                <div className="progress-flow__upload">
                  <div className="progress-flow__upload-head">
                    <span className="progress-flow__upload-title">现场照片</span>
                    <span className="progress-flow__upload-count tabular">{uploaded.length}/{MAX_IMAGE_COUNT}</span>
                  </div>
                  <div className="progress-flow__upload-grid">
                    {uploaded.map((image) => (
                      <span className="progress-flow__photo" key={image.id}>
                        <button
                          type="button"
                          className="progress-flow__photo-thumb"
                          aria-label={`查看图片：${image.name}`}
                          onClick={() => setImagePreview({
                            url: image.url,
                            kind: 'image',
                            alt: image.name,
                            businessType: 'progress-flow',
                            businessId: index,
                          })}
                        >
                          <img src={image.url} alt="" />
                        </button>
                        <button
                          type="button"
                          className="progress-flow__photo-remove"
                          onClick={() => removeImage(index, image.id)}
                          aria-label={`删除图片：${image.name}`}
                        >×</button>
                      </span>
                    ))}
                    {uploaded.length < MAX_IMAGE_COUNT && (
                      <button
                        type="button"
                        className="progress-flow__photo-add"
                        onClick={() => setUploadSheetOpen(true)}
                        aria-label="添加现场照片"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {uploadError && <p className="progress-flow__upload-error" role="alert">{uploadError}</p>}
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
      {uploadSheetOpen && (
        createPortal(
          <div className="progress-flow__sheet-backdrop" onClick={() => setUploadSheetOpen(false)}>
            <div
              className="progress-flow__sheet"
              role="dialog"
              aria-modal="true"
              aria-label="添加现场照片"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="progress-flow__sheet-head">
                <strong>添加现场照片</strong>
                <span>单张不超过 10 MB，最多 9 张</span>
              </div>
              <button
                type="button"
                className="progress-flow__sheet-item is-camera"
                onClick={() => { setUploadSheetOpen(false); cameraInputRef.current?.click() }}
              >
                拍照
              </button>
              <button
                type="button"
                className="progress-flow__sheet-item"
                onClick={() => { setUploadSheetOpen(false); galleryInputRef.current?.click() }}
              >
                从图库选择
              </button>
              <button type="button" className="progress-flow__sheet-cancel" onClick={() => setUploadSheetOpen(false)}>取消</button>
            </div>
          </div>,
          document.body,
        )
      )}
      <input
        ref={cameraInputRef}
        className="progress-flow__file-input"
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        aria-label="拍照上传"
        onChange={(event) => { void handleImages(event, current, 'camera') }}
      />
      <input
        ref={galleryInputRef}
        className="progress-flow__file-input"
        type="file"
        accept="image/*"
        multiple
        aria-label="从图库上传"
        onChange={(event) => { void handleImages(event, current, 'gallery') }}
      />
      {imagePreview !== null && (
        <MediaLightbox item={imagePreview} onClose={() => setImagePreview(null)} />
      )}
    </div>
  )
}
