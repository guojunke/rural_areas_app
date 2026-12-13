import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import { progressOf } from '../constant/rural_areas-data'
import { useAuth } from '../context/auth-context'
import {
  fetchNodeApprovalFlow,
  fetchNodeApprovalPermissions,
  prepareNodeApprovalImages,
  reviewNodeApproval,
  resubmitNodeApproval,
  submitNodeApproval,
  validateNodeApprovalImages,
  type NodeApprovalDraft,
  type NodeApprovalEntry,
  type NodeApprovalNode,
  type NodeApprovalPermissions,
} from '../services/nodeApprovalFlow'
import EmptyState from './EmptyState'
import './NodeApprovalFlow.css'

type Props = {
  engineeringId: number
  tenderId: number
  tenderName: string
}

type NodeState = 'locked' | 'available' | 'pending' | 'approved' | 'rejected'

const EMPTY_PERMISSIONS: NodeApprovalPermissions = { canSubmit: false, canReview: false }

function latestEntry(node: NodeApprovalNode | undefined): NodeApprovalEntry | undefined {
  return node?.entries[node.entries.length - 1]
}

function nodeState(node: NodeApprovalNode | undefined, previousApproved: boolean, first: boolean): NodeState {
  if (!first && !previousApproved) return 'locked'
  const entry = latestEntry(node)
  if (!entry) return 'available'
  return entry.status
}

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

export default function NodeApprovalFlow({ engineeringId, tenderId, tenderName }: Props) {
  const { user } = useAuth()
  const demo = Boolean(user?.demo)
  const [nodes, setNodes] = useState<NodeApprovalNode[]>([])
  const [permissions, setPermissions] = useState<NodeApprovalPermissions>(EMPTY_PERMISSIONS)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [drafts, setDrafts] = useState<Record<string, NodeApprovalDraft>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [formNodeKey, setFormNodeKey] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const progressNodes = progressOf(engineeringId)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [flow, permission] = await Promise.all([
        fetchNodeApprovalFlow(demo, engineeringId, tenderId),
        fetchNodeApprovalPermissions(demo),
      ])
      setNodes(flow.nodes)
      setPermissions(permission)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '节点报验数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [demo, engineeringId, tenderId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!formNodeKey && !sheetOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (sheetOpen) setSheetOpen(false)
      else setFormNodeKey(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [formNodeKey, sheetOpen])

  function draftOf(nodeKey: string): NodeApprovalDraft {
    return drafts[nodeKey] ?? { content: '', images: [] }
  }

  function setDraft(nodeKey: string, draft: NodeApprovalDraft) {
    setDrafts((current) => ({ ...current, [nodeKey]: draft }))
    setErrors((current) => ({ ...current, [nodeKey]: '' }))
  }

  async function handleFiles(nodeKey: string, event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const draft = draftOf(nodeKey)
    const validation = validateNodeApprovalImages(files, draft.images.length)
    if (validation) {
      setErrors((current) => ({ ...current, [nodeKey]: validation }))
      return
    }
    setProcessing(true)
    setErrors((current) => ({ ...current, [nodeKey]: '' }))
    try {
      const images = await prepareNodeApprovalImages(files.slice(0, 9 - draft.images.length))
      setDraft(nodeKey, { ...draft, images: [...draft.images, ...images] })
    } catch {
      setErrors((current) => ({ ...current, [nodeKey]: '图片处理失败，请重试' }))
    } finally {
      setProcessing(false)
    }
  }

  async function handleSubmit(nodeKey: string, nodeName: string, resubmit: boolean) {
    const draft = draftOf(nodeKey)
    if (!draft.content.trim()) {
      setErrors((current) => ({ ...current, [nodeKey]: '请填写报验说明' }))
      return
    }
    setProcessing(true)
    setErrors((current) => ({ ...current, [nodeKey]: '' }))
    try {
      if (resubmit) {
        await resubmitNodeApproval(demo, engineeringId, tenderId, nodeKey, draft)
      } else {
        await submitNodeApproval(demo, engineeringId, tenderId, nodeKey, nodeName, draft)
      }
      setDraft(nodeKey, { content: '', images: [] })
      setFormNodeKey(null)
      await refresh()
    } catch (cause) {
      setErrors((current) => ({
        ...current,
        [nodeKey]: cause instanceof Error ? cause.message : '报验提交失败',
      }))
    } finally {
      setProcessing(false)
    }

  }

  function openSubmitForm(nodeKey: string) {
    setDraft(nodeKey, { content: '', images: [] })
    setFormNodeKey(nodeKey)
    setErrors((current) => ({ ...current, [nodeKey]: '' }))
  }

  async function handleReview(decision: 'approve' | 'reject', nodeKey: string) {
    const draft = draftOf(nodeKey)
    if (decision === 'reject' && !draft.content.trim()) {
      setErrors((current) => ({ ...current, [nodeKey]: '驳回必须填写原因' }))
      return
    }
    setProcessing(true)
    setErrors((current) => ({ ...current, [nodeKey]: '' }))
    try {
      await reviewNodeApproval(demo, engineeringId, nodeKey, decision, draft.content)
      setDraft(nodeKey, { content: '', images: [] })
      await refresh()
    } catch (cause) {
      setErrors((current) => ({
        ...current,
        [nodeKey]: cause instanceof Error ? cause.message : '审批操作失败',
      }))
    } finally {
      setProcessing(false)
    }
  }

  if (progressNodes.length === 0) {
    return <EmptyState title="暂无施工节点" description="工程量进度数据更新后将在此展示" icon="road" compact />
  }

  let previousApproved = false

  return (
    <div className="node-flow">
      <div className="node-flow__head">
        <div>
          <strong>节点报验</strong>
          <span>{tenderName} · 按施工顺序逐节点审批</span>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}>刷新</button>
      </div>

      {error && <p className="node-flow__error" role="alert">{error}</p>}

      <ol className="node-flow__list">
        {progressNodes.map((progressNode, index) => {
          const node = nodes.find((item) => item.nodeKey === progressNode.item_key)
          const state = nodeState(node, previousApproved, index === 0)
          const entry = latestEntry(node)
          const isExpanded = Boolean(expanded[progressNode.item_key])
          const draft = draftOf(progressNode.item_key)
          previousApproved = state === 'approved'

          return (
            <li className={`node-flow__item is-${state}`} key={progressNode.item_key}>
              <button
                type="button"
                className="node-flow__summary"
                aria-expanded={isExpanded}
                onClick={() => setExpanded((current) => ({
                  ...current,
                  [progressNode.item_key]: !current[progressNode.item_key],
                }))}
                disabled={state === 'locked'}
              >
                <span className="node-flow__index">{index + 1}</span>
                <span className="node-flow__name">{progressNode.label}</span>
                <span className={`node-flow__status is-${state}`}>
                  {state === 'locked' ? '等待上一节点通过' : state === 'available' ? '待报验'
                    : state === 'pending' ? '待审批' : state === 'approved' ? '已通过' : '已驳回'}
                </span>
                <span className="node-flow__toggle">{isExpanded ? '收起' : '展开'}</span>
              </button>

              {isExpanded && state !== 'locked' && (
                <div className="node-flow__detail">
                  {node?.entries.length ? (
                    <ol className="node-flow__rounds">
                      {[...node.entries].reverse().map((round) => (
                        <li key={round.id}>
                          <div className="node-flow__round-head">
                            <strong>第 {round.round} 次报验</strong>
                            <span className={`is-${round.status}`}>
                              {round.status === 'pending' ? '待审批' : round.status === 'approved' ? '已通过' : '已驳回'}
                            </span>
                          </div>
                          <p>{round.content}</p>
                          {round.images.length > 0 && (
                            <div className="node-flow__images">
                              {round.images.map((image) => (
                                <img key={image.id ?? image.url} src={image.url} alt={image.name} loading="lazy" />
                              ))}
                            </div>
                          )}
                          <small>{round.reporterName} · {formatDate(round.submitTime)}</small>
                          {round.reviewComment && (
                            <p className="node-flow__review-comment">
                              {round.status === 'rejected' ? '驳回原因' : '审批意见'}：{round.reviewComment}
                            </p>
                          )}
                          {round.reviewedAt && <small>{round.reviewerName} · {formatDate(round.reviewedAt)}</small>}
                        </li>
                      ))}
                    </ol>
                  ) : <p className="node-flow__empty">尚未报验</p>}

                  {(state === 'available' || state === 'rejected') && permissions.canSubmit && (
                    <div className="node-flow__submit-entry">
                      <p>{state === 'rejected' ? '已驳回，请根据原因修改后重新上报。' : '当前节点已可报验，请填写施工情况并添加现场图片。'}</p>
                      <button
                        type="button"
                        className="btn btn--primary node-flow__submit-action"
                        onClick={() => openSubmitForm(progressNode.item_key)}
                      >
                        <span className="node-flow__submit-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none">
                            <path d="M7 3.5h7l3 3V20.5H7z" />
                            <path d="M14 3.5v3h3M10 11h4M10 14h4M10 17h3" />
                          </svg>
                        </span>
                        {state === 'rejected' ? '重新上报' : '节点报验'}
                      </button>
                    </div>
                  )}

                  {state === 'pending' && permissions.canReview && entry && (
                    <div className="node-flow__review">
                      <label>
                        <span>审批意见{draft.content ? '' : '（驳回必填）'}</span>
                        <textarea
                          rows={3}
                          value={draft.content}
                          onChange={(event) => setDraft(progressNode.item_key, { ...draft, content: event.target.value })}
                          placeholder="通过可选填；驳回必须填写原因"
                        />
                      </label>
                      {errors[progressNode.item_key] && <p className="node-flow__error" role="alert">{errors[progressNode.item_key]}</p>}
                      <div>
                        <button type="button" onClick={() => void handleReview('reject', progressNode.item_key)} disabled={processing}>驳回</button>
                        <button type="button" className="btn btn--primary" onClick={() => void handleReview('approve', progressNode.item_key)} disabled={processing}>通过</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>

      {formNodeKey && createPortal(
        <div className="node-flow__backdrop" onClick={() => setFormNodeKey(null)}>
          <div
            className="node-flow__modal"
            role="dialog"
            aria-modal="true"
            aria-label="上报节点报验"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="node-flow__modal-head">
              <strong>{nodes.find((item) => item.nodeKey === formNodeKey)?.entries.at(-1)?.status === 'rejected'
                ? '重新上报节点报验'
                : '上报节点报验'}</strong>
              <button type="button" aria-label="关闭" onClick={() => setFormNodeKey(null)}>×</button>
            </div>
            <label className="node-flow__field">
              <span>文字内容</span>
              <textarea
                value={draftOf(formNodeKey).content}
                rows={6}
                onChange={(event) => setDraft(formNodeKey, {
                  ...draftOf(formNodeKey),
                  content: event.target.value,
                })}
                placeholder="填写施工情况、工程量与现场说明"
              />
            </label>
            <div className="node-flow__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="node-flow__form-images">
                {draftOf(formNodeKey).images.map((image, index) => (
                  <span className="node-flow__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={image.url} alt="" />
                    <button
                      type="button"
                      aria-label={`移除图片：${image.name}`}
                      onClick={() => setDraft(formNodeKey, {
                        ...draftOf(formNodeKey),
                        images: draftOf(formNodeKey).images.filter((_, i) => i !== index),
                      })}
                    >×</button>
                  </span>
                ))}
                <button
                  type="button"
                  className="node-flow__image-add"
                  onClick={() => setSheetOpen(true)}
                  disabled={processing || draftOf(formNodeKey).images.length >= 9}
                >
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {errors[formNodeKey] && <p className="node-flow__error" role="alert">{errors[formNodeKey]}</p>}
            <div className="node-flow__modal-actions">
              <button type="button" onClick={() => setFormNodeKey(null)}>取消</button>
              <button
                type="button"
                className="btn btn--primary node-flow__modal-submit"
                onClick={() => {
                  const node = progressNodes.find((item) => item.item_key === formNodeKey)
                  const resubmit = nodes.find((item) => item.nodeKey === formNodeKey)?.entries.at(-1)?.status === 'rejected'
                  if (node) void handleSubmit(formNodeKey, node.label, Boolean(resubmit))
                }}
                disabled={processing}
              >
                {nodes.find((item) => item.nodeKey === formNodeKey)?.entries.at(-1)?.status === 'rejected'
                  ? '重新上报'
                  : '提交上报'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="node-flow__backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="node-flow__sheet"
            role="dialog"
            aria-modal="true"
            aria-label="添加节点报验图片"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="node-flow__sheet-head">
              <strong>添加节点报验图片</strong>
              <span>单张不超过 10 MB，最多 9 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      {formNodeKey && (
        <>
          <input
            ref={cameraRef}
            className="node-flow__file-input"
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            aria-label="拍照上传节点报验图片"
            onChange={(event) => { void handleFiles(formNodeKey, event) }}
          />
          <input
            ref={galleryRef}
            className="node-flow__file-input"
            type="file"
            accept="image/*"
            multiple
            aria-label="从图库选择节点报验图片"
            onChange={(event) => { void handleFiles(formNodeKey, event) }}
          />
        </>
      )}
    </div>
  )
}
