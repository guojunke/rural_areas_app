import { Link } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import EmptyState from './EmptyState'
import './SubContentList.css'

export type SubItem = {
  key: string
  title: string
  subtitle?: string
  meta?: string
  to?: string
  icon?: string
}

type SubContentListProps = {
  title: string
  items: SubItem[]
  emptyText?: string
  linkTo?: string
}

/** 详情页子内容区块：紧凑列表 + 空态 + 查看全部 */
export default function SubContentList({ title, items, emptyText = '暂无数据', linkTo }: SubContentListProps) {
  return (
    <section className="sub-content">
      <div className="sub-content__head">
        <h2 className="sub-content__title">{title}</h2>
        <span className="sub-content__count tabular">{items.length}</span>
        {linkTo && <Link to={linkTo} className="sub-content__more">查看全部 →</Link>}
      </div>
      {items.length === 0 ? (
        <EmptyState title={emptyText} compact icon="notice" />
      ) : (
        <ul className="sub-content__list">
          {items.map((item) => {
            const inner = (
              <>
                <span className="sub-content__icon"><QuickIcon name={item.icon ?? 'notice'} /></span>
                <span className="sub-content__text">
                  <span className="sub-content__name">{item.title}</span>
                  {item.subtitle && <span className="sub-content__sub">{item.subtitle}</span>}
                </span>
                {item.meta && <span className="sub-content__meta">{item.meta}</span>}
                <span className="sub-content__arrow" aria-hidden="true">→</span>
              </>
            )
            return (
              <li key={item.key}>
                {item.to ? (
                  <Link to={item.to} className="sub-content__item">{inner}</Link>
                ) : (
                  <div className="sub-content__item is-static">{inner}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
