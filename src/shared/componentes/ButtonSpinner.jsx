const tones = {
  current: 'border-current/35 border-t-current',
  light: 'border-white/40 border-t-white',
  dark: 'border-brand-green/25 border-t-brand-green',
}

export default function ButtonSpinner({ tone = 'current', spaced = true, className = '' }) {
  return (
    <span
      className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 align-middle ${spaced ? 'mr-2' : ''} ${tones[tone] ?? tones.current} ${className}`}
      aria-hidden="true"
      data-button-spinner=""
    />
  )
}
