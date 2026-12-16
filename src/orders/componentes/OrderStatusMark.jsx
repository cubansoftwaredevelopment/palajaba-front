function Glyph({ step }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }
  if (step === 'Pagado') {
    return (
      <svg {...common}>
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    )
  }
  if (step === 'Envío') {
    return (
      <svg {...common}>
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </svg>
    )
  }
  if (step === 'Recogido') {
    return (
      <svg {...common}>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
      </svg>
    )
  }
  if (step === 'Confirmado') {
    return (
      <svg {...common}>
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  }
  if (step === 'Cancelado') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="m15 9-6 6M9 9l6 6" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

const TONE = {
  Procesando: 'bg-brand-yellow/25 text-yellow-800',
  Pagado: 'bg-brand-green/10 text-brand-green',
  Envío: 'bg-brand-carmelita/10 text-brand-carmelita',
  Recogido: 'bg-brand-green/10 text-brand-green',
  Confirmado: 'bg-brand-green/10 text-brand-green',
  Cancelado: 'bg-[#6b2430]/10 text-[#6b2430]',
}

export default function OrderStatusMark({ step }) {
  const tone = TONE[step] || TONE.Procesando
  return (
    <span title={step} className={`grid h-8 w-8 shrink-0 place-items-center self-center rounded-full ${tone}`}>
      <Glyph step={step} />
      <span className="sr-only">{step}</span>
    </span>
  )
}
