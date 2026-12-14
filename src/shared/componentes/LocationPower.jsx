import { groupAreaLabelParts } from '../utils/businessArea.js'

export function LocationPower({ name, count = 1, className = '' }) {
  const total = Math.max(0, Math.floor(Number(count) || 0))
  if (!name) return null
  if (total <= 1) return <span className={className}>{name}</span>
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-baseline ${className}`}
      aria-label={`${name}, ${total} municipios`}
    >
      <span className="truncate">{name}</span>
      <sup aria-hidden="true" className="relative -top-[0.7em] ml-px shrink-0 text-[0.65em] font-bold leading-none">
        {total}
      </sup>
    </span>
  )
}

export function GroupedAreaPowers({ areas, className = '' }) {
  const parts = groupAreaLabelParts(areas)
  if (!parts.length) return null
  return (
    <span className={className}>
      {parts.map((part, index) => (
        <span key={`${part.label}-${part.count}-${index}`}>
          {index > 0 ? ' · ' : null}
          <LocationPower name={part.label} count={part.count} />
        </span>
      ))}
    </span>
  )
}
