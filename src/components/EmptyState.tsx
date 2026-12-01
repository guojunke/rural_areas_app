import QuickIcon from './QuickIcon'
import './EmptyState.css'

type EmptyStateProps = {
  title: string
  description?: string
  icon?: string
  compact?: boolean
}

/** 统一的空状态：空数据 / 无结果 / 暂无内容 */
export default function EmptyState({ title, description, icon = 'notice', compact = false }: EmptyStateProps) {
  return (
    <div className={`empty-state${compact ? ' empty-state--compact' : ''}`} role="status">
      <span className="empty-state__icon" aria-hidden="true"><QuickIcon name={icon} /></span>
      <p className="empty-state__title">{title}</p>
      {description && <p className="empty-state__desc">{description}</p>}
    </div>
  )
}
