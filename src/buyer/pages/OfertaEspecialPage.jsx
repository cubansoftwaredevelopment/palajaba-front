import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'

const BACK_ICON =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>'

const SUPPORT_MESSAGE =
  'Hola, vendo por WhatsApp y me interesa el sistema de tienda y gestión (como BanderaExpress). Quiero saber precios.'

export default function OfertaEspecialPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const goBackRef = useRef(() => {})
  const [supportPhone, setSupportPhone] = useState('')
  const [supportBusy, setSupportBusy] = useState(false)

  goBackRef.current = () => {
    if (location.key !== 'default') navigate(-1)
    else navigate('/inicio')
  }

  async function contactSupport(event) {
    event?.preventDefault()
    if (supportBusy) return
    let phone = supportPhone
    if (!phone) {
      setSupportBusy(true)
      try {
        const data = await fetchRenewalContactPhone()
        phone = data?.renewal_contact_phone || ''
        setSupportPhone(phone)
      } catch {
        setSupportBusy(false)
        return
      }
      setSupportBusy(false)
    }
    const url = buildWhatsAppUrl(phone, SUPPORT_MESSAGE)
    if (url) openExternalUrl(url)
  }

  function bindFrame(frame) {
    const doc = frame?.contentDocument
    if (!doc) return
    doc.querySelectorAll('[data-support-link]').forEach((link) => {
      link.onclick = (event) => {
        event.preventDefault()
        contactSupport(event)
      }
    })
    if (doc.getElementById('oferta-back')) return
    const nav = doc.querySelector('.nav')
    const brand = nav?.querySelector('.brand')
    if (!nav || !brand) return
    const group = doc.createElement('div')
    group.style.cssText = 'display:inline-flex;align-items:center;min-width:0;'
    const button = doc.createElement('button')
    button.id = 'oferta-back'
    button.type = 'button'
    button.setAttribute('aria-label', 'Atrás')
    button.innerHTML = BACK_ICON
    button.style.cssText = 'flex:none;width:40px;height:40px;margin-left:-6px;padding:0;border:0;border-radius:999px;background:transparent;color:#5f8236;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;'
    button.onclick = (event) => {
      event.preventDefault()
      goBackRef.current()
    }
    nav.insertBefore(group, brand)
    group.append(button, brand)
  }

  return (
    <iframe
      title="Pa' La Jaba — Tu negocio creció. Toma el control."
      src="/oferta-especial.html?v=tienda-panel"
      onLoad={(event) => bindFrame(event.currentTarget)}
      className="block h-dvh w-full border-0 bg-[#fffaf0]"
    />
  )
}
