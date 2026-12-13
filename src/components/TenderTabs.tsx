import type { TenderOption } from '../services/tenderOptions'

type TenderTabsProps = {
  options: TenderOption[]
  selectedId: number | null
  onChange: (id: number) => void
  pendingCounts?: Record<number, number>
}

export default function TenderTabs({ options, selectedId, onChange, pendingCounts }: TenderTabsProps) {
  if (options.length === 0) return null

  return (
    <div className="worklogs__tender-filter">
      <div className="worklogs__tender-tabs" role="tablist" aria-label="标段筛选">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selectedId === option.id}
            className={selectedId === option.id ? 'is-active' : ''}
            onClick={() => onChange(option.id)}
          >
            <span>{option.name}</span>
            {(pendingCounts?.[option.id] ?? 0) > 0 && (
              <span className="worklogs__tender-count tabular" aria-label={`${pendingCounts?.[option.id]} 条待处理`}>
                {pendingCounts?.[option.id]}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
