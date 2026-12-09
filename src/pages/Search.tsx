import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { highlightParts, searchAll } from '../services/search'
import { useKnowledgeVersion } from '../services/knowledgeApi'
import './Search.css'

export default function Search() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const query = params.get('q') ?? ''
  const knowledgeVersion = useKnowledgeVersion()
  const [draft, setDraft] = useState(query)
  // knowledgeVersion 变化时组件重渲染，searchAll 直接读最新的服务器知识库快照
  void knowledgeVersion
  const results = searchAll(query)
  const total = results.reduce((sum, group) => sum + group.items.length, 0)

  return (
    <main className="shell search-page">
      <PageHeader
        title="搜索结果"
        eyebrow="全站检索"
        crumbs={[{ label: '搜索结果' }]}
        description={query ? `关键词「${query}」，共匹配 ${total} 条结果` : '请输入关键词搜索项目、道路、桥梁等信息'}
      />

      <form
        className="search-page__form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          navigate(`/search?q=${encodeURIComponent(draft.trim())}`)
        }}
      >
        <label className="sr-only" htmlFor="search-page-input">搜索关键词</label>
        <input
          id="search-page-input"
          className="field__control"
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="搜索项目 · 道路 · 桥梁"
        />
        <button type="submit" className="btn btn--primary">搜索</button>
      </form>

      {!query ? (
        <EmptyState title="输入关键词开始搜索" description="可搜索工程量、标段、项目区、资料文件等" icon="query" />
      ) : total === 0 ? (
        <EmptyState title={`未找到与「${query}」相关的元素`} description="换个关键词试试，如「道路」「机井」「标段」" icon="query" />
      ) : (
        <div className="search-page__results">
          {results.map((group) => (
            <section className="search-group" key={group.group}>
              <h2 className="search-group__title">
                {group.label}
                <span className="search-group__count tabular">{group.items.length}</span>
              </h2>
              <ul className="search-group__list panel">
                {group.items.map((item) => (
                  <li key={item.key}>
                    <Link to={item.to} className="search-group__item">
                      <span className="search-group__icon"><QuickIcon name="query" /></span>
                      <span className="search-group__text">
                        <span className="search-group__name">
                          {highlightParts(item.title, query).map((part, i) => (
                            <span key={i} className={part.hit ? 'is-hit' : undefined}>{part.text}</span>
                          ))}
                        </span>
                        <span className="search-group__sub">{item.subtitle}</span>
                      </span>
                      <span className="search-group__arrow" aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  )
}
