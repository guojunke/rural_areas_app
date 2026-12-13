import type { TenderOption } from '../services/tenderOptions'

type TenderTabsProps = {
  options: TenderOption[]
  selectedId: number | null
  onChange: (id: number) => void
}

export default function TenderTabs({ options, selectedId, onChange }: TenderTabsProps) {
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
            {option.name}
          </button>
        ))}
      </div>
    </div>
  )
}
