import { Link } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import './PageHeader.css'

export type Crumb = { label: string; to?: string }

type PageHeaderProps = {
  title: string
  eyebrow?: string
  crumbs?: Crumb[]
  description?: string
}

/** 内页通用页头：面包屑 + 标题 */
export default function PageHeader({ title, eyebrow, crumbs = [], description }: PageHeaderProps) {
  return (
    <>
      {crumbs.length > 0 && (
        <nav className="page-header__crumbs" aria-label="面包屑导航">
          <Link to="/" className="page-header__crumb">
            <QuickIcon name="map" />
            <span>首页</span>
          </Link>
          {crumbs.map((crumb) => (
            <span className="page-header__crumb-wrap" key={`${crumb.label}-${crumb.to ?? ''}`}>
              <span className="page-header__sep" aria-hidden="true">/</span>
              {crumb.to ? (
                <Link to={crumb.to} className="page-header__crumb">{crumb.label}</Link>
              ) : (
                <span className="page-header__crumb is-current" aria-current="page">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <header className="page-header">
        {eyebrow && <p className="eyebrow page-header__eyebrow">{eyebrow}</p>}
        <h1 className="page-header__title">{title}</h1>
        {description && <p className="page-header__description">{description}</p>}
      </header>
    </>
  )
}
