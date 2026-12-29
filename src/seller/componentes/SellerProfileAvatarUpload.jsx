import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { sellerBtnSecondary, sellerFocusRing } from './sellerStyles.js'

const sizes = {
  compact: {
    wrap: 'h-16 w-16',
    text: 'text-[0.6rem]',
    ring: 'border border-brand-green/15',
  },
  account: {
    wrap: 'h-14 w-14 sm:h-16 sm:w-16',
    text: 'text-[0.65rem]',
    ring: 'border-2 border-brand-green/12 shadow-[0_2px_10px_rgba(89,128,44,0.12)]',
  },
  hero: {
    wrap: 'h-24 w-24 sm:h-28 sm:w-28',
    text: 'text-xs',
    ring: 'border-[3px] border-brand-white shadow-[0_4px_20px_rgba(89,128,44,0.2)]',
  },
}

export default function SellerProfileAvatarUpload({
  photoUrl,
  uploading,
  onSelectClick,
  onViewClick,
  size = 'compact',
  storeName,
}) {
  const previewSrc = resolveMediaUrl(photoUrl)
  const config = sizes[size] ?? sizes.compact
  const initials = storeName?.trim().slice(0, 2).toUpperCase() || '?'

  const avatarButton = (
    <button
      type="button"
      disabled={uploading}
      aria-busy={(uploading && size !== 'compact') || undefined}
      onClick={previewSrc && onViewClick ? onViewClick : onSelectClick}
      className={`group relative shrink-0 overflow-hidden rounded-full bg-brand-yellow/12 ${config.wrap} ${config.ring} ${sellerFocusRing}`}
      aria-label={previewSrc ? (onViewClick ? 'Ver foto de perfil' : 'Cambiar foto de perfil') : 'Subir foto de perfil'}
    >
      {previewSrc ? (
        <img src={previewSrc} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className={`flex h-full w-full items-center justify-center font-display font-bold text-brand-carmelita/70 ${config.text}`}>
          {initials}
        </span>
      )}
      {size !== 'account' && (
        <span className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-brand-green/55 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="pb-2 text-[0.6rem] font-semibold text-brand-white sm:text-xs">
            Editar
          </span>
        </span>
      )}
      {uploading && size !== 'compact' ? (
        <span className="absolute inset-0 flex items-center justify-center bg-brand-green/55">
          <ButtonSpinner tone="light" spaced={false} />
        </span>
      ) : null}
    </button>
  )

  return (
    <div className="flex shrink-0 flex-col items-center gap-1.5">
      {avatarButton}

      {size === 'compact' && (
        <button
          aria-busy={uploading || undefined}
          type="button"
          disabled={uploading}
          onClick={onSelectClick}
          className={sellerBtnSecondary}
        >
          {uploading ? <ButtonSpinner /> : null}
          {uploading ? 'Subiendo...' : previewSrc ? 'Cambiar foto' : 'Subir foto'}
        </button>
      )}

      {size !== 'compact' && uploading ? (
        <p role="status" className="text-center text-xs font-semibold text-brand-carmelita/80">
          Subiendo...
        </p>
      ) : null}
    </div>
  )
}
