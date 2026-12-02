import { useEffect, useRef, useState } from 'react'
import { useSellerPanel } from '../../seller/componentes/sellerPanel.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import { sellerHasFullStoreCustomization } from '../../subscriptions/utils/constants.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import CatalogThemePickerModal from './CatalogThemePickerModal.jsx'
import { updateCatalogTheme } from '../api.js'
import {
  DEFAULT_CATALOG_THEME,
  normalizeCatalogPalette,
  normalizeCatalogTheme,
} from '../utils/constants.js'

export default function SellerCatalogThemePanel({ onClose }) {
  const { profile, refreshProfile, openCatalogPreview } = useSellerPanel()
  const canCustomizeTheme = sellerHasFullStoreCustomization(profile)
  const [catalogTheme, setCatalogTheme] = useState(() => (
    canCustomizeTheme ? normalizeCatalogTheme(profile?.catalog_theme) : DEFAULT_CATALOG_THEME
  ))
  const [catalogPalette, setCatalogPalette] = useState(() => normalizeCatalogPalette(
    profile?.catalog_palette,
    canCustomizeTheme ? normalizeCatalogTheme(profile?.catalog_theme) : DEFAULT_CATALOG_THEME,
  ))
  const [savingTheme, setSavingTheme] = useState(false)
  const [themeError, setThemeError] = useState('')
  const appearanceRef = useRef({ theme: catalogTheme, palette: catalogPalette })
  appearanceRef.current = { theme: catalogTheme, palette: catalogPalette }

  useEffect(() => {
    const theme = canCustomizeTheme
      ? normalizeCatalogTheme(profile?.catalog_theme)
      : DEFAULT_CATALOG_THEME
    setCatalogTheme(theme)
    setCatalogPalette(normalizeCatalogPalette(profile?.catalog_palette, theme))
  }, [canCustomizeTheme, profile?.catalog_theme, profile?.catalog_palette])

  async function saveCatalogAppearance(nextTheme, nextPalette) {
    const normalizedTheme = normalizeCatalogTheme(nextTheme)
    const normalizedPalette = normalizeCatalogPalette(nextPalette, normalizedTheme)
    if (!canCustomizeTheme) {
      setThemeError('La personalización del catálogo está disponible en el plan Premium.')
      return
    }

    setThemeError('')
    setSavingTheme(true)
    try {
      const result = await updateCatalogTheme(getSellerToken(), normalizedTheme, normalizedPalette)
      const savedTheme = normalizeCatalogTheme(result.catalog_theme)
      const savedPalette = normalizeCatalogPalette(result.catalog_palette, savedTheme)
      appearanceRef.current = { theme: savedTheme, palette: savedPalette }
      setCatalogTheme(savedTheme)
      setCatalogPalette(savedPalette)
      await refreshProfile?.()
    } catch (error) {
      setThemeError(getUserFacingMessage(error, 'No se pudo guardar la paleta del catálogo.'))
    } finally {
      setSavingTheme(false)
    }
  }

  async function handleSelectTheme(nextTheme, nextPalette) {
    const theme = normalizeCatalogTheme(nextTheme)
    const palette = normalizeCatalogPalette(nextPalette, theme)
    appearanceRef.current = { theme, palette }
    setCatalogTheme(theme)
    setCatalogPalette(palette)
    await saveCatalogAppearance(theme, palette)
  }

  function handlePaletteChange(slot, patch) {
    setCatalogPalette((current) => {
      const next = { ...current, [slot]: { ...current[slot], ...patch } }
      appearanceRef.current = { theme: catalogTheme, palette: next }
      return next
    })
  }

  function handlePaletteCommit() {
    const { theme, palette } = appearanceRef.current
    void saveCatalogAppearance(theme, palette)
  }

  return (
    <CatalogThemePickerModal
      embedded
      selectedTheme={catalogTheme}
      palette={catalogPalette}
      saving={savingTheme}
      locked={!canCustomizeTheme}
      error={themeError}
      onClose={onClose}
      onPreview={openCatalogPreview}
      onSelectTheme={handleSelectTheme}
      onPaletteChange={handlePaletteChange}
      onPaletteCommit={handlePaletteCommit}
    />
  )
}
