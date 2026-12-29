import usePendingAction from '../../shared/utils/usePendingAction.js'
import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useState } from 'react'
import ConfirmModal from '../../shared/componentes/ConfirmModal.jsx'
import DarkModeSwitch from '../../shared/componentes/DarkModeSwitch.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import { IMAGE_TOO_LARGE_MESSAGE, prepareUploadImage } from '../../shared/utils/imageUpload.js'
import SellerFilterDropdown from '../../seller/componentes/SellerFilterDropdown.jsx'
import { sellerBtnPrimary, sellerBtnSecondary, sellerInput } from '../../seller/componentes/sellerStyles.js'
import { readSellerDark, SELLER_THEME_EVENT, writeSellerDark } from '../../seller/componentes/sellerTheme.js'
import { addMensajeroVehicle, deleteMensajeroVehicle, updateMensajeroVehicle, uploadMensajeroPhoto } from '../api'
import MensajeroQvaPaySettings from './MensajeroQvaPaySettings.jsx'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { VEHICLE_TYPES, vehicleLabel, vehicleRequiresPlate } from '../utils/constants.js'
import { updateMensajeroProfile } from '../utils/session.js'
import DevicePermissions from '../../shared/componentes/DevicePermissions.jsx'
import { startMensajeroPush } from '../../live/utils.js'

function savedVehiclePhotos(vehicle) {
  const urls = (vehicle.photo_urls || []).filter(Boolean)
  if (urls.length) return urls
  return vehicle.photo_url ? [vehicle.photo_url] : []
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 7h3l2-2h6l2 2h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  )
}

export default function MensajeroProfile({ profile, onChange }) {
  const [vehicleType, setVehicleType] = useState('moto')
  const [plate, setPlate] = useState('')
  const [photos, setPhotos] = useState([])
  const [editing, setEditing] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [photoKey, setPhotoKey] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingAction, runPending] = usePendingAction()
  const { showError, toastNode } = useFormErrorToast()
  const [dark, setDark] = useState(readSellerDark)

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

  function reportImageError(message) {
    if (message === IMAGE_TOO_LARGE_MESSAGE || String(message || '').includes('pesa demasiado')) {
      showError(IMAGE_TOO_LARGE_MESSAGE)
      return
    }
    setError(message)
  }

  async function onPhoto(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    const prepared = await prepareUploadImage(file)
    if (!prepared.ok) {
      reportImageError(prepared.message)
      return
    }
    try {
      const next = await uploadMensajeroPhoto(prepared.file)
      updateMensajeroProfile(next)
      onChange(next)
      setMessage(next?.queuedOffline ? 'Foto guardada. Se enviará al volver la conexión.' : 'Foto actualizada.')
    } catch (err) {
      reportImageError(err.message)
    }
  }

  function vehicleFormBlocked(cleanedPlate) {
    if (!vehicleType) {
      setError('Elige un tipo de vehículo.')
      return true
    }
    if (vehicleRequiresPlate(vehicleType) && !cleanedPlate) {
      setError('Escribe la chapa del vehículo.')
      return true
    }
    if (photos.length < 1) {
      setError('')
      showError('Sube al menos una foto del vehículo.')
      return true
    }
    if (photos.length > 5) {
      setError('Puedes subir hasta 5 fotos del vehículo.')
      return true
    }
    return false
  }

  async function onVehicle(event) {
    event.preventDefault()
    if (saving) return
    setError('')
    setMessage('')
    const cleanedPlate = plate.trim()
    if (vehicleFormBlocked(cleanedPlate)) return
    const wasEditing = Boolean(editing)
    setSaving(true)
    try {
      const payload = {
        vehicleType,
        plate: vehicleRequiresPlate(vehicleType) ? cleanedPlate : '',
        files: photos.filter((item) => item.file).map((item) => item.file),
        keepUrls: photos.filter((item) => item.url).map((item) => item.url),
      }
      const next = editing
        ? await updateMensajeroVehicle(editing.id, payload)
        : await addMensajeroVehicle(payload)
      updateMensajeroProfile(next)
      onChange(next)
      setEditing(null)
      setVehicleType('moto')
      setPlate('')
      clearPhotos()
      setMessage(next?.queuedOffline
        ? 'Vehículo guardado. Se enviará al volver la conexión.'
        : wasEditing ? 'Vehículo actualizado.' : 'Vehículo guardado.')
    } catch (err) {
      reportImageError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function clearPhotos(next = []) {
    setPhotos((current) => {
      current.forEach((item) => {
        if (item.file) URL.revokeObjectURL(item.preview)
      })
      return next
    })
    setPhotoKey((value) => value + 1)
  }

  async function addPhotos(event) {
    const incoming = Array.from(event.target.files || [])
    event.target.value = ''
    if (!incoming.length) return
    const room = 5 - photos.length
    if (room <= 0) {
      setError('Puedes subir hasta 5 fotos del vehículo.')
      return
    }
    if (incoming.length > room) setError('Puedes subir hasta 5 fotos del vehículo.')
    else setError('')
    const added = []
    for (const file of incoming.slice(0, room)) {
      const prepared = await prepareUploadImage(file)
      if (!prepared.ok) {
        reportImageError(prepared.message)
        continue
      }
      added.push({
        id: `${prepared.file.name}-${prepared.file.lastModified}-${Math.random()}`,
        file: prepared.file,
        preview: URL.createObjectURL(prepared.file),
      })
    }
    if (added.length) setPhotos((current) => [...current, ...added].slice(0, 5))
  }

  function removePhoto(id) {
    setPhotos((current) => {
      const item = current.find((photo) => photo.id === id)
      if (item?.file) URL.revokeObjectURL(item.preview)
      return current.filter((photo) => photo.id !== id)
    })
  }

  function startEdit(vehicle) {
    setEditing(vehicle)
    setVehicleType(vehicle.vehicle_type || 'moto')
    setPlate(vehicleRequiresPlate(vehicle.vehicle_type) ? vehicle.plate || '' : '')
    clearPhotos(savedVehiclePhotos(vehicle).map((url) => ({
      id: url,
      url,
      preview: resolveMediaUrl(url),
    })))
    setError('')
    setMessage('')
  }

  function cancelEdit() {
    setEditing(null)
    setVehicleType('moto')
    setPlate('')
    clearPhotos()
  }

  function handleVehicleTypeChange(nextVehicleType) {
    setVehicleType(nextVehicleType)
    if (!vehicleRequiresPlate(nextVehicleType)) setPlate('')
  }

  async function confirmDelete() {
    if (!toDelete || deleting) return
    setError('')
    setDeleting(true)
    try {
      const next = await deleteMensajeroVehicle(toDelete.id)
      updateMensajeroProfile(next)
      onChange(next)
      if (editing?.id === toDelete.id) cancelEdit()
      setToDelete(null)
      setMessage(next?.queuedOffline
        ? 'Vehículo eliminado. El cambio se enviará al volver la conexión.'
        : 'Vehículo eliminado.')
    } catch (err) {
      setToDelete(null)
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {toastNode}
      <div className="flex items-center gap-3">
        <label className="group relative z-10 block h-16 w-16 shrink-0 cursor-pointer" aria-label="Cambiar foto de perfil">
          {profile.profile_photo_url ? <img src={resolveMediaUrl(profile.profile_photo_url)} alt="" className="h-16 w-16 rounded-full object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-full bg-brand-green/10 font-display text-xl font-bold text-brand-carmelita">{profile.first_name?.[0]}</span>}
          <span className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full border-2 border-brand-white bg-brand-green text-white">
            {pendingAction === 'avatar' ? <ButtonSpinner tone="light" spaced={false} /> : <CameraIcon />}
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={Boolean(pendingAction)} onChange={(event) => runPending('avatar', () => onPhoto(event))} />
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <p className="min-w-0 flex-1 font-display text-2xl font-bold leading-tight text-brand-carmelita">{[profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.username}</p>
          <DarkModeSwitch on={dark} onToggle={toggleDark} />
        </div>
      </div>
      <form className="rounded-2xl border border-brand-green/12 bg-brand-white p-3" onSubmit={onVehicle} aria-busy={saving}>
        <fieldset disabled={saving} className="space-y-2 border-0 p-0 disabled:opacity-70">
        <SellerFilterDropdown
          label="Vehículo"
          placeholder="Tipo de vehículo"
          options={VEHICLE_TYPES.map((item) => ({ value: item.id, label: item.label }))}
          value={vehicleType}
          onChange={handleVehicleTypeChange}
        />
        {vehicleRequiresPlate(vehicleType) ? (
          <div>
            <p className="text-xs font-semibold text-brand-green">Chapa</p>
            <p className="mt-0.5 text-xs text-brand-carmelita/70">Obligatoria.</p>
            <input
              className={`${sellerInput} mt-2`}
              name="plate"
              placeholder="Chapa"
              required
              aria-required="true"
              value={plate}
              onChange={(event) => setPlate(event.target.value)}
            />
          </div>
        ) : null}
        <div>
          <p className="text-xs font-semibold text-brand-green">Fotos del vehículo</p>
          <p className="mt-0.5 text-xs text-brand-carmelita/70">Obligatorio. De 1 a 5 fotos.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {photos.map((photo) => (
              <div key={photo.id} className="relative h-16 w-16">
                <img src={photo.preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                <button type="button" aria-label="Quitar foto" onClick={() => removePhoto(photo.id)} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-brand-green text-xs font-bold text-white">×</button>
              </div>
            ))}
            {photos.length < 5 ? (
              <label className="grid h-16 w-16 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-brand-green/30 text-brand-green" aria-label="Agregar fotos del vehículo">
                {pendingAction === 'photos' ? <ButtonSpinner spaced={false} /> : <CameraIcon />}
                <input key={photoKey} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={Boolean(pendingAction)} onChange={(event) => runPending('photos', () => addPhotos(event))} />
              </label>
            ) : null}
          </div>
        </div>
        <div className="flex gap-2">
          <button className={sellerBtnPrimary} type="submit" disabled={saving} aria-disabled={saving} aria-busy={saving || undefined}>
            {saving ? (
              <span className="inline-flex items-center gap-2">
                <ButtonSpinner tone="light" spaced={false} />
                Subiendo…
              </span>
            ) : editing ? 'Guardar' : 'Agregar vehículo'}
          </button>
          {editing ? <button className={sellerBtnSecondary} type="button" onClick={cancelEdit}>Cancelar</button> : null}
        </div>
        <ul className="space-y-2 text-sm text-brand-carmelita">
          {(profile.vehicles || []).map((vehicle) => (
            <li key={vehicle.id} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                {savedVehiclePhotos(vehicle)[0] ? <img src={resolveMediaUrl(savedVehiclePhotos(vehicle)[0])} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : null}
                <span className="min-w-0 truncate">{vehicleLabel(vehicle.vehicle_type)} · {vehicle.plate || 'sin matrícula'}</span>
              </span>
              <span className="flex shrink-0 gap-1">
                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl text-brand-green touch-manipulation active:bg-brand-green/10" aria-label={`Editar ${vehicleLabel(vehicle.vehicle_type)}`} onClick={() => startEdit(vehicle)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                </button>
                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl text-brand-carmelita/70 touch-manipulation active:bg-brand-carmelita/10" aria-label={`Eliminar ${vehicleLabel(vehicle.vehicle_type)}`} onClick={() => setToDelete(vehicle)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></svg>
                </button>
              </span>
            </li>
          ))}
        </ul>
        </fieldset>
        {saving ? <p role="status" className="mt-2 text-sm font-semibold text-brand-carmelita">Subiendo el vehículo…</p> : null}
      </form>
      {toDelete ? (
        <ConfirmModal
          title={`¿Eliminar ${vehicleLabel(toDelete.vehicle_type)}?`}
          description="Deja de estar disponible para las próximas rutas."
          confirmLabel="Sí, eliminar"
          loading={deleting}
          confirmVariant="tertiary"
          onClose={() => { if (!deleting) setToDelete(null) }}
          onConfirm={confirmDelete}
        />
      ) : null}
      <MensajeroQvaPaySettings profile={profile} onChange={onChange} />
      <div className="rounded-2xl border border-brand-green/12 bg-brand-white p-3">
        <DevicePermissions onNotificationGranted={() => startMensajeroPush()} />
      </div>
      <FlashNotice message={message} tone="success" onClear={() => setMessage('')} />
      <FlashNotice message={error} tone="error" onClear={() => setError('')} />
    </div>
  )
}
