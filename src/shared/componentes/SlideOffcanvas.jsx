import SectionRefreshMascot from './SectionRefreshMascot.jsx'
import { usePullToRefresh } from './usePullToRefresh.js'
import { useDeviceBackHandler } from './useDeviceBackToHome.js'
import { sellerFocusRing } from '../../seller/componentes/sellerStyles.js'

export default function SlideOffcanvas({
  title,
  onBack,
  showBack = true,
  leaving = false,
  blockWhileLeaving = false,
  onExited,
  refreshing = false,
  onRefresh,
  fill = false,
  contentClassName = '',
  children,
}) {
  const pull = fill || (leaving && blockWhileLeaving) || !onRefresh ? null : onRefresh
  const { handlers } = usePullToRefresh(pull)
  useDeviceBackHandler({
    active: !leaving,
    onBack: () => onBack?.(),
  })
  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col bg-brand-white shadow-[-16px_0_40px_rgba(89,128,44,0.14)] ${
        leaving
          ? `${blockWhileLeaving ? 'pointer-events-none ' : ''}motion-safe:animate-seller-offcanvas-out`
          : 'motion-safe:animate-seller-offcanvas-in'
      }`}
      role="dialog"
      aria-modal={leaving ? undefined : true}
      aria-hidden={leaving || undefined}
      aria-label={title}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.animationName !== 'seller-offcanvas-out') return
        onExited?.()
      }}
    >
      <header className="z-20 flex shrink-0 items-center gap-2 border-b border-brand-green/8 bg-brand-white/95 px-3 pt-[max(0.75rem,var(--safe-top))] pb-3 backdrop-blur-md">
        {showBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Atrás"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-brand-green touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        ) : null}
        <h1 className="font-display text-lg font-bold text-brand-green">{title}</h1>
      </header>
      <div
        className={fill ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : 'relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain'}
        {...(pull ? handlers : {})}
      >
        <SectionRefreshMascot active={refreshing} />
        {fill || !contentClassName ? children : <div className={contentClassName}>{children}</div>}
        {fill ? null : <div className="h-[max(1rem,var(--safe-bottom))] shrink-0" aria-hidden="true" />}
      </div>
    </div>
  )
}
