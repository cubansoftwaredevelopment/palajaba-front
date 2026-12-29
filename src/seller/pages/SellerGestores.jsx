import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSellerPanel } from '../componentes/sellerPanel.js'
import { openPlanPanel, pluginCap } from '../../subscriptions/utils/planPluginGate.js'
import ConfirmModal from '../../shared/componentes/ConfirmModal.jsx'
import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'
import SellerPageHeader from '../componentes/SellerPageHeader.jsx'
import SellerSuccessAlert from '../componentes/SellerSuccessAlert.jsx'
import Checkbox from '../../shared/componentes/Checkbox.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { formatPrice } from '../../shared/utils/money.js'
import { featurePlanTier, getSellerPlan } from '../../subscriptions/utils/constants.js'
import {
  createSellerGestor,
  deleteSellerGestor,
  fetchSellerGestorCatalogAccess,
  fetchSellerGestorCheckoutPhones,
  fetchSellerGestorNetworkProducts,
  fetchSellerGestores,
  updateSellerGestorCatalogAccess,
  updateSellerGestorCheckoutPhones,
} from '../../seller/api.js'
import {
  canAddGestor,
  formatGestorUsage,
  maxGestoresForPlan,
} from '../../gestor/utils/gestorPlanLimits.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useRegisterSectionRefresh } from '../../session/useSectionRefresh'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { useSellerReadOnly } from '../componentes/sellerReadOnly.js'
import {
  areAllProductsSelected,
  buildCatalogAccessPayload,
  buildCheckoutPhonesPayload,
  catalogAccessDirty,
  checkoutPhonesDirty,
  deriveSelectionFromAccess,
  gestorEligibleForCheckoutPhone,
  gestorSetupStatus,
  isGestorActive,
  selectAllProductIds,
  toggleGestorCheckoutId,
  toggleProductId,
  validateCheckoutPhonesSelection,
  validateGestorUsername,
} from '../utils/sellerGestores.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { gestorLoginPath } from '../../gestor/utils/gestorAuth.js'
import { getDevBrowserOrigin, getPublicSiteOrigin, resolveStoreSlug } from '../utils/storeShare.js'
import {
  sellerAlertError,
  sellerBtnPrimary,
  sellerBtnPrimaryCompact,
  sellerBtnSecondary,
  sellerChoice,
  sellerHint,
  sellerInput,
  sellerPageWrap,
  sellerSection,
  sellerSectionGap,
} from '../componentes/sellerStyles.js'

const DeleteIcon = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
)

function setupStorageKey(profile) {
  return `palajaba-gestor-setup:${profile?.store_slug || profile?.store_name || 'store'}`
}

function readSetupStep(profile, gestorCount) {
  if (gestorCount === 0) return 'step1'
  try {
    if (sessionStorage.getItem(setupStorageKey(profile)) === 'step2') return 'step2'
  } catch {
    /* el navegador puede bloquear sessionStorage */
  }
  return 'done'
}

function writeSetupStep(profile, step) {
  try {
    const key = setupStorageKey(profile)
    if (step === 'step2') sessionStorage.setItem(key, 'step2')
    else sessionStorage.removeItem(key)
  } catch {
    /* el navegador puede bloquear sessionStorage */
  }
}

function checkoutIdsFromResponse(checkoutPhones) {
  return Array.isArray(checkoutPhones?.gestor_ids) ? checkoutPhones.gestor_ids.map(String) : []
}

function applyLoadedGestores(result, profile, setters) {
  const { list, access, networkProducts, checkoutPhones } = result
  const derived = deriveSelectionFromAccess(access, networkProducts)
  const ids = checkoutIdsFromResponse(checkoutPhones)
  const includeStore = checkoutPhones?.include_store_phone !== false
  setters.setGestores(list)
  setters.setProducts(networkProducts)
  setters.setSavedAccess(access)
  setters.setAccessMode(derived.mode)
  setters.setSelectedIds(derived.selectedIds)
  setters.setSavedCheckoutIds(ids)
  setters.setCheckoutIds(ids)
  setters.setSavedIncludeStorePhone(includeStore)
  setters.setIncludeStorePhone(includeStore)
  const nextSetup = list.length === 0 ? 'step1' : readSetupStep(profile, list.length)
  setters.setFirstSetup((current) => (current === 'step2' ? 'step2' : nextSetup))
  if (nextSetup === 'step2') {
    setters.setSetupUsername((current) => current || list[0]?.username || '')
  }
  setters.commit({
    list,
    products: networkProducts,
    access,
    checkoutIds: ids,
    includeStore,
  })
}

function resetGestoresAfterLoadError(setters) {
  setters.setGestores([])
  setters.setProducts([])
  setters.setSavedCheckoutIds([])
  setters.setCheckoutIds([])
  setters.setSavedIncludeStorePhone(true)
  setters.setIncludeStorePhone(true)
  setters.setError(getUserFacingMessage(setters.err, 'No pudimos cargar tus gestores. Inténtalo de nuevo.'))
}

function applyFinishedSetupAccess(updatedAccess, networkProducts, setters) {
  setters.setSavedAccess(updatedAccess)
  setters.setProducts(networkProducts)
  const derived = deriveSelectionFromAccess(updatedAccess, networkProducts)
  setters.setAccessMode(derived.mode)
  setters.setSelectedIds(derived.selectedIds)
}

function applyFinishedSetupPhones(updatedPhones, setters) {
  const ids = checkoutIdsFromResponse(updatedPhones)
  const includeStore = updatedPhones?.include_store_phone !== false
  setters.setSavedCheckoutIds(ids)
  setters.setCheckoutIds(ids)
  setters.setSavedIncludeStorePhone(includeStore)
  setters.setIncludeStorePhone(includeStore)
}

function finishedSetupMessage(queuedOffline, setupUsername) {
  if (queuedOffline) {
    return 'La red y los teléfonos se guardaron en este dispositivo. Se enviarán cuando vuelva la conexión.'
  }
  if (setupUsername) return `Gestor «${setupUsername}» creado. La red y el teléfono ya están listos.`
  return 'La red y el teléfono ya están listos.'
}

function SetupStepBar({ step }) {
  const items = [
    { id: 1, label: 'Gestor' },
    { id: 2, label: 'Red y teléfono' },
  ]
  return (
    <ol className="flex gap-2" aria-label="Pasos para crear el primer gestor">
      {items.map((item) => {
        const current = step === item.id
        const done = step > item.id
        return (
          <li
            key={item.id}
            className={`flex min-w-0 flex-1 items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold ${
              current
                ? 'border-brand-green/30 bg-brand-green/10 text-brand-green'
                : done
                  ? 'border-brand-green/15 bg-brand-white text-brand-green'
                  : 'border-brand-green/10 bg-brand-white text-brand-carmelita/60'
            }`}
            aria-current={current ? 'step' : undefined}
          >
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${current || done ? 'bg-brand-green text-brand-white' : 'bg-brand-green/10 text-brand-carmelita/70'}`}>
              {done ? '✓' : item.id}
            </span>
            <span className="truncate">{item.label}</span>
          </li>
        )
      })}
    </ol>
  )
}

const PeopleIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

export default function SellerGestores() {
  const readOnly = useSellerReadOnly()
  const { profile } = useSellerPanel()
  const navigate = useNavigate()
  const storeSlug = resolveStoreSlug(profile)
  const loginUrl = storeSlug
    ? `${getDevBrowserOrigin() || getPublicSiteOrigin()}${gestorLoginPath(storeSlug)}`
    : ''
  const { snapshot, commit, skipInitialRef } = useSectionSnapshot('seller', 'gestores')
  const cached = snapshot?.data
  const restoredAccess = cached
    ? deriveSelectionFromAccess(cached.access, cached.products)
    : { mode: 'selected', selectedIds: [] }
  const [gestores, setGestores] = useState(cached?.list ?? [])
  const [products, setProducts] = useState(cached?.products ?? [])
  const [savedAccess, setSavedAccess] = useState(cached?.access ?? null)
  const [accessMode, setAccessMode] = useState(restoredAccess.mode)
  const [selectedIds, setSelectedIds] = useState(restoredAccess.selectedIds)
  const [loading, setLoading] = useState(!cached)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const [newUsername, setNewUsername] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [firstSetup, setFirstSetup] = useState(() => {
    if (!cached) return null
    return readSetupStep(profile, (cached.list ?? []).length)
  })
  useDeviceBackHandler({
    active: firstSetup === 'step2',
    onBack: () => {
      writeSetupStep(profile, 'step1')
      setFirstSetup('step1')
    },
  })
  const [setupUsername, setSetupUsername] = useState('')
  const [savingSetup, setSavingSetup] = useState(false)
  const [setupError, setSetupError] = useState('')

  const [gestorToDelete, setGestorToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [savingAccess, setSavingAccess] = useState(false)
  const [accessError, setAccessError] = useState('')

  const [savedCheckoutIds, setSavedCheckoutIds] = useState(cached?.checkoutIds ?? [])
  const [checkoutIds, setCheckoutIds] = useState(cached?.checkoutIds ?? [])
  const [savedIncludeStorePhone, setSavedIncludeStorePhone] = useState(cached?.includeStore ?? true)
  const [includeStorePhone, setIncludeStorePhone] = useState(cached?.includeStore ?? true)
  const [savingCheckoutPhones, setSavingCheckoutPhones] = useState(false)
  const [checkoutPhonesError, setCheckoutPhonesError] = useState('')
  const [copiedLoginUrl, setCopiedLoginUrl] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading((current) => current && !cached)
    setError('')
    const setters = {
      setGestores, setProducts, setSavedAccess, setAccessMode, setSelectedIds,
      setSavedCheckoutIds, setCheckoutIds, setSavedIncludeStorePhone, setIncludeStorePhone,
      setFirstSetup, setSetupUsername, setError, commit,
    }
    try {
      const token = getSellerToken()
      const [list, access, networkProducts, checkoutPhones] = await Promise.all([
        fetchSellerGestores(token),
        fetchSellerGestorCatalogAccess(token),
        fetchSellerGestorNetworkProducts(token),
        fetchSellerGestorCheckoutPhones(token),
      ])
      applyLoadedGestores({ list, access, networkProducts, checkoutPhones }, profile, setters)
    } catch (err) {
      resetGestoresAfterLoadError({ ...setters, err })
    } finally {
      setLoading(false)
    }
  }, [commit, profile])

  useEffect(() => {
    if (skipInitialRef.current) return
    loadAll()
  }, [loadAll])

  useEffect(() => {
    const remap = (event) => {
      const { from, to } = event.detail || {}
      if (!from || !to) return
      setGestores((current) => current.map((item) => item.id === from ? { ...item, id: to, queuedOffline: false } : item))
      setCheckoutIds((current) => current.map((id) => id === from ? to : id))
      setSavedCheckoutIds((current) => current.map((id) => id === from ? to : id))
      setGestorToDelete((current) => current?.id === from ? { ...current, id: to } : current)
    }
    const onWriteSynced = (event) => {
      if (String(event.detail?.path || '').startsWith('/api/auth/me/gestores')) void loadAll()
    }
    window.addEventListener('pala-jaba:offline-id-remapped', remap)
    window.addEventListener('pala-jaba:queued-write-sent', onWriteSynced)
    return () => {
      window.removeEventListener('pala-jaba:offline-id-remapped', remap)
      window.removeEventListener('pala-jaba:queued-write-sent', onWriteSynced)
    }
  }, [loadAll])

  useRegisterSectionRefresh(() => runSectionRefresh('seller', 'gestores', () => loadAll()))

  useEffect(() => {
    if (loading || error) return
    commit({
      list: gestores,
      products,
      access: savedAccess,
      checkoutIds: savedCheckoutIds,
      includeStore: savedIncludeStorePhone,
    })
  }, [loading, error, gestores, products, savedAccess, savedCheckoutIds, savedIncludeStorePhone, commit])

  const draftAccess = useMemo(
    () => buildCatalogAccessPayload(accessMode, selectedIds),
    [accessMode, selectedIds],
  )

  const accessIsDirty = useMemo(
    () => catalogAccessDirty(savedAccess, draftAccess),
    [savedAccess, draftAccess],
  )

  const checkoutPhonesIsDirty = useMemo(
    () =>
      checkoutPhonesDirty(
        { gestor_ids: savedCheckoutIds, include_store_phone: savedIncludeStorePhone },
        { gestor_ids: checkoutIds, include_store_phone: includeStorePhone },
      ),
    [savedCheckoutIds, checkoutIds, savedIncludeStorePhone, includeStorePhone],
  )

  const eligibleCheckoutGestores = useMemo(
    () => gestores.filter(gestorEligibleForCheckoutPhone),
    [gestores],
  )

  const allSelected = areAllProductsSelected(products, selectedIds)

  const planTier = featurePlanTier(profile)
  const planName = getSellerPlan(profile).name
  const gestorCap = pluginCap(profile, 'gestores')
  const gestorLimit = gestorCap == null ? maxGestoresForPlan(planTier) : gestorCap
  const activeGestorCount = gestores.filter(isGestorActive).length
  const atGestorLimit = gestorCap == null ? !canAddGestor(planTier, activeGestorCount) : activeGestorCount >= gestorCap
  const gestorUsageLabel = formatGestorUsage(planTier, activeGestorCount)
  const showFirstSetup = firstSetup === 'step1' || firstSetup === 'step2'

  async function handleCreate(e) {
    e.preventDefault()
    setCreateError('')
    if (atGestorLimit) {
      openPlanPanel(navigate, gestorLimit
        ? `Ya alcanzaste el máximo de ${gestorLimit} gestores de tu plan.`
        : undefined)
      return
    }
    const validated = validateGestorUsername(newUsername)
    if (!validated.ok) {
      setCreateError(validated.message)
      return
    }

    setCreating(true)
    try {
      const token = getSellerToken()
      const created = await createSellerGestor(token, validated.username)
      const isFirst = gestores.length === 0
      setGestores((prev) => [...prev, created].sort((a, b) => a.username.localeCompare(b.username)))
      setNewUsername('')
      if (isFirst) {
        writeSetupStep(profile, 'step2')
        setSetupUsername(created.username)
        setSetupError('')
        setFirstSetup('step2')
        setSuccessMessage('')
      } else {
        setSuccessMessage(created?.queuedOffline
          ? `Gestor «${created.username}» guardado en este dispositivo. Se creará cuando vuelva la conexión.`
          : `Gestor «${created.username}» creado. Comparte su enlace cuando esté listo.`)
      }
    } catch (err) {
      setCreateError(getUserFacingMessage(err, 'No pudimos crear el gestor. Inténtalo de nuevo.'))
    } finally {
      setCreating(false)
    }
  }

  async function handleConfirmDelete() {
    if (!gestorToDelete) return
    setDeleting(true)
    try {
      const token = getSellerToken()
      const result = await deleteSellerGestor(token, gestorToDelete.id)
      const deletedId = String(gestorToDelete.id)
      const remaining = gestores.filter((g) => g.id !== gestorToDelete.id)
      setGestores(remaining)
      if (remaining.length === 0) {
        writeSetupStep(profile, 'step1')
        setSetupUsername('')
        setFirstSetup('step1')
      }
      setCheckoutIds((prev) => prev.filter((id) => id !== deletedId))
      setSavedCheckoutIds((prev) => prev.filter((id) => id !== deletedId))
      setSuccessMessage(result?.queuedOffline
        ? `La eliminación de «${gestorToDelete.username}» se enviará cuando vuelva la conexión.`
        : `Gestor «${gestorToDelete.username}» eliminado.`)
      setGestorToDelete(null)
    } catch (err) {
      setError(getUserFacingMessage(err, 'No pudimos eliminar el gestor. Inténtalo de nuevo.'))
      setGestorToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  function handleToggleCheckoutPhone(gestorId) {
    setCheckoutPhonesError('')
    setCheckoutIds((prev) => toggleGestorCheckoutId(prev, gestorId))
  }

  function handleToggleStorePhone() {
    setCheckoutPhonesError('')
    setIncludeStorePhone((prev) => !prev)
  }

  async function handleSaveCheckoutPhones() {
    setCheckoutPhonesError('')
    const validation = validateCheckoutPhonesSelection(checkoutIds, includeStorePhone)
    if (!validation.ok) {
      setCheckoutPhonesError(validation.message)
      return
    }
    setSavingCheckoutPhones(true)
    try {
      const token = getSellerToken()
      const payload = buildCheckoutPhonesPayload(checkoutIds, includeStorePhone)
      const updated = await updateSellerGestorCheckoutPhones(token, payload)
      const ids = Array.isArray(updated?.gestor_ids) ? updated.gestor_ids.map(String) : []
      const includeStore = updated?.include_store_phone !== false
      setSavedCheckoutIds(ids)
      setCheckoutIds(ids)
      setSavedIncludeStorePhone(includeStore)
      setIncludeStorePhone(includeStore)
      setSuccessMessage(updated?.queuedOffline
        ? 'Teléfonos guardados en este dispositivo. Se enviarán cuando vuelva la conexión.'
        : 'Teléfonos de venta actualizados.')
    } catch (err) {
      setCheckoutPhonesError(
        getUserFacingMessage(err, 'No pudimos guardar los teléfonos. Inténtalo de nuevo.'),
      )
    } finally {
      setSavingCheckoutPhones(false)
    }
  }

  function handleModeChange(mode) {
    setAccessError('')
    setAccessMode(mode)
    if (mode === 'all') {
      setSelectedIds(selectAllProductIds(products))
    }
  }

  function handleToggleProduct(productId) {
    setAccessError('')
    setAccessMode('selected')
    setSelectedIds((prev) => toggleProductId(prev, productId))
  }

  function handleSelectAll() {
    setAccessError('')
    if (allSelected && accessMode === 'selected') {
      setSelectedIds([])
      return
    }
    setAccessMode('all')
    setSelectedIds(selectAllProductIds(products))
  }

  async function handleSaveAccess() {
    setAccessError('')
    setSavingAccess(true)
    try {
      const token = getSellerToken()
      const payload = buildCatalogAccessPayload(accessMode, selectedIds)
      const updated = await updateSellerGestorCatalogAccess(token, payload)
      setSavedAccess(updated)
      const networkProducts = updated?.queuedOffline
        ? products
        : await fetchSellerGestorNetworkProducts(token)
      setProducts(networkProducts)
      const derived = deriveSelectionFromAccess(updated, networkProducts)
      setAccessMode(derived.mode)
      setSelectedIds(derived.selectedIds)
      setSuccessMessage(updated?.queuedOffline
        ? 'Cambios guardados en este dispositivo. Se enviarán cuando vuelva la conexión.'
        : 'Productos de la red actualizados.')
    } catch (err) {
      setAccessError(getUserFacingMessage(err, 'No pudimos guardar la selección. Inténtalo de nuevo.'))
    } finally {
      setSavingAccess(false)
    }
  }

  async function handleFinishSetup() {
    setSetupError('')
    const validation = validateCheckoutPhonesSelection(checkoutIds, includeStorePhone)
    if (!validation.ok) {
      setSetupError(validation.message)
      return
    }
    setSavingSetup(true)
    try {
      const token = getSellerToken()
      const accessPayload = buildCatalogAccessPayload(accessMode, selectedIds)
      const updatedAccess = await updateSellerGestorCatalogAccess(token, accessPayload)
      const networkProducts = updatedAccess?.queuedOffline
        ? products
        : await fetchSellerGestorNetworkProducts(token)
      applyFinishedSetupAccess(updatedAccess, networkProducts, {
        setSavedAccess, setProducts, setAccessMode, setSelectedIds,
      })
      const updatedPhones = await updateSellerGestorCheckoutPhones(
        token,
        buildCheckoutPhonesPayload(checkoutIds, includeStorePhone),
      )
      applyFinishedSetupPhones(updatedPhones, {
        setSavedCheckoutIds, setCheckoutIds, setSavedIncludeStorePhone, setIncludeStorePhone,
      })
      writeSetupStep(profile, 'done')
      setFirstSetup('done')
      const queuedOffline = updatedAccess?.queuedOffline || updatedPhones?.queuedOffline
      setSuccessMessage(finishedSetupMessage(queuedOffline, setupUsername))
    } catch (err) {
      setSetupError(getUserFacingMessage(err, 'No pudimos guardar la red. Inténtalo de nuevo.'))
    } finally {
      setSavingSetup(false)
    }
  }

  async function handleCopyLoginUrl() {
    if (!loginUrl) return
    try {
      await navigator.clipboard.writeText(loginUrl)
      setCopiedLoginUrl(true)
      window.setTimeout(() => setCopiedLoginUrl(false), 2000)
    } catch {
      setSuccessMessage(`Enlace de acceso: ${loginUrl}`)
    }
  }

  if (loading) {
    return (
      <section className={`${sellerPageWrap}`}>
        <LoadingState label="Cargando gestores…" />
      </section>
    )
  }

  if (error && gestores.length === 0 && products.length === 0 && !savedAccess) {
    return (
      <section className={`${sellerPageWrap} ${sellerSectionGap}`}>
        <SellerPageHeader
          eyebrow="Tu red"
          title="Gestores"
          subtitle="Administra quién puede revender tus productos."
        />
        <StatePanel
          variant="seller"
          title="No se pudo cargar"
          message={error}
          serviceError
          onRetry={loadAll}
        />
      </section>
    )
  }

  return (
    <section className={`${sellerPageWrap} ${sellerSectionGap}`}>
      <SellerPageHeader
        eyebrow="Tu red"
        subtitle="Crea usuarios para tu red de venta y elige qué productos pueden ofrecer."
      />

      <SellerSuccessAlert message={successMessage} onDismiss={() => setSuccessMessage('')} />

      {showFirstSetup ? (
        <div className={sellerSection}>
          <SetupStepBar step={firstSetup === 'step2' ? 2 : 1} />
          <p className={`mt-3 ${sellerHint}`}>
            {firstSetup === 'step2'
              ? `Gestor @${setupUsername || 'nuevo'} creado. Elige los productos de la red y el número de teléfono.`
              : 'Primero crea el gestor. Después eliges qué puede vender y qué teléfono verán los clientes.'}
          </p>
        </div>
      ) : null}

      {error ? (
        <p className={sellerAlertError} role="alert">
          {error}
        </p>
      ) : null}

      {showFirstSetup ? null : (
      <div className={sellerSection}>
        <h3 className="font-display text-base font-bold text-brand-green sm:text-lg">
          Acceso de tus gestores
        </h3>
        <p className={`mt-1 ${sellerHint}`}>
          Comparte este enlace para que entren a su cuenta (primer ingreso o login).
        </p>
        {loginUrl ? (
          <div className="mt-4 rounded-2xl border border-brand-green/12 bg-brand-green/[0.04] px-3.5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-carmelita/80">
              URL de acceso
            </p>
            <p className="mt-1.5 break-all font-display text-sm font-bold text-brand-green">
              {loginUrl}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyLoginUrl}
                className={`${sellerBtnSecondary} !w-auto sm:min-w-[9rem]`}
              >
                {copiedLoginUrl ? 'Copiado' : 'Copiar enlace'}
              </button>
            </div>
          </div>
        ) : (
          <p className={`mt-4 ${sellerHint}`}>
            No pudimos generar el enlace. Verifica que tu tienda tenga nombre en el perfil.
          </p>
        )}
      </div>
      )}

      {firstSetup === 'step2' ? null : (
      <div className={sellerSection}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold text-brand-green sm:text-lg">Tus gestores</h3>
          <p className="text-xs font-semibold text-brand-carmelita/85">{gestorUsageLabel}</p>
        </div>
        <p className={`mt-1 ${sellerHint}`}>
          Solo necesitas el usuario. Ellos completan contraseña y teléfono en su primer ingreso.
          {gestorLimit == null
            ? ' Tu plan Premium permite gestores ilimitados.'
            : ` El plan ${planName} permite hasta ${gestorLimit}.`}
        </p>

        {atGestorLimit ? (
          <p className={`mt-4 ${sellerAlertError}`} role="status">
            Alcanzaste el máximo de {gestorLimit} gestores del plan {planName}. Pasa a Premium para
            gestores ilimitados.
          </p>
        ) : null}

        <form onSubmit={handleCreate} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <label htmlFor="gestor-username" className="sr-only">
              Usuario del gestor
            </label>
            <input
              id="gestor-username"
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={32}
              placeholder="usuario_gestor"
              value={newUsername}
              onChange={(e) => {
                setCreateError('')
                setNewUsername(e.target.value)
              }}
              className={sellerInput}
              disabled={readOnly || creating}
            />
            {createError ? (
              <p className="mt-1.5 text-xs text-brand-carmelita" role="alert">
                {createError}
              </p>
            ) : (
              <p className={`mt-1.5 ${sellerHint}`}>Letras minúsculas, números, _ y - (2–32 caracteres).</p>
            )}
          </div>
          <button
            aria-busy={creating || undefined} type="submit"
            disabled={readOnly || creating || !newUsername.trim()}
            className={sellerBtnPrimaryCompact}
          >
            {creating ? <ButtonSpinner /> : null}
            {creating ? 'Creando…' : firstSetup === 'step1' ? 'Continuar' : 'Agregar'}
          </button>
        </form>

        {gestores.length === 0 ? (
          <div className="mt-5 flex flex-col items-center py-4 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-yellow/20 text-brand-green">
              {PeopleIcon}
            </div>
            <p className="text-sm font-semibold text-brand-green">Aún no tienes gestores</p>
            <p className={`mt-1 max-w-xs ${sellerHint}`}>
              Agrega el primero con un usuario. Después podrás compartir su enlace de catálogo.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-brand-green/8" aria-label="Lista de gestores">
            {gestores.map((gestor) => {
              const status = gestorSetupStatus(gestor)
              return (
                <li key={gestor.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-brand-green">@{gestor.username}</p>
                    <p className={`mt-0.5 ${sellerHint}`}>
                      {status.label}
                      {gestor.phone ? ` · ${gestor.phone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGestorToDelete(gestor)}
                    disabled={readOnly}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-brand-carmelita/70 transition-colors touch-manipulation active:bg-brand-carmelita/10 active:text-brand-carmelita disabled:opacity-40"
                    aria-label={`Eliminar gestor ${gestor.username}`}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
                      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                      <path d="M10 11v6M14 11v6" />
                    </svg>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      )}

      {firstSetup === 'step1' ? null : (
      <div className={sellerSection}>
        <h3 className="font-display text-base font-bold text-brand-green sm:text-lg">
          {firstSetup === 'step2' ? 'Número de teléfono' : 'Teléfonos para ventas de la tienda'}
        </h3>
        <p className={`mt-1 ${sellerHint}`}>
          Elige qué números aparecen cuando alguien compra en tu catálogo. Puedes ocultar el del
          negocio y dejar solo gestores. El pedido siempre se guarda en tu negocio.
        </p>

        <ul className="mt-4 space-y-1" aria-label="Teléfonos para ventas">
          <li>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 transition-colors touch-manipulation active:bg-brand-green/5">
              <Checkbox checked={includeStorePhone} disabled={readOnly} onChange={handleToggleStorePhone} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-brand-green">
                  Número del negocio
                </span>
                <span className={`block ${sellerHint}`}>
                  {profile?.phone ? profile.phone : 'Tu teléfono de perfil'}
                </span>
              </span>
            </label>
          </li>
          {eligibleCheckoutGestores.map((gestor) => {
            const checked = checkoutIds.includes(String(gestor.id))
            return (
              <li key={gestor.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 transition-colors touch-manipulation active:bg-brand-green/5">
                  <Checkbox checked={checked} disabled={readOnly} onChange={() => handleToggleCheckoutPhone(gestor.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-brand-green">
                      @{gestor.username}
                    </span>
                    <span className={`block ${sellerHint}`}>{gestor.phone}</span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>

        {eligibleCheckoutGestores.length === 0 ? (
          <p className={`mt-3 ${sellerHint}`}>
            Cuando un gestor complete su registro con teléfono, podrás habilitarlo aquí.
          </p>
        ) : null}

        {checkoutPhonesError ? (
          <p className={`mt-3 ${sellerAlertError}`} role="alert">
            {checkoutPhonesError}
          </p>
        ) : null}

        {firstSetup === 'step2' ? null : (
        <div className="mt-4">
          <button
            aria-busy={savingCheckoutPhones || undefined}
            type="button"
            onClick={handleSaveCheckoutPhones}
            disabled={readOnly || !checkoutPhonesIsDirty || savingCheckoutPhones}
            className={sellerBtnPrimary}
          >
            {savingCheckoutPhones ? <ButtonSpinner /> : null}
            {savingCheckoutPhones ? 'Guardando…' : 'Guardar teléfonos de venta'}
          </button>
        </div>
        )}
      </div>
      )}

      {firstSetup === 'step1' ? null : (
      <div className={sellerSection}>
        <h3 className="font-display text-base font-bold text-brand-green sm:text-lg">
          Productos para la red
        </h3>
        <p className={`mt-1 ${sellerHint}`}>
          Define qué productos de tu catálogo pueden elegir tus gestores.
        </p>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Modo de acceso">
          <button
            type="button"
            className={sellerChoice(accessMode === 'all')}
            disabled={readOnly}
            onClick={() => handleModeChange('all')}
          >
            Todos
          </button>
          <button
            type="button"
            className={sellerChoice(accessMode === 'selected')}
            disabled={readOnly}
            onClick={() => handleModeChange('selected')}
          >
            Solo seleccionados
          </button>
        </div>

        {products.length === 0 ? (
          <p className={`mt-4 ${sellerHint}`}>
            Todavía no tienes productos en el catálogo. Créalos en Catálogo para habilitarlos aquí.
          </p>
        ) : (
          <>
            {accessMode === 'selected' ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className={sellerHint}>
                  {selectedIds.length} de {products.length} seleccionados
                </p>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={readOnly}
                  className="text-xs font-semibold text-brand-green touch-manipulation active:text-brand-green/80 disabled:opacity-40"
                >
                  {allSelected ? 'Quitar todos' : 'Seleccionar todos'}
                </button>
              </div>
            ) : (
              <p className={`mt-3 ${sellerHint}`}>Toda tu red puede ofrecer cualquier producto de tu catálogo.</p>
            )}

            <ul className="mt-3 max-h-[22rem] space-y-1 overflow-y-auto overscroll-y-contain pr-0.5" aria-label="Productos del catálogo">
              {products.map((product) => {
                const checked = accessMode === 'all' || selectedIds.includes(String(product.product_id))
                const disabled = accessMode === 'all'
                return (
                  <li key={product.product_id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 transition-colors touch-manipulation ${
                        disabled ? 'opacity-80' : 'active:bg-brand-green/5'
                      }`}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={disabled || readOnly}
                        onChange={() => handleToggleProduct(product.product_id)}
                      />
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-green/8 text-brand-carmelita/50">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
                            <rect x="3" y="3" width="18" height="18" rx="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <path d="m21 15-5-5L5 21" />
                          </svg>
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-brand-green">{product.name}</span>
                        <span className={`block ${sellerHint}`}>
                          {formatPrice(product.base_price, product.base_currency)}
                          {!product.is_available ? ' · No disponible' : ''}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {accessError ? (
          <p className={`mt-3 ${sellerAlertError}`} role="alert">
            {accessError}
          </p>
        ) : null}

        {firstSetup === 'step2' ? (
          <div className="mt-4">
            {setupError ? (
              <p className={`mb-3 ${sellerAlertError}`} role="alert">
                {setupError}
              </p>
            ) : null}
            <button
              aria-busy={savingSetup || undefined}
              type="button"
              onClick={handleFinishSetup}
              disabled={readOnly || savingSetup}
              className={sellerBtnPrimary}
            >
              {savingSetup ? <ButtonSpinner /> : null}
              {savingSetup ? 'Guardando…' : 'Terminar'}
            </button>
          </div>
        ) : (
        <div className="mt-4">
          <button
            aria-busy={savingAccess || undefined}
            type="button"
            onClick={handleSaveAccess}
            disabled={readOnly || !accessIsDirty || savingAccess || products.length === 0}
            className={sellerBtnPrimary}
          >
            {savingAccess ? <ButtonSpinner /> : null}
            {savingAccess ? 'Guardando…' : 'Guardar productos de la red'}
          </button>
        </div>
        )}
      </div>
      )}

      {gestorToDelete ? (
        <ConfirmModal
          title={`¿Eliminar a @${gestorToDelete.username}?`}
          confirmLabel={deleting ? 'Eliminando…' : 'Sí, eliminar'}
          loading={deleting}
          cancelLabel="Cancelar"
          confirmVariant="tertiary"
          icon={DeleteIcon}
          onClose={() => {
            if (!deleting) setGestorToDelete(null)
          }}
          onConfirm={() => {
            if (!deleting) handleConfirmDelete()
          }}
        />
      ) : null}
    </section>
  )
}
