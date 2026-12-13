import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import TenderTabs from '../components/TenderTabs'
import { useAuth } from '../context/auth-context'
import { useTenderPendingCounts } from '../hooks/useTenderPendingCounts'
import {
  NODE_APPROVAL_STATUS_LABELS,
  listAllNodeApprovals,
  type NodeApprovalListItem,
} from '../services/nodeApprovalFlow'
import { getTenderOptions } from '../services/tenderOptions'
import './ListPage.css'
import './WorkLogs.css'
import './Notices.css'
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

/** 节点审批列表：真实接口数据，按通知单列表样式展示。 */
export default function Approvals() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const demo = Boolean(user?.demo)
  const roleId = roleIdOf(user)
  const tenderOptions = getTenderOptions()
  const pendingCounts = useTenderPendingCounts(
    tenderOptions.map((option) => option.id),
    'nodeApproval',
    demo,
  )
  const [selectedTenderIdState, setSelectedTenderId] = useState<number | null>(() => tenderOptions[0]?.id ?? null)
  const selectedTenderId = selectedTenderIdState != null
    && tenderOptions.some((option) => option.id === selectedTenderIdState)
    ? selectedTenderIdState
    : tenderOptions[0]?.id ?? null
  const [rows, setRows] = useState<NodeApprovalListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (selectedTenderId == null) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      let data = await listAllNodeApprovals(demo, selectedTenderId)
      if (roleId === 2) data = data.filter((row) => row.status === 'approved')
      if (roleId === 3 && user?.displayName) {
        data = data.filter((row) => row.reporterName === user.displayName)
      }
      setRows(data)
    } catch (caught) {
      setRows([])
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [demo, roleId, selectedTenderId, user])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <main className="shell list-page worklogs-page list-page--viewport approvals-page">
      <PageHeader title="关键节点审批" eyebrow="审批管理" crumbs={[{ label: '关键节点审批' }]} hideHeading />

      <div className="list-page__scroll">
        <TenderTabs
          options={tenderOptions}
          selectedId={selectedTenderId}
          onChange={setSelectedTenderId}
          pendingCounts={pendingCounts}
        />
        {error && <p className="worklogs__error" role="alert">{error}</p>}

        {loading ? (
          <p className="worklogs__loading">加载中…</p>
        ) : rows.length === 0 ? (
          <EmptyState title="暂无节点审批数据" description="当前标段没有可查看的节点报验" icon="approval" />
        ) : (
          <ul className="worklogs__list">
            <li className="worklogs__list-head" aria-hidden="true">
              <span>序号</span>
              <span>节点审批</span>
              <span>上报人</span>
            </li>
            {rows.map((row, index) => (
              <li key={`${row.engineeringId}-${row.nodeKey}`}>
                <button
                  type="button"
                  className="worklogs__row"
                  aria-label={`查看节点审批：${row.tenderName} · ${row.engineeringName} · ${row.nodeName}`}
                  onClick={() => navigate(`/approvals/detail/${row.engineeringId}/${encodeURIComponent(row.nodeKey)}`)}
                >
                  <span className="worklogs__serial">{index + 1}</span>
                  <span className="notices__row-body">
                    <span className="notices__title-line">
                      <strong>{row.tenderName} · {row.engineeringName} · {row.nodeName}</strong>
                      <span className={`worklogs__status is-${row.status}`}>
                        {NODE_APPROVAL_STATUS_LABELS[row.status]}
                      </span>
                    </span>
                    <time dateTime={row.submitTime.replace(' ', 'T')}>{formatDate(row.submitTime)}</time>
                  </span>
                  <span className="worklogs__reporter" title={row.reporterName}>{row.reporterName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
