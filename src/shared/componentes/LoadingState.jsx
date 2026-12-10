import { LOADING_MASCOT } from '../utils/branding.js'

const SIZE_CLASS = {
  xs: 'h-14 w-14 sm:h-10 sm:w-10',
  sm: 'h-24 w-24 sm:h-16 sm:w-16',
  md: 'h-44 w-44 sm:h-32 sm:w-32',
  lg: 'h-52 w-52 sm:h-40 sm:w-40',
}

const SIZE_PX = {
  xs: 56,
  sm: 96,
  md: 176,
  lg: 208,
}

const VARIANT_CLASS = {
  inline: {
    wrap: 'flex flex-col items-center justify-center py-8 text-center',
    message: 'mt-3 text-sm text-brand-carmelita/80',
  },
  panel: {
    wrap: 'flex flex-col items-center justify-center rounded-2xl border border-brand-green/10 bg-brand-white px-4 py-8 text-center',
    message: 'mt-3 text-sm text-brand-carmelita/80',
  },
  compact: {
    wrap: 'flex flex-col items-center py-4 text-center',
    message: 'mt-2 text-xs text-brand-carmelita/80 sm:text-sm',
  },
  admin: {
    wrap: 'flex flex-col items-center py-8 text-center',
    message: 'mt-3 text-sm text-zinc-400',
  },
  fullscreen: {
    wrap: 'relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-brand-white px-6 text-center',
    message: 'mt-4 text-sm font-medium text-brand-carmelita/85',
  },
}

function MascotHalo({ children }) {
  return (
    <span className="relative inline-grid place-items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1.5 rounded-full bg-[conic-gradient(from_0deg,transparent_0_58%,rgb(89_128_44)_82%,rgb(253_251_242)_100%)] opacity-90 motion-safe:animate-spin [mask:radial-gradient(farthest-side,transparent_calc(100%-3px),#000_calc(100%-2.5px))]"
      />
      <span aria-hidden="true" className="pointer-events-none absolute -inset-2 rounded-full bg-brand-green/20 blur-md motion-safe:animate-pulse" />
      <span className="relative animate-levitate">{children}</span>
    </span>
  )
}

export default function LoadingState({
  message = 'Cargando…',
  variant = 'inline',
  size = 'md',
  className = '',
  showMessage = true,
  halo = false,
}) {
  const styles = VARIANT_CLASS[variant] || VARIANT_CLASS.inline
  const sizeKey = SIZE_CLASS[size] ? size : 'md'
  const pixelSize = SIZE_PX[sizeKey] || SIZE_PX.md

  return (
    <div className={`${styles.wrap} ${className}`.trim()} role="status" aria-live="polite">
      {halo ? (
        <MascotHalo>
          <img
            src={LOADING_MASCOT.src}
            alt=""
            width={pixelSize}
            height={pixelSize}
            className={`${SIZE_CLASS[sizeKey]} object-contain`}
            decoding="async"
          />
        </MascotHalo>
      ) : (
        <img
          src={LOADING_MASCOT.src}
          alt=""
          width={pixelSize}
          height={pixelSize}
          className={`${SIZE_CLASS[sizeKey]} animate-levitate object-contain`}
          decoding="async"
        />
      )}
      {showMessage && message ? (
        <p className={styles.message}>{message}</p>
      ) : (
        <span className="sr-only">{message}</span>
      )}
    </div>
  )
}
