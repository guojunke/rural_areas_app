import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import {
  deleteKnowledgeDocument, downloadKnowledgeAttachment, requestKnowledgeRefresh,
  type KnowledgeDocument, type KnowledgeKind,
} from '../services/knowledgeApi'
import './FileLibrary.css'

type FileLibraryProps = {
  docs: KnowledgeDocument[]
  kind: KnowledgeKind
  loading: boolean
  /** 仅超级管理员可删除（后端无上传人字段，前端按角色收紧） */
  canDelete: boolean
}

type Notice = { text: string; tone: 'success' | 'info' | 'error' }

const PAGE_SIZE = 10

function IconDownload() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5v11m0 0 4-4m-4 4-4-4M4 16.5v3h16v-3" />
    </svg>
  )
}

function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l0.9 12.5h9.2L17.5 7M10 10.5v6M14 10.5v6" />
    </svg>
  )
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

/** 搜索命中片段高亮，中文长标题也能快速定位关键词 */
function highlight(text: string, keyword: string): ReactNode {
  if (!keyword) return text
  const lower = text.toLowerCase()
  const needle = keyword.toLowerCase()
  const parts: ReactNode[] = []
  let cursor = 0
  let index = lower.indexOf(needle, cursor)
  while (index >= 0) {
    if (index > cursor) parts.push(text.slice(cursor, index))
    parts.push(<mark key={`${index}-${parts.length}`}>{text.slice(index, index + needle.length)}</mark>)
    cursor = index + needle.length
    index = lower.indexOf(needle, cursor)
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

/** 分类文件列表：搜索框 + 每屏 10 条触底加载，点击直达独立详情页 */
export default function FileLibrary({ docs, kind, loading, canDelete }: FileLibraryProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const lastLoadScrollRef = useRef(0)

  const keyword = debouncedQuery.trim().toLowerCase()
  const filtered = useMemo(() => {
    return docs
      .filter((doc) => {
        if (!keyword) return true
        return `${doc.title} ${doc.realName ?? ''} ${doc.fileType} ${doc.category ?? ''}`.toLowerCase().includes(keyword)
      })
      .sort((a, b) => b.publishDate.localeCompare(a.publishDate))
  }, [docs, keyword])

  const visibleDocs = loading ? [] : filtered.slice(0, visibleCount)
  const hasMore = visibleCount < filtered.length

  useEffect(() => {
    if (query === debouncedQuery) return
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query)
      if (window.scrollY > 0) window.scrollTo(0, 0)
      lastLoadScrollRef.current = 0
      setVisibleCount(PAGE_SIZE)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query, debouncedQuery])

  // 触底加载下一批：用滚动事件实时判断哨兵位置，避免首屏哨兵已在 rootMargin 内时漏加载
  useEffect(() => {
    if (loading || !hasMore) return
    function tryLoadMore(): void {
      const sentinel = sentinelRef.current
      if (!sentinel || sentinel.getBoundingClientRect().top > window.innerHeight + 120) return
      if (window.scrollY <= lastLoadScrollRef.current + 20) return
      lastLoadScrollRef.current = window.scrollY
      setVisibleCount((count) => Math.min(count + PAGE_SIZE, filtered.length))
    }
    window.addEventListener('scroll', tryLoadMore, { passive: true })
    return () => window.removeEventListener('scroll', tryLoadMore)
  }, [loading, hasMore, visibleCount, filtered.length])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function handleDownload(doc: KnowledgeDocument, index: number): Promise<void> {
    if (downloadingId) return
    const attachment = doc.attachments[index] ?? doc.attachments[0]
    if (!attachment) {
      setNotice({
        text: doc.source === 'demo' ? '演示数据没有可下载的附件' : '该文件暂无附件',
        tone: 'error',
      })
      return
    }
    setDownloadingId(doc.id)
    setNotice({ text: `正在下载：${attachment.fileName}`, tone: 'info' })
    try {
      const outcome = await downloadKnowledgeAttachment(attachment)
      setNotice(
        outcome === 'saved'
          ? { text: `已开始下载：${attachment.fileName}`, tone: 'success' }
          : outcome === 'opened'
            ? { text: `已在新窗口打开：${attachment.fileName}`, tone: 'info' }
            : { text: `下载失败：${attachment.fileName}`, tone: 'error' },
      )
    } catch {
      setNotice({ text: '下载失败，请稍后重试', tone: 'error' })
    } finally {
      setDownloadingId(null)
    }
  }

  async function remove(doc: KnowledgeDocument): Promise<void> {
    if (!window.confirm(`确认删除「${doc.title}」及其全部附件？该操作不可撤销。`)) return
    try {
      await deleteKnowledgeDocument(doc)
      setNotice({ text: '已删除，正在刷新文件列表…', tone: 'success' })
      requestKnowledgeRefresh()
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : '删除失败，请稍后重试', tone: 'error' })
    }
  }

  const categoryLabel = kind === 'policy' ? '政策文件' : '规范文件'

  return (
    <>
      <div className="file-lib">
        <div className="file-lib__toolbar">
          <div className="file-lib__search">
            <QuickIcon name="query" />
            <label className="sr-only" htmlFor="file-lib-query">搜索文件名称</label>
            <input
              id="file-lib-query"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`搜索${categoryLabel}名称`}
              autoComplete="off"
            />
            {query && (
              <button type="button" className="file-lib__clear" onClick={() => setQuery('')} aria-label="清除搜索">
                <IconClose />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <ul className="file-lib__items is-loading" aria-label="正在加载文件">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="file-lib__skeleton">
                <span className="file-lib__skeleton-thumb" />
                <span className="file-lib__skeleton-lines"><span /><span /></span>
              </li>
            ))}
          </ul>
        ) : filtered.length === 0 ? (
          <div className="file-lib__empty">
            <span className="file-lib__empty-icon"><QuickIcon name={kind} /></span>
            <strong>{debouncedQuery ? '没有匹配的文件' : '这里还没有文件'}</strong>
            <span>{debouncedQuery ? '换个关键词试试' : '新文件同步后会显示在这里'}</span>
          </div>
        ) : (
          <>
            <ul className="file-lib__items">
              {visibleDocs.map((doc) => {
                const downloading = downloadingId === doc.id
                // 列表主名称展示真实附件名，业务标题（后端 fileName）作为副信息保留
                const displayName = doc.realName || doc.title
                return (
                  <li key={doc.id} className="file-lib__row">
                    <button
                      type="button"
                      className="file-lib__open"
                      onClick={() => navigate(`/documents/${doc.id}`)}
                      aria-label={`查看详情：${displayName}`}
                      title={`查看详情：${displayName}`}
                    >
                      <span className={`file-lib__thumb file-lib__thumb--${kind}`} aria-hidden="true">
                        <span>{doc.fileType}</span>
                      </span>
                      <span className="file-lib__main">
                        <span className="file-lib__name" title={displayName}>{highlight(displayName, debouncedQuery.trim())}</span>
                        <span className="file-lib__sub">
                          {doc.realName && doc.realName !== doc.title && (
                            <span className="file-lib__origin" title={doc.title}>{doc.title}</span>
                          )}
                          <span className="file-lib__date tabular">{doc.publishDate || '日期未填'}</span>
                          <span className="file-lib__count tabular">
                            {doc.attachments.length ? `${doc.attachments.length} 个附件` : '暂无附件'}
                          </span>
                        </span>
                      </span>
                    </button>
                    <div className="file-lib__row-actions">
                      <button
                        type="button"
                        className={`file-lib__action${downloading ? ' is-downloading' : ''}`}
                        onClick={() => void handleDownload(doc, 0)}
                        disabled={downloadingId !== null}
                        aria-busy={downloading}
                        aria-label={downloading ? `正在下载：${doc.title}` : `下载：${doc.title}`}
                        title={downloading ? '正在下载' : '下载首个附件'}
                      >
                        {downloading ? (
                          <><span className="file-lib__spinner" aria-hidden="true" /><span className="file-lib__download-text">下载中</span></>
                        ) : <IconDownload />}
                      </button>
                      {canDelete && doc.source === 'live' && (
                        <button
                          type="button"
                          className="file-lib__action file-lib__action--danger"
                          onClick={() => void remove(doc)}
                          aria-label={`删除：${doc.title}`}
                          title="删除"
                        >
                          <IconTrash />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            <div ref={sentinelRef} className="file-lib__more" aria-live="polite">
              {hasMore ? `已显示 ${visibleDocs.length} / ${filtered.length} · 继续下滑加载` : `共 ${filtered.length} 份文件`}
            </div>
          </>
        )}
      </div>

      {notice && (
        <div className={`file-lib__toast is-${notice.tone}`} role="status" aria-live="polite">
          <span className="file-lib__toast-dot" aria-hidden="true" />
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="关闭提示"><IconClose /></button>
        </div>
      )}
    </>
  )
}
