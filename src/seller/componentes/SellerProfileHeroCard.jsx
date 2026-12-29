import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { canUpgradePlan, getSellerPlan } from '../../subscriptions/utils/constants.js'
import { fixedCounterLabels, fixedCounterMap, includedUnlimitedPluginIds, PLAN_PLUGINS, pluginSelectionLabels, unlimitedPluginLabel } from '../../subscriptions/utils/planPlugins.js'
import { parseApiDateTime } from '../../shared/utils/dates.js'
import { getProfileHubSubtitle } from '../utils/sellerProfileHub.js'
import { sellerFocusRing } from './sellerStyles.js'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'
import SellerProfileAvatarUpload from './SellerProfileAvatarUpload.jsx'

function currentPlanLabels(profile) {
  const merged = {}
  for (const [key, value] of Object.entries(profile?.plan_plugins || {})) {
    const qty = Number(value) || 0
    if (qty > 0) merged[key] = qty
  }
  const expires = profile?.plugin_addons_expires_at ? new Date(profile.plugin_addons_expires_at) : null
  const addonsLive = !expires || (!Number.isNaN(expires.getTime()) && expires > new Date())
  if (addonsLive) {
    for (const [key, value] of Object.entries(profile?.plugin_addons || {})) {
      const qty = Number(value) || 0
      if (qty > 0) merged[key] = (merged[key] || 0) + qty
    }
  }
  return pluginSelectionLabels(merged)
}

function addonLabels(profile, skipIds = []) {
  const expires = profile?.plugin_addons_expires_at ? new Date(profile.plugin_addons_expires_at) : null
  const addonsLive = !expires || (!Number.isNaN(expires.getTime()) && expires > new Date())
  if (!addonsLive) return []
  const skip = new Set(skipIds)
  const selected = {}
  for (const [key, value] of Object.entries(profile?.plugin_addons || {})) {
    if (skip.has(key)) continue
    const qty = Number(value) || 0
    if (qty > 0) selected[key] = qty
  }
  return pluginSelectionLabels(selected)
}

function FeatureList({ title, labels, waiting = false }) {
  return (
    <section className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <p className={`text-[0.65rem] font-bold uppercase tracking-wide ${waiting ? 'text-amber-800' : 'text-brand-green/80'}`}>
          {title}
        </p>
        <span className={`text-[0.65rem] font-semibold tabular-nums ${waiting ? 'text-amber-800' : 'text-brand-green'}`}>
          {labels.length}
        </span>
      </div>
      <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {labels.map((label) => (
          <li
            key={label}
            className={`flex min-h-10 min-w-0 items-center gap-2 py-1.5 text-xs ${
              waiting ? 'text-amber-900' : 'text-brand-carmelita'
            }`}
          >
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${waiting ? 'bg-amber-100 text-amber-800' : 'bg-brand-green/10 text-brand-green'}`}>
              {waiting ? (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 2.5v1M8 12.5v1M3.5 8h1m7 0h1M4.8 4.8l.7.7m5 5 .7.7m0-6.4-.7.7m-5 5-.7.7M8 5.5v3l2 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span className="min-w-0 leading-snug">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EditPencilIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  )
}

export default function SellerProfileHeroCard({
  profile,
  photoUrl,
  photoUploading,
  onPhotoClick,
  onEditClick,
  onUpgradeClick,
}) {
  const subtitle = getProfileHubSubtitle(profile)
  const endsAt = parseApiDateTime(profile?.subscription_ends_at)
  const endsLabel = endsAt
    ? `Vence el ${endsAt.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}`
    : ''
  const handleEdit = onEditClick ?? onPhotoClick
  const [photoOpen, setPhotoOpen] = useState(false)
  const [planDetailsOpen, setPlanDetailsOpen] = useState(false)
  const planDetailsId = useId()
  const reducedMotion = useReducedMotion()

  const showUpgrade = canUpgradePlan(profile) && typeof onUpgradeClick === 'function'
  const planName = getSellerPlan(profile)?.name || 'Básico'
  const unlimitedIds = profile?.plan_tier === 'custom' ? [] : includedUnlimitedPluginIds(profile)
  const fixedTotals = profile?.plan_tier === 'custom' ? {} : fixedCounterMap(profile)
  const unlimitedLabels = PLAN_PLUGINS
    .filter((plugin) => unlimitedIds.includes(plugin.id))
    .map((plugin) => unlimitedPluginLabel(plugin.label))
  const pluginLabels = profile?.plan_tier === 'custom'
    ? currentPlanLabels(profile)
    : [...unlimitedLabels, ...fixedCounterLabels(profile), ...addonLabels(profile, [...unlimitedIds, ...Object.keys(fixedTotals)])]
  const pendingSelection = { ...(profile?.pending_plan_upgrade?.plan_plugins || {}) }
  for (const id of unlimitedIds) delete pendingSelection[id]
  for (const id of Object.keys(fixedTotals)) {
    const extra = Number(pendingSelection[id]) || 0
    if (extra > 0) pendingSelection[id] = fixedTotals[id] + extra
  }
  const pendingUpgrade = profile?.pending_plan_upgrade?.payment_method === 'cup'
    ? pluginSelectionLabels(pendingSelection)
    : []

  return (
    <div className="relative z-10 overflow-hidden rounded-2xl border border-brand-green/10 bg-brand-white shadow-[0_8px_28px_rgba(89,128,44,0.12)]">
      <div className="p-3 sm:p-4">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <SellerProfileAvatarUpload
              photoUrl={photoUrl}
              uploading={photoUploading}
              onSelectClick={onPhotoClick}
              onViewClick={photoUrl ? () => setPhotoOpen(true) : undefined}
              size="account"
              storeName={profile.store_name}
            />
            <button
              aria-busy={photoUploading || undefined}
              type="button"
              onClick={handleEdit}
              disabled={photoUploading}
              aria-label="Editar foto de perfil"
              className={`absolute -bottom-1 -right-1 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-brand-white bg-brand-green text-brand-white shadow-sm touch-manipulation active:bg-brand-green/85 disabled:opacity-60 ${sellerFocusRing}`}
            >{photoUploading ? <ButtonSpinner spaced={false} /> : (<>
              <EditPencilIcon />
            </>)}</button>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 flex-1 truncate font-display text-lg font-bold text-brand-green sm:text-xl">
                {profile.store_name}
              </h3>
            </div>
            <p className="mt-0.5 truncate text-xs text-brand-carmelita/80 sm:text-sm">{subtitle}</p>
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={planDetailsOpen}
        aria-controls={planDetailsId}
        onClick={() => setPlanDetailsOpen((open) => !open)}
        className={`flex min-h-[4.25rem] w-full items-center gap-3 border-t border-brand-green/10 px-3 py-2.5 text-left transition-colors hover:bg-brand-green/[0.025] touch-manipulation sm:px-4 ${sellerFocusRing}`}
      >
        <span className="inline-flex shrink-0 items-center rounded-full bg-brand-yellow px-3 py-1 font-display text-xs font-bold text-brand-carmelita sm:px-3.5 sm:text-sm">
          {planName}
        </span>
        <span className="min-w-0 flex-1">
          {endsLabel ? (
            <span className="block truncate text-[0.8rem] font-medium leading-snug text-brand-carmelita sm:text-sm">
              {endsLabel}
            </span>
          ) : null}
          <span className="mt-0.5 block text-xs leading-snug text-brand-carmelita/85 sm:text-sm">
            {planDetailsOpen ? 'Ocultar detalles de tu plan' : 'Ver lo que incluye tu plan'}
          </span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className={`shrink-0 text-brand-carmelita/60 transition-transform duration-200 ${planDetailsOpen ? 'rotate-90' : ''}`}
        >
          <path
            fillRule="evenodd"
            d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      <AnimatePresence initial={false}>
        {planDetailsOpen ? (
          <motion.div
            id={planDetailsId}
            key="plan-details"
            initial={reducedMotion ? false : { height: 0, opacity: 0, y: -10 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0, y: -10 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.24, ease: 'easeOut' }}
            className="overflow-hidden border-t border-brand-green/10"
          >
            <div className="px-3 pb-3 pt-0.5 sm:px-4">
              {pluginLabels.length ? (
                <FeatureList title="Incluye tu plan" labels={pluginLabels} />
              ) : (
                <p className="mt-3 text-sm text-brand-carmelita/80">
                  Tu plan no incluye plugins adicionales.
                </p>
              )}
              {pendingUpgrade.length ? (
                <FeatureList title="Mejoras por confirmar" labels={pendingUpgrade} waiting />
              ) : null}
              {showUpgrade ? (
                <button
                  type="button"
                  onClick={onUpgradeClick}
                  className={`mt-3 inline-flex min-h-9 items-center rounded-full bg-brand-green px-4 py-2 text-sm font-semibold text-brand-white touch-manipulation active:scale-[0.98] ${sellerFocusRing}`}
                >
                  Mejorar plan
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {photoOpen && photoUrl ? (
        <PhotoLightbox
          images={[{ id: 'profile', image_url: photoUrl }]}
          index={0}
          onIndex={() => {}}
          onClose={() => setPhotoOpen(false)}
          label="Foto de perfil"
        />
      ) : null}
    </div>
  )
}
