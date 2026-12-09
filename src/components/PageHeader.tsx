import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import UserEntry from './UserEntry'
import { useCatalogMeta } from '../services/catalogStore'
import './PageHeader.css'

export type Crumb = { label: string; to?: string }

type PageHeaderProps = {
  title: string
  eyebrow?: string
  crumbs?: Crumb[]
  description?: string
  /** 只保留面包屑导航条，隐藏标题/眉题/说明/数据来源标注 */
  hideHeading?: boolean
  /** 标题右侧的页面级操作（如返回列表） */
  action?: ReactNode
  /** 隐藏说明与数据来源标注，只保留眉题和标题 */
  hideMeta?: boolean
  /** 标题附加样式：详情页长文件名单行省略 */
  titleClassName?: string
}

/** 实测：最长面包屑自然宽 366px，600px 视口仍单行，480px 以下会折行 */
const COMPACT_MAX_WIDTH = 480
/** 窄屏时 2 级及以上路径折叠中间层级，保留 首页 / … / 当前页，保证单行 */
const COMPACT_MIN_CRUMBS = 2

type CrumbItem = Crumb & { home?: boolean; more?: boolean }

/** 内页通用页头：面包屑 + 标题 */
export default function PageHeader({
  title,
  eyebrow,
  crumbs = [],
  description,
  hideHeading = false,
  action,
  hideMeta = false,
  titleClassName = '',
}: PageHeaderProps) {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= COMPACT_MAX_WIDTH,
  )
  const [expanded, setExpanded] = useState(false)
  const catalog = useCatalogMeta()

  /** 全站统一标注数据来源；实时数据全部成功时不打扰用户 */
  const sourceNote = catalog.mode === 'demo'
    ? '本机演示数据'
    : catalog.errors.length > 0
      ? `部分数据未同步：${catalog.errors.slice(0, 2).join('、')}${catalog.errors.length > 2 ? ' 等' : ''}`
      : ''

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= COMPACT_MAX_WIDTH)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const items: CrumbItem[] = [{ label: '首页', to: '/', home: true }, ...crumbs]
  const collapsible = crumbs.length >= COMPACT_MIN_CRUMBS
  const compact = narrow && collapsible && !expanded
  const visible: CrumbItem[] = compact
    ? [items[0], { label: '…', more: true }, items[items.length - 1]]
    : items

  return (
    <>
      {crumbs.length > 0 && (
        <div className="page-header__bar">
          <nav className="page-header__crumbs" aria-label="面包屑导航">
            {visible.map((crumb, index) => (
              <span className="page-header__crumb-wrap" key={`${crumb.label}-${crumb.to ?? index}`}>
                {crumb.more ? (
                  <button
                    type="button"
                    className="page-header__more"
                    onClick={() => setExpanded(true)}
                    aria-label="展开完整路径"
                    title="展开完整路径"
                  >…</button>
                ) : crumb.home ? (
                  <Link to="/" className="page-header__crumb">
                    <QuickIcon name="map" />
                    <span>首页</span>
                  </Link>
                ) : crumb.to ? (
                  <Link to={crumb.to} className="page-header__crumb"><span>{crumb.label}</span></Link>
                ) : (
                  <span className="page-header__crumb is-current" aria-current="page">
                    <span>{crumb.label}</span>
                  </span>
                )}
                {/* 分隔符跟在前一项之后：折行时留在上一行末尾，不会出现行首孤立斜杠 */}
                {index < visible.length - 1 && (
                  <span className="page-header__sep" aria-hidden="true">/</span>
                )}
              </span>
            ))}
            {narrow && expanded && collapsible && (
              <button
                type="button"
                className="page-header__collapse"
                onClick={() => setExpanded(false)}
              >收起</button>
            )}
          </nav>
          {/* 用户入口独立成列：恒定右侧居中，不参与面包屑折行 */}
          <div className="page-header__user"><UserEntry /></div>
        </div>
      )}
      {!hideHeading && (
        <header className="page-header">
          {eyebrow && <p className="eyebrow page-header__eyebrow">{eyebrow}</p>}
          <div className="page-header__heading">
            <h1 className={`page-header__title${titleClassName ? ` ${titleClassName}` : ''}`}>{title}</h1>
            {action && <div className="page-header__action">{action}</div>}
          </div>
          {!hideMeta && description && <p className="page-header__description">{description}</p>}
          {!hideMeta && sourceNote && <p className="page-header__source" role="note">{sourceNote}</p>}
        </header>
      )}
    </>
  )
}
