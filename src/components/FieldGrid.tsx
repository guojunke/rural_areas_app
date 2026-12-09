import './FieldGrid.css'

export type Field = { label: string; value: string | number | null | undefined; wide?: boolean; className?: string }

/** 详情页字段网格：只读展示，空值统一显示「—」 */
export default function FieldGrid({ fields }: { fields: Field[] }) {
  return (
    <dl className="field-grid panel">
      {fields.map((field, index) => (
        <div className={`field-grid__item${field.wide ? ' field-grid__item--wide' : ''}`} key={`${field.label}-${index}`}>
          <dt>{field.label}</dt>
          <dd
            className={field.className}
            title={field.className ? String(field.value ?? '') : undefined}
          >
            {field.value === null || field.value === undefined || field.value === '' ? '—' : field.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
