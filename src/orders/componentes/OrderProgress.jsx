import { orderProgress, stepMark } from '../utils/orderProgress.js'

function MarkIcon({ state }) {
  if (state === 'done') {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  }
  if (state === 'current') {
    return <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
  }
  if (state === 'stopped') {
    return (
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    )
  }
  return null
}

function circleClass(state) {
  if (state === 'done' || state === 'current') return 'bg-brand-green text-white'
  if (state === 'stopped') return 'bg-red-600 text-white'
  return 'border border-brand-carmelita/25 bg-brand-white'
}

function labelClass(state) {
  if (state === 'stopped') return 'text-red-700'
  if (state === 'done' || state === 'current') return 'text-brand-green'
  return 'text-brand-carmelita/40'
}

export default function OrderProgress({ order }) {
  const progress = orderProgress(order)
  const summary = progress.cancelled
    ? 'Cancelado'
    : progress.active >= progress.steps.length
      ? 'Confirmado'
      : progress.steps[progress.active]

  return (
    <div>
      <ol className="flex" aria-label={`Estado del pedido: ${summary}`}>
        {progress.steps.map((label, index) => {
          const state = stepMark(progress, index)
          const previousDone = index > 0 && stepMark(progress, index - 1) === 'done'
          const lineIn = previousDone ? 'bg-brand-green' : 'bg-brand-carmelita/15'
          const lineOut = state === 'done' ? 'bg-brand-green' : 'bg-brand-carmelita/15'
          return (
            <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center">
              {index > 0 ? <span className={`absolute left-0 right-1/2 top-[9px] h-0.5 ${lineIn}`} aria-hidden="true" /> : null}
              {index < progress.steps.length - 1 ? <span className={`absolute left-1/2 right-0 top-[9px] h-0.5 ${lineOut}`} aria-hidden="true" /> : null}
              <span className={`relative z-10 grid h-5 w-5 place-items-center rounded-full ${circleClass(state)}`}>
                <MarkIcon state={state} />
              </span>
              <span className={`mt-1 px-0.5 text-center text-[0.62rem] font-semibold leading-tight ${labelClass(state)}`}>
                {label}
              </span>
            </li>
          )
        })}
      </ol>
      {progress.dispute ? (
        <p title={progress.dispute.label} className="mt-2 inline-flex items-center gap-1 text-amber-800">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-amber-100" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M12 8v5" />
              <path d="M12 16h.01" />
            </svg>
          </span>
          <span className="sr-only">{progress.dispute.label}</span>
        </p>
      ) : null}
    </div>
  )
}
