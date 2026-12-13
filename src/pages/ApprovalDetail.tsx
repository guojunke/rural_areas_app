import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../context/auth-context'
import {
  NODE_APPROVAL_STATUS_LABELS,
  fetchNodeApprovalDetail,
  resubmitNodeApproval,
  reviewNodeApproval,
  type NodeApprovalDetail,
  type NodeApprovalEntry,
} from '../services/nodeApprovalFlow'
import './ListPage.css'
import './WorkLogs.css'
import './WorkLogDetail.css'
import './Approvals.css'

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '节点审批数据加载失败'
}

function roleIdOf(user: ReturnType<typeof useAuth>['user']): number | undefined {
  if (typeof user?.roleId === 'number') return user.roleId
  const label = `${user?.roleName ?? ''}${user?.displayName ?? ''}${user?.account ?? ''}`
  if (label.includes('业主')) return 2
  if (label.includes('施工')) return 3
  if (label.includes('监理')) return 4
  return undefined
}

function canView(detail: NodeApprovalDetail, roleId: number | undefined, reporterName?: string): boolean {
  const current = detail.entries[detail.entries.length - 1]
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

  const current = detail?.entries[detail.entries.length - 1]

  async function approve() {
    if (!detail || !current) return
    setProcessing(true)
    setError('')
    try {
      await reviewNodeApproval(demo, detail.engineeringId, detail.nodeKey, 'approve', '')
      await load()
    } catch (caught) {
      setError(messageOf(caught))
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
      setError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  async function resubmit() {
    if (!detail || !current) return
    setProcessing(true)
    setError('')
    try {
      await resubmitNodeApproval(demo, detail.engineeringId, detail.tenderId, detail.nodeKey, {
        content: current.content,
        images: current.images,
      })
      await load()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return <main className="shell list-page"><p className="worklogs__loading">加载中…</p></main>
  }
  if (!detail || !current || !canView(detail, roleId, user?.displayName)) {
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
          {detail.entries.map((entry: NodeApprovalEntry) => (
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
              <button type="button" className="is-primary" disabled={processing} onClick={() => void resubmit()}>重新上报</button>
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
    </main>
  )
}
