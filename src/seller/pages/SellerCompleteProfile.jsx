import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSellerPanel } from '../componentes/sellerPanel.js'
import LocationMapModal from '../componentes/LocationMapModal.jsx'
import SellerBusinessAreaFields, {
  getBusinessAreaFromSelection,
} from '../componentes/SellerBusinessAreaFields.jsx'
import SellerDeliveryZonesEditor from '../componentes/SellerDeliveryZonesEditor.jsx'
import ProfileProgressBar from '../componentes/ProfileProgressBar.jsx'
import SellerLocationPreview from '../componentes/SellerLocationPreview.jsx'
import SellerProfileAvatarUpload from '../componentes/SellerProfileAvatarUpload.jsx'
import SellerSocialLinksEditor from '../componentes/SellerSocialLinksEditor.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import {
  sellerBtnGhost,
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerCharCounter,
  sellerFormActions,
  sellerPageWrap,
  sellerStickyBar,
  sellerTextarea,
} from '../componentes/sellerStyles.js'
import {
  updateSellerProfile,
  uploadSellerProfilePhoto,
} from '../../auth/api.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { IMAGE_UPLOAD_HINT, prepareUploadImage } from '../../shared/utils/imageUpload.js'
import { dedupeDeliveryAreas } from '../../shared/utils/businessArea.js'
import { getSellerToken, updateSellerProfileCache } from '../utils/sellerAuth.js'
import { socialLinksError, socialLinksFromProfile, socialLinksPayload } from '../utils/socialLinks.js'
import { useSellerReadOnly } from '../componentes/sellerReadOnly.js'

const BIO_MAX = 500

function validateCompleteProfileForm({ photoUrl, businessArea, socialLinks }) {
  if (!photoUrl) return 'Sube una foto de perfil para continuar.'
  if (!businessArea) return 'Selecciona la provincia y el municipio de tu negocio.'
  return socialLinksError(socialLinks) || ''
}

function buildCompleteProfilePayload({ biography, socialLinks, deliveryAreas, profile, businessArea, location }) {
  const payload = {
    biography: biography.trim() || null,
    social_links: socialLinksPayload(socialLinks),
    offers_delivery: deliveryAreas.length > 0,
    gestores_enabled: Boolean(profile?.gestores_enabled),
    business_area: businessArea,
    delivery_areas: dedupeDeliveryAreas(deliveryAreas, businessArea),
    clear_business_location: !location,
  }
  if (location) payload.business_location = location
  return payload
}

function OptionalProfileSection({ id, title, description, icon, expanded, onToggle, children }) {
  const contentId = `${id}-content`

  return (
    <section className="border-b border-brand-green/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-3 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/30"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-yellow/20 text-brand-carmelita">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-bold text-brand-carmelita">{title}</span>
          <span className="block text-xs leading-snug text-brand-carmelita/75">{description}</span>
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-green/20 text-brand-green">
          {expanded ? (
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m5 12 5-5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          )}
        </span>
      </button>
      <div id={contentId} hidden={!expanded} className="px-3 pb-4">
        {children}
      </div>
    </section>
  )
}

export default function SellerCompleteProfile() {
  const navigate = useNavigate()
  const { profile, refreshProfile } = useSellerPanel()
  const readOnly = useSellerReadOnly()
  const fileInputRef = useRef(null)

  const [photoUrl, setPhotoUrl] = useState(profile?.profile_photo_url ?? null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [location, setLocation] = useState(profile?.business_location ?? null)
  const [showMap, setShowMap] = useState(false)
  const [biography, setBiography] = useState(profile?.biography ?? '')
  const [socialLinks, setSocialLinks] = useState(() => socialLinksFromProfile(profile))
  const [expandedOptionalSections, setExpandedOptionalSections] = useState({})
  const [businessProvinceId, setBusinessProvinceId] = useState(
    profile?.business_area?.province_id ?? '',
  )
  const [businessMunicipalityId, setBusinessMunicipalityId] = useState(
    profile?.business_area?.municipality_id ?? '',
  )
  const [deliveryAreas, setDeliveryAreas] = useState(profile?.delivery_areas ?? [])
  const [loading, setLoading] = useState(false)
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true })
  const businessArea = getBusinessAreaFromSelection(businessProvinceId, businessMunicipalityId)

  function toggleOptionalSection(section) {
    setExpandedOptionalSections((current) => ({
      ...current,
      [section]: !current[section],
    }))
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const validation = await prepareUploadImage(file)
    if (!validation.ok) {
      showError(validation.message)
      return
    }

    showError('')
    setPhotoUploading(true)
    try {
      const token = getSellerToken()
      const updated = await uploadSellerProfilePhoto(token, validation.file)
      setPhotoUrl(updated.profile_photo_url)
      updateSellerProfileCache(updated)
    } catch (err) {
      showError(getUserFacingMessage(err))
    } finally {
      setPhotoUploading(false)
      event.target.value = ''
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    showError('')

    const validationError = validateCompleteProfileForm({ photoUrl, businessArea, socialLinks })
    if (validationError) {
      showError(validationError)
      return
    }

    setLoading(true)
    try {
      const token = getSellerToken()
      const payload = buildCompleteProfilePayload({
        biography, socialLinks, deliveryAreas, profile, businessArea, location,
      })

      const updated = await updateSellerProfile(token, payload)
      if (!updated?.queuedOffline) await refreshProfile()
      navigate('/tienda', { replace: true })
    } catch (err) {
      showError(getUserFacingMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const submitDisabled = readOnly || loading || photoUploading || !photoUrl || !businessArea

  const submitButton = (
    <button
      aria-busy={loading || undefined} type="submit"
      form="seller-profile-form"
      disabled={submitDisabled}
      className={`${sellerBtnPrimary} min-h-12 text-base`}
    >
      {loading ? <ButtonSpinner /> : null}
      {loading ? 'Guardando…' : 'Entrar a mi tienda'}
    </button>
  )

  return (
    <>
      <section className={sellerPageWrap}>
        <h2 className="font-display text-2xl font-bold leading-tight text-brand-green sm:text-3xl">
          Completa tu tienda
        </h2>
        <div className="mt-4">
          <ProfileProgressBar
            photo={Boolean(photoUrl)}
            location={Boolean(businessProvinceId && businessMunicipalityId)}
          />
        </div>

        <form id="seller-profile-form" onSubmit={handleSubmit} className="mt-6 flex flex-col gap-6" noValidate>
          <fieldset disabled={readOnly} className="contents min-w-0 border-0 p-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handlePhotoChange}
            />

            <section>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita sm:text-sm">
                Obligatorio
              </p>
              <div className="mt-3 flex items-center gap-4">
                <div className="relative shrink-0">
                  <SellerProfileAvatarUpload
                    photoUrl={photoUrl}
                    uploading={photoUploading}
                    onSelectClick={() => fileInputRef.current?.click()}
                    storeName={profile?.store_name}
                    size="hero"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-brand-white bg-brand-green text-brand-white" aria-hidden="true">
                    {photoUrl ? (
                      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                        <path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                        <path d="M2.5 5.5h2l1-1.5h5l1 1.5h2v7h-11z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                        <circle cx="8" cy="8.5" r="2" stroke="currentColor" strokeWidth="1.4" />
                      </svg>
                    )}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-brand-carmelita">
                    Foto de perfil
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-brand-carmelita/75">
                    {IMAGE_UPLOAD_HINT}
                  </p>
                  <button
                    aria-busy={photoUploading || undefined}
                    type="button"
                    disabled={photoUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 inline-flex min-h-10 items-center justify-center rounded-full border border-brand-green/25 bg-brand-white px-5 py-2 text-sm font-semibold text-brand-green transition-colors touch-manipulation hover:bg-brand-green/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25"
                  >
                    {photoUploading ? <ButtonSpinner /> : null}
                    {photoUploading ? 'Subiendo…' : photoUrl ? 'Cambiar foto' : 'Subir foto'}
                  </button>
                </div>
              </div>

              <div className="mt-5">
                <SellerBusinessAreaFields
                  provinceId={businessProvinceId}
                  municipalityId={businessMunicipalityId}
                  onProvinceChange={setBusinessProvinceId}
                  onMunicipalityChange={setBusinessMunicipalityId}
                  municipalityHint=""
                  variant="stacked"
                  provincePlaceholder="Seleccionar provincia"
                />
              </div>
            </section>

            <section>
              <div className="mb-2">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita sm:text-sm">
                  Opcional
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-white">
                <OptionalProfileSection
                  id="profile-location"
                  title="Ubicación en el mapa"
                  description="Marca el punto exacto"
                  expanded={Boolean(expandedOptionalSections.location)}
                  onToggle={() => toggleOptionalSection('location')}
                  icon={
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M16 8.3c0 4.1-6 9.2-6 9.2S4 12.4 4 8.3a6 6 0 1112 0z" stroke="currentColor" strokeWidth="1.7" />
                      <circle cx="10" cy="8" r="2" stroke="currentColor" strokeWidth="1.7" />
                    </svg>
                  }
                >
                  {location ? <SellerLocationPreview location={location} /> : null}
                  <div className={`flex flex-col gap-1.5 ${location ? 'mt-3' : ''}`}>
                    <button type="button" onClick={() => setShowMap(true)} className={sellerBtnSecondary}>
                      {location ? 'Cambiar en mapa' : 'Marcar ubicación'}
                    </button>
                    {location ? (
                      <button type="button" onClick={() => setLocation(null)} className={sellerBtnGhost}>
                        Quitar ubicación
                      </button>
                    ) : null}
                  </div>
                </OptionalProfileSection>

                <OptionalProfileSection
                  id="profile-biography"
                  title="Biografía"
                  description="Describe tu negocio"
                  expanded={Boolean(expandedOptionalSections.biography)}
                  onToggle={() => toggleOptionalSection('biography')}
                  icon={
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M4 5.5h12M4 10h12M4 14.5h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                    </svg>
                  }
                >
                  <textarea
                    value={biography}
                    onChange={(e) => setBiography(e.target.value)}
                    rows={3}
                    maxLength={BIO_MAX}
                    placeholder="¿Qué vendes y qué te hace especial?"
                    className={`${sellerTextarea} min-h-28`}
                    aria-label="Biografía"
                    aria-describedby="profile-biography-counter"
                  />
                  <p id="profile-biography-counter" className={`mt-1.5 ${sellerCharCounter}`}>
                    {biography.length}/{BIO_MAX}
                  </p>
                </OptionalProfileSection>

                <OptionalProfileSection
                  id="profile-social-links"
                  title="Redes sociales"
                  description="Agrega tus enlaces"
                  expanded={Boolean(expandedOptionalSections.socialLinks)}
                  onToggle={() => toggleOptionalSection('socialLinks')}
                  icon={
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M8 12l4-4M6.5 13.5l-1 1a3 3 0 01-4.2-4.2l3-3a3 3 0 014.2 0M13.5 6.5l1-1a3 3 0 014.2 4.2l-3 3a3 3 0 01-4.2 0" transform="translate(1 1)" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  }
                >
                  <SellerSocialLinksEditor links={socialLinks} onChange={setSocialLinks} />
                </OptionalProfileSection>

                <OptionalProfileSection
                  id="profile-delivery-zones"
                  title="Zonas de venta"
                  description="Otros municipios donde entregas"
                  expanded={Boolean(expandedOptionalSections.deliveryZones)}
                  onToggle={() => toggleOptionalSection('deliveryZones')}
                  icon={
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="m2.5 5 5-2 5 2 5-2v12l-5 2-5-2-5 2zM7.5 3v12M12.5 5v12" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    </svg>
                  }
                >
                  <SellerDeliveryZonesEditor
                    zones={deliveryAreas}
                    businessArea={getBusinessAreaFromSelection(
                      businessProvinceId,
                      businessMunicipalityId,
                    )}
                    onChange={setDeliveryAreas}
                    compact
                  />
                </OptionalProfileSection>
              </div>
            </section>

            {readOnly ? null : <div className={`hidden sm:block ${sellerFormActions}`}>{submitButton}</div>}
          </fieldset>
        </form>
      </section>

      {showMap && (
        <LocationMapModal
          initialLocation={location}
          onClose={() => setShowMap(false)}
          onConfirm={(value) => {
            setLocation(value)
            setShowMap(false)
          }}
        />
      )}

      {readOnly ? null : (
        <div className="sm:hidden">
          <div className={sellerStickyBar}>{submitButton}</div>
        </div>
      )}
      {toastNode}
    </>
  )
}
