import usePendingAction from '../../shared/utils/usePendingAction.js'
import { useCallback, useEffect, useState } from 'react'
import { useBuyerJaba } from '../context/buyerContexts.js'
import { fetchMarketplaceSharedProducts, syncBuyerJaba } from '../api.js'
import { parseSharedJabaItems } from '../utils/buyerShare.js'
import { getJabaItems, clearJaba } from '../utils/buyerJaba.js'
import {
  setAdditionalMunicipalities,
  setBuyerLocation,
} from '../utils/buyerLocation.js'
import { dismissLocationPanel, publishZoneChanged } from '../utils/locationPanel.js'
import {
  consumeSharedJabaFollowup,
  dropSharedJabaIntent,
  onceSharedJabaCommit,
  peekSharedJabaIntent,
  sharedJabaPlaceAreas,
  sharedJabaZoneMatches,
  stashSharedJabaFollowup,
} from '../utils/sharedJabaIntent.js'
import ConfirmModal from '../../shared/componentes/ConfirmModal.jsx'
import { GroupedAreaPowers } from '../../shared/componentes/LocationPower.jsx'

const ZONE_REMOVAL_REASONS = new Set(['out_of_zone', 'store_unavailable'])

function intentKey(intent, emptyCart) {
  return [
    intent.provinceId,
    intent.municipalityId,
    intent.additionalMunicipalityIds.join(','),
    intent.locations.map((location) => `${location.provinceId}:${location.municipalityId}`).join(','),
    intent.jaba,
    emptyCart ? 'empty' : 'keep',
  ].join('|')
}

function placeZone(intent) {
  const placed = setBuyerLocation(
    { id: intent.provinceId },
    { id: intent.municipalityId },
  )
  if (!placed) return false
  setAdditionalMunicipalities(intent.provinceId, intent.additionalMunicipalityIds)
  return true
}

function applySharedFollowup(showNotice, openPanel) {
  const followup = consumeSharedJabaFollowup()
  if (followup.notice) showNotice(followup.notice, 'warning')
  if (followup.open) openPanel()
}

function resolveSharedJabaZone({ intent, cart, applyIntent, setConfirmIntent, isCancelled, fail }) {
  syncBuyerJaba({
    items: cart.map((item) => ({
      product_id: item.id,
      name: item.name || 'Producto',
    })),
    provinceId: intent.provinceId,
    municipalityId: intent.municipalityId,
    additionalMunicipalityIds: intent.additionalMunicipalityIds,
  })
    .then((response) => {
      if (isCancelled()) return
      const blocked = (response?.removed ?? []).some((item) => ZONE_REMOVAL_REASONS.has(item.reason))
      if (blocked) setConfirmIntent(intent)
      else applyIntent(intent, { emptyCart: false, zoneChanges: true }).catch(fail)
    })
    .catch(() => {
      if (isCancelled()) return
      applyIntent(intent, { emptyCart: false, zoneChanges: true }).catch(fail)
    })
}

export default function SharedJabaEntry() {
  const { importSharedProducts, showNotice, openPanel } = useBuyerJaba()
  const [confirmIntent, setConfirmIntent] = useState(null)
  const [pendingAction, runPending] = usePendingAction()

  const applyIntent = useCallback((intent, { emptyCart, zoneChanges }) => (
    onceSharedJabaCommit(intentKey(intent, emptyCart), async () => {
      const data = await fetchMarketplaceSharedProducts({
        provinceId: intent.provinceId,
        municipalityId: intent.municipalityId,
        additionalMunicipalityIds: intent.additionalMunicipalityIds,
        locations: intent.locations,
        items: intent.jaba.split(',').map((item) => item.trim()).filter(Boolean),
      })
      if (!placeZone(intent)) return
      if (emptyCart) clearJaba()
      const quantityById = new Map(parseSharedJabaItems(intent.jaba).map((entry) => [entry.id, entry.quantity]))
      const skipped = [
        ...(data?.unavailable ?? []),
        ...importSharedProducts(
          (data?.products ?? []).map((product) => ({
            product,
            quantity: quantityById.get(product.id) ?? 1,
          })),
        ),
      ]
      const notice = skipped.length ? `No se pudieron agregar: ${skipped.join(', ')}.` : ''
      dropSharedJabaIntent()
      dismissLocationPanel()
      if (zoneChanges) {
        stashSharedJabaFollowup({ open: true, notice })
        publishZoneChanged()
        return
      }
      if (notice) showNotice(notice, 'warning')
      openPanel()
    })
  ), [importSharedProducts, openPanel, showNotice])

  useEffect(() => {
    const intent = peekSharedJabaIntent()
    if (!intent) {
      applySharedFollowup(showNotice, openPanel)
      return undefined
    }

    let cancelled = false
    const cart = getJabaItems()
    const zoneChanges = !sharedJabaZoneMatches(intent)
    const fail = () => {
      if (!cancelled) showNotice('No se pudo abrir lo que te compartieron.', 'warning')
    }

    if (!cart.length || !zoneChanges) {
      placeZone(intent)
      applyIntent(intent, { emptyCart: false, zoneChanges }).catch(fail)
      return () => {
        cancelled = true
      }
    }

    resolveSharedJabaZone({
      intent,
      cart,
      applyIntent,
      setConfirmIntent,
      isCancelled: () => cancelled,
      fail,
    })

    return () => {
      cancelled = true
    }
  }, [applyIntent, openPanel, showNotice])

  if (!confirmIntent) return null

  const placeAreas = sharedJabaPlaceAreas(confirmIntent)

  return (
    <ConfirmModal
      title="La jaba se va a vaciar"
      description={(
        <>
          Tienes productos que no se venden en {placeAreas.length ? <GroupedAreaPowers areas={placeAreas} /> : 'la nueva ubicación'}. Si continúas, la jaba se vacía.
        </>
      )}
      confirmLabel="Continuar"
      cancelLabel="Cancelar"
      loading={Boolean(pendingAction)}
      onConfirm={() => {
        const intent = confirmIntent
        const zoneChanges = !sharedJabaZoneMatches(intent)
        runPending('apply', () => applyIntent(intent, { emptyCart: true, zoneChanges }).catch(() => {
          showNotice('No se pudo abrir lo que te compartieron.', 'warning')
        }).finally(() => setConfirmIntent(null)))
      }}
      onClose={() => {
        if (pendingAction) return
        dropSharedJabaIntent()
        setConfirmIntent(null)
      }}
    />
  )
}
