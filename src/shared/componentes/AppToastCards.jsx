import { LOADING_MASCOT } from '../utils/branding.js'
import { resolveMediaUrl } from '../utils/media.js'

export function NoticeToastCard({ item, onClick }) {
  const isError = item?.tone === 'error'
  const isWarning = item?.tone === 'warning'
  const logo = item.senderMascot ? '' : resolveMediaUrl(item.senderLogo)
  const initials = Array.from(String(item.senderName || '').trim()).slice(0, 2).join('').toUpperCase()

  return (
    <div
      role="button"
      tabIndex={0}
      className={`app-toast-banner pointer-events-auto w-full cursor-pointer rounded-[1.35rem] border bg-brand-white/92 px-4 py-3 text-left shadow-[0_16px_40px_rgba(40,48,28,0.16)] backdrop-blur-xl ${
        isError ? 'border-brand-carmelita/25' : isWarning ? 'border-brand-yellow' : 'border-brand-green/15'
      }`}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick?.(event)
        }
      }}
    >
      <span className="flex items-start gap-3">
        {item.senderMascot ? (
          <img src={LOADING_MASCOT.src} alt="" className="h-11 w-11 shrink-0 object-contain" />
        ) : logo ? (
          <img src={logo} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
        ) : initials ? (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-green/10 text-xs font-bold text-brand-green">{initials}</span>
        ) : null}
        <span className="min-w-0 flex-1">
          {item.senderName ? (
            <span className="block text-[0.65rem] font-semibold uppercase tracking-wide text-brand-carmelita/70">{item.senderName}</span>
          ) : null}
          <span
            className={`block font-display text-sm font-bold leading-snug ${
              isError || isWarning ? 'text-brand-carmelita' : 'text-brand-green'
            }`}
          >
            {item.title}
          </span>
          {item.content ? (
            <span className="mt-1 block text-xs leading-relaxed text-brand-carmelita/90">{item.content}</span>
          ) : null}
        </span>
      </span>
    </div>
  )
}

export function AdminToastCard({ item, onClose }) {
  const isSuccess = item?.type === 'success' || item?.tone === 'success'
  return (
    <div
      className={`app-toast-banner flex w-full items-start gap-3 rounded-[1.35rem] border px-4 py-3 text-sm font-medium shadow-[0_16px_40px_rgba(0,0,0,0.28)] backdrop-blur-xl ${
        isSuccess
          ? 'border-brand-green/30 bg-zinc-900/90 text-zinc-100'
          : 'border-brand-carmelita/25 bg-zinc-950/90 text-zinc-200'
      }`}
      role={item?.type === 'error' || item?.tone === 'error' ? 'alert' : 'status'}
    >
      <span className="flex-1 whitespace-pre-wrap">{item.message || item.title}</span>
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 text-zinc-500 hover:text-white"
        aria-label="Cerrar"
      >
        ×
      </button>
    </div>
  )
}
