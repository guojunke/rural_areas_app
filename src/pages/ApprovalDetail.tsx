import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../context/auth-context'
import {
  NODE_APPROVAL_STATUS_LABELS,
  fetchNodeApprovalDetail,
  prepareNodeApprovalImages,
  resubmitNodeApproval,
  reviewNodeApproval,
  validateNodeApprovalImages,
  type NodeApprovalDetail,
  type NodeApprovalDraft,
  type NodeApprovalEntry,
} from '../services/nodeApprovalFlow'
import './ListPage.css'
import './WorkLogs.css'
import './WorkLogDetail.css'
import './Approvals.css'

const MAX_IMAGE_COUNT = 9

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown, fallback = '节点审批数据加载失败'): string {
  return error instanceof Error ? error.message : fallback
}

function roleIdOf(user: ReturnType<typeof useAuth>['user']): number | undefined {
  if (typeof user?.roleId === 'number') return user.roleId
  const label = `${user?.roleName ?? ''}${user?.displayName ?? ''}${user?.account ?? ''}`
  if (label.includes('业主')) return 2
  if (label.includes('施工')) return 3
  if (label.includes('监理')) return 4
  return undefined
}

/** 审批流程按操作时间倒序：最新一轮报验/审批记录排在最前面 */
function sortedEntries(entries: NodeApprovalEntry[]): NodeApprovalEntry[] {
  return [...entries].sort((a, b) => {
    const byTime = (b.submitTime ?? '').localeCompare(a.submitTime ?? '')
    return byTime !== 0 ? byTime : Number(b.round) - Number(a.round)
  })
}

function canView(current: NodeApprovalEntry | undefined, roleId: number | undefined, reporterName?: string): boolean {
  if (roleId === 2) return current?.status === 'approved'
  if (roleId === 3) return current?.reporterName === reporterName
  return roleId === 4 || roleId === undefined
}

export default function ApprovalDetail() {
  const { engineeringId = '', nodeKey = '' } = useParams()
  const { user } = useAuth()
  const demo = Boolean(user?.demo)
  const roleId = roleIdOf(user)
  const [detail, setDetail] = useState<NodeApprovalDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [rejectOpen, setRejectOpen] = useState(false)
  const [comment, setComment] = useState('')
  const [processing, setProcessing] = useState(false)
  // 重新上报：与 /engineering/:id 的节点报验一致，空白草稿 + 现场重新上传图片
  const [resubmitOpen, setResubmitOpen] = useState(false)
  const [draft, setDraft] = useState<NodeApprovalDraft>({ content: '', images: [] })
  const [draftError, setDraftError] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const engineering = Number(engineeringId)
    if (!Number.isFinite(engineering) || !nodeKey) {
      setError('节点审批地址无效')
      return
    }
    setLoading(true)
    setError('')
    try {
      setDetail(await fetchNodeApprovalDetail(demo, engineering, decodeURIComponent(nodeKey)))
    } catch (caught) {
      setDetail(null)
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [demo, engineeringId, nodeKey])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const modalOpen = rejectOpen || resubmitOpen || sheetOpen
  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (sheetOpen) setSheetOpen(false)
      else if (resubmitOpen) setResubmitOpen(false)
      else setRejectOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, rejectOpen, resubmitOpen, sheetOpen])

  const entries = detail ? sortedEntries(detail.entries) : []
  const current = entries[0]

  async function approve() {
    if (!detail || !current) return
    setProcessing(true)
    setError('')
    try {
      await reviewNodeApproval(demo, detail.engineeringId, detail.nodeKey, 'approve', '')
      await load()
    } catch (caught) {
      setError(messageOf(caught, '审批操作失败'))
    } finally {
      setProcessing(false)
    }
  }

  async function reject() {
    if (!detail || !current || !comment.trim()) {
      setError('请填写驳回原因')
      return
    }
    setProcessing(true)
    setError('')
    try {
      await reviewNodeApproval(demo, detail.engineeringId, detail.nodeKey, 'reject', comment)
      setRejectOpen(false)
      setComment('')
      await load()
    } catch (caught) {
      setError(messageOf(caught, '审批操作失败'))
    } finally {
      setProcessing(false)
    }
  }

  /** 打开重新上报弹窗：始终从空白草稿开始，不回填历史文案与图片 */
  function openResubmit() {
    setDraft({ content: '', images: [] })
    setDraftError('')
    setSheetOpen(false)
    setResubmitOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const validation = validateNodeApprovalImages(files, draft.images.length)
    if (validation) {
      setDraftError(validation)
      return
    }
    setProcessing(true)
    setDraftError('')
    try {
      const images = await prepareNodeApprovalImages(files.slice(0, MAX_IMAGE_COUNT - draft.images.length))
      setDraft((current) => ({ ...current, images: [...current.images, ...images] }))
    } catch {
      setDraftError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  async function submitResubmit() {
    if (!detail) return
    if (!draft.content.trim()) {
      setDraftError('请填写报验说明')
      return
    }
    setProcessing(true)
    setDraftError('')
    try {
      await resubmitNodeApproval(demo, detail.engineeringId, detail.tenderId, detail.nodeKey, draft)
      setResubmitOpen(false)
      setDraft({ content: '', images: [] })
      await load()
    } catch (caught) {
      setDraftError(messageOf(caught, '重新上报失败，请重试'))
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return <main className="shell list-page"><p className="worklogs__loading">加载中…</p></main>
  }
  if (!detail || !current || !canView(current, roleId, user?.displayName)) {
    return (
      <main className="shell list-page">
        <PageHeader title="节点审批详情" eyebrow="审批管理" crumbs={[{ label: '节点审批详情' }]} />
        <EmptyState title="无权查看该节点审批" description={error || '请返回列表查看当前角色可见的数据'} icon="approval" />
      </main>
    )
  }

  return (
    <main className="shell list-page worklog-detail list-page--viewport approvals-detail">
      <PageHeader
        title="节点审批详情"
        eyebrow="节点审批详情"
        crumbs={[{ label: '关键节点审批', to: '/approvals' }, { label: detail.nodeName }]}
        hideMeta
        action={
          <Link className="worklog-detail__back" to="/approvals">返回列表</Link>
        }
      />

      <div className="list-page__scroll">
        <section className="worklog-detail__panel approvals-detail__panel">
          <h2 className="approvals-detail__title">
            {detail.tenderName} · {detail.engineeringName} · {detail.nodeName}
          </h2>
          <p className="approvals-detail__meta">
            上报日期 {formatDate(current.submitTime)} · {current.reporterName}
            <span className={`approvals__status is-${current.status}`}>
              {NODE_APPROVAL_STATUS_LABELS[current.status]}
            </span>
          </p>

          <h3 className="approvals-detail__section-title">审批流程</h3>
          <ol className="worklogs__timeline">
          {entries.map((entry: NodeApprovalEntry) => (
            <li key={entry.id} className="worklogs__timeline-item">
              <div className="worklogs__timeline-head">
                <strong>第 {entry.round} 次报验</strong>
                <span className={`approvals__status is-${entry.status}`}>
                  {NODE_APPROVAL_STATUS_LABELS[entry.status]}
                </span>
              </div>
              <p>{formatDate(entry.submitTime)} · {entry.reporterName}</p>
              <p className="approvals__content">{entry.content}</p>
              {entry.images.length > 0 && (
                <div className="approvals__thumbs">
                  {entry.images.map((image, index) => (
                    <img
                      key={image.id ?? `${image.name}-${index}`}
                      className="approvals-detail__image"
                      src={image.url}
                      alt={image.name}
                    />
                  ))}
                </div>
              )}
              {entry.reviewComment && (
                <p className={`approvals__comment${entry.status === 'rejected' ? ' is-reject' : ''}`}>
                  {entry.reviewerName} · {formatDate(entry.reviewedAt)}：{entry.reviewComment}
                </p>
              )}
            </li>
          ))}
          </ol>
          {error && <p className="approvals__error" role="alert">{error}</p>}
        </section>
      </div>

      {(roleId === 4 && current.status === 'pending') || (roleId === 3 && current.status === 'rejected') ? (
        <div className="list-page__footer">
          <div className="list-page__footer-inner worklog-detail__actionbar-buttons">
            {roleId === 4 && current.status === 'pending' && (
              <>
                <button type="button" className="is-primary" disabled={processing} onClick={() => void approve()}>审核通过</button>
                <button type="button" disabled={processing} onClick={() => setRejectOpen(true)}>驳回</button>
              </>
            )}
            {roleId === 3 && current.status === 'rejected' && (
              <button type="button" className="is-primary" disabled={processing} onClick={openResubmit}>重新上报</button>
            )}
          </div>
        </div>
      ) : null}

      {rejectOpen && (
        <div className="approvals__backdrop" onClick={() => setRejectOpen(false)}>
          <div className="approvals__modal approvals__modal--small" role="dialog" aria-modal="true" aria-label="驳回节点审批" onClick={(event) => event.stopPropagation()}>
            <div className="approvals__modal-head">
              <strong>驳回节点审批</strong>
              <button type="button" className="approvals__modal-close" aria-label="关闭" onClick={() => setRejectOpen(false)}>×</button>
            </div>
            <label className="approvals__field">
              <span>驳回原因</span>
              <textarea rows={4} value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
            {error && <p className="approvals__error" role="alert">{error}</p>}
            <div className="approvals__modal-actions">
              <button type="button" onClick={() => setRejectOpen(false)}>取消</button>
              <button type="button" className="is-primary" disabled={processing} onClick={() => void reject()}>确认驳回</button>
            </div>
          </div>
        </div>
      )}

      {resubmitOpen && createPortal(
        <div className="approvals__backdrop" onClick={() => setResubmitOpen(false)}>
          <div
            className="approvals__modal"
            role="dialog"
            aria-modal="true"
            aria-label="重新上报节点报验"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="approvals__modal-head">
              <strong>重新上报节点报验</strong>
              <button type="button" className="approvals__modal-close" aria-label="关闭" onClick={() => setResubmitOpen(false)}>×</button>
            </div>
            <p className="approvals__resubmit-meta">
              {detail.tenderName} · {detail.engineeringName} · {detail.nodeName}
            </p>
            <label className="approvals__field">
              <span>文字内容</span>
              <textarea
                rows={6}
                value={draft.content}
                onChange={(event) => setDraft((current) => ({ ...current, content: event.target.value }))}
                placeholder="填写施工情况、工程量与现场说明"
              />
            </label>
            <div className="approvals__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="approvals__form-images">
                {draft.images.map((image, index) => (
                  <span className="approvals__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={image.url} alt="" />
                    <button
                      type="button"
                      aria-label={`移除图片：${image.name}`}
                      onClick={() => setDraft((current) => ({
                        ...current,
                        images: current.images.filter((_, i) => i !== index),
                      }))}
                    >×</button>
                  </span>
                ))}
                <button
                  type="button"
                  className="approvals__image-add"
                  onClick={() => setSheetOpen(true)}
                  disabled={processing || draft.images.length >= MAX_IMAGE_COUNT}
                >
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {draftError && <p className="approvals__error" role="alert">{draftError}</p>}
            <div className="approvals__modal-actions">
              <button type="button" onClick={() => setResubmitOpen(false)}>取消</button>
              <button
                type="button"
                className="is-primary"
                disabled={processing}
                onClick={() => void submitResubmit()}
              >重新上报</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="approvals__backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="approvals__sheet"
            role="dialog"
            aria-modal="true"
            aria-label="添加节点报验图片"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="approvals__sheet-head">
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

      {resubmitOpen && (
        <>
          <input
            ref={cameraRef}
            className="approvals__file-input"
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            aria-label="拍照上传节点报验图片"
            onChange={(event) => { void handleFiles(event) }}
          />
          <input
            ref={galleryRef}
            className="approvals__file-input"
            type="file"
            accept="image/*"
            multiple
            aria-label="从图库选择节点报验图片"
            onChange={(event) => { void handleFiles(event) }}
          />
        </>
      )}
    </main>
  )
}
