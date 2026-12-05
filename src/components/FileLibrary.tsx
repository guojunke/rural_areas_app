import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import EmptyState from './EmptyState'
import { LEVEL_LABELS, type MockDocument } from '../constant/mockDocuments'
import './FileLibrary.css'

type FileLibraryProps = {
  docs: MockDocument[]
  kind: 'policy' | 'standard'
}

type SortMode = 'newest' | 'oldest' | 'title'
type ViewMode = 'list' | 'grid'

const PAGE_SIZE = 20

/** 文件库：搜索 / 筛选 / 排序 / 视图切换 / 分页 + 右侧预览抽屉，可承载数百条文件 */
export default function FileLibrary({ docs, kind }: FileLibraryProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [view, setView] = useState<ViewMode>('list')
  const [page, setPage] = useState(1)
  const [preview, setPreview] = useState<MockDocument | null>(null)
  const previewCloseRef = useRef<HTMLButtonElement>(null)
  const isPolicy = kind === 'policy'

  const categories = useMemo(() => {
    const values = docs.map((doc) => (isPolicy ? doc.category : (doc.level ? LEVEL_LABELS[doc.level] : undefined)))
    return ['all', ...Array.from(new Set(values.filter(Boolean) as string[]))]
  }, [docs, isPolicy])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const result = docs.filter((doc) => {
      const matchesKeyword = !keyword || doc.title.toLowerCase().includes(keyword) || (doc.category ?? '').toLowerCase().includes(keyword)
      const docCategory = isPolicy ? doc.category : (doc.level ? LEVEL_LABELS[doc.level] : undefined)
      const matchesCategory = category === 'all' || docCategory === category
      return matchesKeyword && matchesCategory
    })
    return result.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'zh-CN')
      if (sort === 'oldest') return a.publishDate.localeCompare(b.publishDate)
      return b.publishDate.localeCompare(a.publishDate)
    })
  }, [docs, query, category, sort, isPolicy])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageDocs = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function resetPage() { setPage(1) }

  useEffect(() => {
    if (!preview) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previewCloseRef.current?.focus({ preventScroll: true })
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setPreview(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [preview])

  const docIcon = isPolicy ? 'policy' : 'standard'
  const hasFilters = Boolean(query) || category !== 'all'

  return (
    <>
      <div className="file-lib">
        <div className="file-lib__toolbar panel">
          <div className="file-lib__search">
            <QuickIcon name="query" />
            <label className="sr-only" htmlFor="file-lib-query">搜索文件名称</label>
            <input
              id="file-lib-query"
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); resetPage() }}
              placeholder="搜索文件名称或分类"
            />
            {query && <button type="button" onClick={() => { setQuery(''); resetPage() }} aria-label="清除搜索">×</button>}
          </div>

          <div className="file-lib__filters" role="group" aria-label="分类筛选">
            {categories.map((item) => (
              <button
                type="button"
                key={item}
                className={category === item ? 'is-active' : ''}
                aria-pressed={category === item}
                onClick={() => { setCategory(item); resetPage() }}
              >
                {item === 'all' ? '全部' : item}
              </button>
            ))}
          </div>

          <div className="file-lib__options">
            <label className="file-lib__select">
              <span className="sr-only">排序方式</span>
              <select value={sort} onChange={(event) => { setSort(event.target.value as SortMode); resetPage() }}>
                <option value="newest">最新发布</option>
                <option value="oldest">最早发布</option>
                <option value="title">按名称</option>
              </select>
            </label>
            <div className="file-lib__view" role="group" aria-label="视图切换">
              <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="列表视图" aria-pressed={view === 'list'}>☰</button>
              <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="网格视图" aria-pressed={view === 'grid'}>▦</button>
            </div>
          </div>
        </div>

        <div className="file-lib__status">
          <span>
            共 <strong className="tabular">{filtered.length}</strong> 份文件
            {hasFilters && <button type="button" className="file-lib__clear" onClick={() => { setQuery(''); setCategory('all'); resetPage() }}>清除筛选</button>}
          </span>
          {totalPages > 1 && <span className="tabular">第 {currentPage} / {totalPages} 页</span>}
        </div>

        {pageDocs.length === 0 ? (
          <EmptyState title="没有匹配的文件" description="试试其他关键词或清除筛选条件" icon={docIcon} />
        ) : (
          <ul className={`file-lib__items is-${view}`}>
            {pageDocs.map((doc) => {
              const docCategory = isPolicy ? doc.category : (doc.level ? `${LEVEL_LABELS[doc.level]}` : undefined)
              return (
                <li key={doc.id}>
                  <button type="button" className="file-lib__item" onClick={() => setPreview(doc)} aria-label={`预览：${doc.title}`}>
                    <span className="file-lib__file-icon"><QuickIcon name={docIcon} /></span>
                    <span className="file-lib__file-body">
                      <span className="file-lib__file-title">{doc.title}</span>
                      <span className="file-lib__file-meta">
                        {docCategory && <span className="file-lib__tag">{docCategory}</span>}
                        <span className="tabular">发布于 {doc.publishDate}</span>
                      </span>
                    </span>
                    <span className="file-lib__badge">PDF</span>
                    <span className="file-lib__open" aria-hidden="true">↗</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <nav className="file-lib__pagination" aria-label="文件分页">
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1} aria-label="上一页">←</button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                type="button"
                key={pageNumber}
                className={pageNumber === currentPage ? 'is-active' : ''}
                aria-current={pageNumber === currentPage ? 'page' : undefined}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={currentPage === totalPages} aria-label="下一页">→</button>
          </nav>
        )}
      </div>

      {preview && (
        <div className="file-preview" role="dialog" aria-modal="true" aria-label={`预览：${preview.title}`}>
          <button type="button" className="file-preview__scrim" onClick={() => setPreview(null)} aria-label="关闭预览" tabIndex={-1} />
          <aside className="file-preview__drawer">
            <div className="file-preview__bar">
              <span>文件预览</span>
              <button ref={previewCloseRef} type="button" className="file-preview__close" onClick={() => setPreview(null)} aria-label="关闭">×</button>
            </div>
            <div className="file-preview__body">
              <div className="file-preview__sheet">
                {preview.url ? (
                  <iframe src={preview.url} title={preview.title} />
                ) : (
                  <div className="file-preview__placeholder" role="status">
                    <span className="file-preview__sheet-icon"><QuickIcon name={docIcon} /></span>
                    <strong>PDF 预览</strong>
                    <span>当前为示例数据，接口接入后可在线预览真实文件</span>
                  </div>
                )}
              </div>
              <dl className="file-preview__meta">
                <div><dt>文件名称</dt><dd>{preview.title}</dd></div>
                <div><dt>文件类型</dt><dd>{preview.fileType.toUpperCase()}</dd></div>
                <div><dt>发布日期</dt><dd className="tabular">{preview.publishDate}</dd></div>
                <div><dt>分类</dt><dd>{preview.category ?? (preview.level ? LEVEL_LABELS[preview.level] : '未分类')}</dd></div>
              </dl>
              <Link to={`/documents/${preview.id}`} className="btn btn--primary file-preview__detail">打开详情页</Link>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
