import { useId, useState, type ReactNode } from 'react'
import './DetailTabs.css'

export type DetailTab = {
  id: string
  label: string
  /** 页签上的角标，如资料数量 */
  badge?: number
  content: ReactNode
}

type DetailTabsProps = {
  tabs: DetailTab[]
  /** 记忆 key：同一页面切换路由后保留上次页签，用于详情页间跳转 */
  storageKey?: string
}

/** 标准 Tabs：页签常驻可见，每个页签内完整展示内容（对标微信/支付宝详情页） */
export default function DetailTabs({ tabs, storageKey }: DetailTabsProps) {
  const baseId = useId()
  const [activeId, setActiveId] = useState(() => {
    if (!storageKey) return tabs[0]?.id ?? ''
    try { return window.sessionStorage.getItem(storageKey) || tabs[0]?.id || '' } catch { return tabs[0]?.id ?? '' }
  })
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0]

  function select(id: string) {
    setActiveId(id)
    if (storageKey) {
      try { window.sessionStorage.setItem(storageKey, id) } catch { /* 隐私模式下忽略 */ }
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const index = tabs.findIndex((tab) => tab.id === active?.id)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length
    select(tabs[next].id)
    document.getElementById(`${baseId}-tab-${tabs[next].id}`)?.focus()
  }

  return (
    <div className="detail-tabs">
      <div className="detail-tabs__bar" role="tablist" aria-label="详情分区" onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            key={tab.id}
            className={active?.id === tab.id ? 'is-active' : ''}
            aria-selected={active?.id === tab.id}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={active?.id === tab.id ? 0 : -1}
            onClick={() => select(tab.id)}
          >
            {tab.label}
            {tab.badge != null && tab.badge > 0 && <span className="detail-tabs__badge tabular">{tab.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          key={tab.id}
          hidden={active?.id !== tab.id}
          className="detail-tabs__panel"
        >
          {active?.id === tab.id ? tab.content : null}
        </div>
      ))}
    </div>
  )
}
