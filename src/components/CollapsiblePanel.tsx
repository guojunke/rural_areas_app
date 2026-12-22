import { useId, useState, type ReactNode } from 'react'
import './CollapsiblePanel.css'

type CollapsiblePanelProps = {
  title: string
  /** 收起时在标题右侧露出的关键摘要，便于不展开也能看清主要内容 */
  summary?: ReactNode
  children: ReactNode
  /** 默认展开；详情类信息量大时可传 false 收起 */
  defaultOpen?: boolean
  /** 追加类名，便于调用方微调外边距等布局 */
  className?: string
}

/** 可折叠信息面板：标题常驻，内容可展开/收起（键盘与读屏通过 aria-expanded 感知状态） */
export default function CollapsiblePanel({ title, summary, children, defaultOpen = true, className }: CollapsiblePanelProps) {
  const [open, setOpen] = useState(defaultOpen)
  const bodyId = useId()

  return (
    <section className={`collapsible-panel panel${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="collapsible-panel__summary"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="collapsible-panel__title">{title}</span>
        {summary ? <span className="collapsible-panel__summary-value">{summary}</span> : null}
        <span className="collapsible-panel__toggle">{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="collapsible-panel__body" id={bodyId}>
          {children}
        </div>
      )}
    </section>
  )
}
