import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useState } from 'react'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { fetchSellerQvaPayAccount, saveSellerQvaPayAccount, deleteSellerQvaPayAccount } from '../../auth/api.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import SellerSection from './SellerSection.jsx'
import { sellerBtnDanger, sellerBtnPrimary, sellerHint, sellerInput, sellerLabel } from './sellerStyles.js'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'

export default function SellerQvaPaySettings({ onUpdated, readOnly = false }) {
  const { snapshot, commit } = useSectionSnapshot('seller', 'profile-qvapay')
  const cached = snapshot?.data
  const [username, setUsername] = useState(cached?.username ?? '')
  const [savedUsername, setSavedUsername] = useState(cached?.username ?? '')
  const [verified, setVerified] = useState(Boolean(cached?.verified))
  const [verificationUnavailable, setVerificationUnavailable] = useState(false)
  const [loading, setLoading] = useState(!cached)
  const [saving, setSaving] = useState(false)
  const [savingAction, setSavingAction] = useState('')
  const busyWith = (action) => saving && savingAction === action
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (cached) return undefined
    let active = true
    fetchSellerQvaPayAccount(getSellerToken())
      .then((data) => {
        if (!active) return
        const next = {
          username: data.username || '',
          verified: Boolean(data.verified),
          configured: Boolean(String(data.username || '').trim()),
          dismissed: Boolean(cached?.dismissed),
        }
        setUsername(next.username)
        setSavedUsername(next.username)
        setVerified(next.verified)
        commit(next)
      })
      .catch(() => { if (active) setError('No pudimos cargar tu cuenta QvaPay.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function save(event, skipVerification = false) {
    event?.preventDefault()
    setSavingAction(skipVerification ? 'skip' : 'save')
    setSaving(true); setError(''); setMessage('')
    setVerificationUnavailable(false)
    try {
      const data = await saveSellerQvaPayAccount(getSellerToken(), username.trim(), { skipVerification })
      const next = {
        username: data.username || '',
        verified: Boolean(data.verified),
        configured: Boolean(String(data.username || '').trim()),
        dismissed: Boolean(snapshot?.data?.dismissed),
      }
      setUsername(next.username); setSavedUsername(next.username)
      setVerified(next.verified)
      commit(next)
      setMessage(data.queuedOffline
        ? 'Guardamos el cambio en este dispositivo. Se verificará cuando vuelva la conexión.'
        : data.verified
        ? 'Tu cuenta QvaPay fue verificada y guardada.'
        : 'Guardamos el usuario sin verificar. La verificación falló por un problema temporal de nuestro lado; puedes volver a intentarlo más tarde.')
      onUpdated?.()
    } catch (cause) {
      const serviceUnavailable = cause?.status >= 500 || cause?.code === 'network_error'
      setVerificationUnavailable(serviceUnavailable)
      setError(serviceUnavailable
        ? 'No pudimos verificar el usuario por un problema temporal de nuestro lado.'
        : cause?.message || 'No pudimos verificar esa cuenta QvaPay.')
    } finally { setSaving(false) }
  }

  async function remove() {
    setSavingAction('remove')
    setSaving(true); setError(''); setMessage('')
    try {
      const result = await deleteSellerQvaPayAccount(getSellerToken())
      const next = { username: '', verified: false, configured: false, dismissed: Boolean(snapshot?.data?.dismissed) }
      setUsername(''); setSavedUsername(''); setVerified(false); setVerificationUnavailable(false)
      commit(next)
      setMessage(result?.queuedOffline
        ? 'Guardamos la eliminación en este dispositivo y se enviará cuando vuelva la conexión.'
        : 'Cuenta QvaPay eliminada.')
      onUpdated?.()
    } catch (cause) { setError(cause?.message || 'No pudimos eliminar la cuenta.') }
    finally { setSaving(false) }
  }

  return (
    <SellerSection>
      <form onSubmit={save} className="flex flex-col gap-3">
        <label htmlFor="qvapay-username" className={sellerLabel}>Usuario QvaPay</label>
        <input id="qvapay-username" value={username} onChange={(event) => setUsername(event.target.value)} className={sellerInput} placeholder="Tu usuario de QvaPay" autoComplete="off" disabled={readOnly || loading || saving} />
        <p className={sellerHint}>Verificaremos que el usuario exista antes de habilitarlo. El mismo método estará disponible para todos los planes.</p>
        <FlashNotice message={error} tone="error" onClear={() => setError('')} />
        <FlashNotice message={message} tone="success" onClear={() => setMessage('')} />
        {verificationUnavailable ? (
          <div className="rounded-xl border border-brand-green/15 bg-brand-green/5 p-3">
            <p className="text-sm leading-relaxed text-brand-carmelita">La verificación de QvaPay no está disponible ahora. Puedes guardar el usuario de todas formas; el problema está de nuestro lado.</p>
            <button type="button" aria-busy={busyWith('skip') || undefined} onClick={() => { void save(null, true) }} disabled={readOnly || saving || !username.trim()} className={`${sellerBtnPrimary} mt-3 min-h-11 w-full`}>
              {busyWith('skip') ? <ButtonSpinner /> : null}Guardar de todas formas
            </button>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <button type="submit" aria-busy={busyWith('save') || undefined} disabled={readOnly || loading || saving || !username.trim() || (verified && username.trim().toLowerCase() === savedUsername.toLowerCase())} className={`${sellerBtnPrimary} min-h-12 min-w-0 px-2 text-xs leading-tight sm:text-sm ${savedUsername ? '!w-auto' : 'col-span-2'}`}>
            {busyWith('save') ? <ButtonSpinner /> : null}{busyWith('save') ? 'Verificando…' : savedUsername && username.trim().toLowerCase() === savedUsername.toLowerCase() && !verified ? 'Reintentar verificación' : savedUsername ? 'Actualizar usuario' : 'Verificar y guardar'}
          </button>
          {savedUsername ? <button type="button" aria-busy={busyWith('remove') || undefined} onClick={remove} disabled={readOnly || saving} className={`${sellerBtnDanger} min-h-12 min-w-0 !w-auto px-2 text-xs leading-tight sm:text-sm`}>{busyWith('remove') ? <ButtonSpinner /> : null}Eliminar cuenta</button> : null}
        </div>
      </form>
    </SellerSection>
  )
}
