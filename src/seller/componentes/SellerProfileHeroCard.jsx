import { useEffect, useId, useState } from 'react'
import { canUpgradePlan, getSellerPlan } from '../../subscriptions/utils/constants.js'
import { fixedCounterLabels, fixedCounterMap, includedUnlimitedPluginIds, PLAN_PLUGINS, pluginSelectionLabels, unlimitedPluginLabel } from '../../subscriptions/utils/planPlugins.js'
import { parseApiDateTime } from '../../shared/utils/dates.js'
import { getProfileHubSubtitle } from '../utils/sellerProfileHub.js'
import { sellerFocusRing } from './sellerStyles.js'
import DarkModeSwitch from '../../shared/componentes/DarkModeSwitch.jsx'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'
import { readSellerDark, SELLER_THEME_EVENT, writeSellerDark } from './sellerTheme.js'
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
    <div className="mt-2">
      <p className={`text-[0.65rem] font-semibold uppercase tracking-wide ${waiting ? 'text-amber-800' : 'text-brand-green/80'}`}>
        {title}
      </p>
      <ul className="mt-1 space-y-0.5 text-xs text-brand-carmelita/90">
        {labels.map((label) => <li key={label}>{label}</li>)}
      </ul>
    </div>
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
  const [dark, setDark] = useState(readSellerDark)
  const [planDetailsOpen, setPlanDetailsOpen] = useState(false)
  const planDetailsId = useId()

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  function toggleDark() {
    const next = !dark
    writeSellerDark(next)
    setDark(next)
  }
  const showUpgrade = canUpgradePlan(profile) && typeof onUpgradeClick === 'function'
  const planName = getSellerPlan(profile)?.name || 'Básico'
  const unlimitedIds = profile?.plan_tier === 'custom' ? [] : includedUnlimitedPluginIds(profile)
  const fixedTotals = profile?.plan_tier === 'custom' ? {} : fixedCounterMap(profile)
  const unlimitedLabels = PLAN_PLUGINS
    .filter((plugin) => unlimitedIds.includes(plugin.id))
    .map((plugin) => unlimitedPluginLabel(plugin.label, planName))
  const pluginLabels = profile?.plan_tier === 'custom'
    ? currentPlanLabels(profile)
    : [...unlimitedLabels, ...fixedCounterLabels(profile, planName), ...addonLabels(profile, [...unlimitedIds, ...Object.keys(fixedTotals)])]
  const pendingSelection = { ...(profile?.pending_plan_upgrade?.plan_plugins || {}) }
  for (const id of unlimitedIds) delete pendingSelection[id]
  for (const id of Object.keys(fixedTotals)) {
    const extra = Number(pendingSelection[id]) || 0
    if (extra > 0) pendingSelection[id] = fixedTotals[id] + extra
  }
  const pendingUpgrade = profile?.pending_plan_upgrade?.payment_method === 'cup'
    ? pluginSelectionLabels(pendingSelection).map((label) => {
      const match = PLAN_PLUGINS.find((plugin) => label === plugin.label || label.startsWith(`${plugin.label} ×`))
      if (!match || !fixedTotals[match.id]) return label
      return `${label} · Plan ${planName}`
    })
    : []

  return (
    <div className="relative z-10 overflow-hidden rounded-2xl border border-brand-green/10 bg-brand-white shadow-[0_8px_28px_rgba(89,128,44,0.12)]">
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <SellerProfileAvatarUpload
            photoUrl={photoUrl}
            uploading={photoUploading}
            onSelectClick={onPhotoClick}
            onViewClick={photoUrl ? () => setPhotoOpen(true) : undefined}
            size="account"
            storeName={profile.store_name}
          />

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 flex-1 truncate font-display text-lg font-bold text-brand-green sm:text-xl">
                {profile.store_name}
              </h3>
              <DarkModeSwitch on={dark} onToggle={toggleDark} />
            </div>
            <p className="mt-0.5 truncate text-xs text-brand-carmelita/80 sm:text-sm">{subtitle}</p>
          </div>

          <button
            type="button"
            onClick={handleEdit}
            disabled={photoUploading}
            aria-label="Editar foto de perfil"
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-green/15 bg-brand-green/[0.04] text-brand-green touch-manipulation active:bg-brand-yellow/15 disabled:opacity-60 ${sellerFocusRing}`}
          >
            <EditPencilIcon />
          </button>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={planDetailsOpen}
        aria-controls={planDetailsId}
        onClick={() => setPlanDetailsOpen((open) => !open)}
        className={`flex min-h-[5.5rem] w-full items-center gap-3 border-t border-brand-green/10 px-4 py-3.5 text-left transition-colors hover:bg-brand-green/[0.025] touch-manipulation sm:px-5 ${sellerFocusRing}`}
      >
        <span className="inline-flex shrink-0 items-center rounded-full bg-brand-yellow px-3.5 py-1.5 font-display text-sm font-bold text-brand-carmelita sm:text-base">
          {planName}
        </span>
        <span className="min-w-0 flex-1">
          {endsLabel ? (
            <span className="block truncate text-sm font-medium text-brand-carmelita sm:text-base">
              {endsLabel}
            </span>
          ) : null}
          <span className="mt-0.5 block text-sm leading-snug text-brand-carmelita/85 sm:text-base">
            {planDetailsOpen ? 'Ocultar detalles de tu plan' : 'Ver lo que incluye tu plan'}
          </span>
        </span>
        <svg
          width="20"
          height="20"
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

      {planDetailsOpen ? (
        <div id={planDetailsId} className="border-t border-brand-green/10 px-4 pb-4 pt-1 sm:px-5">
          {pluginLabels.length ? (
            <FeatureList title="Incluye tu plan" labels={pluginLabels} />
          ) : (
            <p className="mt-2 text-sm text-brand-carmelita/80">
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
      ) : null}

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
