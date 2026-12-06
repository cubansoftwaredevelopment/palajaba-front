import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../src')
const source = (path) => readFileSync(join(root, path), 'utf8')

test('las zonas de entrega se pueden agregar, editar y quitar desde el editor', () => {
  const editor = source('seller/componentes/SellerDeliveryZonesEditor.jsx')

  assert.match(editor, /onClick=\{\(\) => handleEditZone\(zone\)\}/)
  assert.match(editor, /aria-label=\{`Editar \$\{formatAreaLabel\(zone\)\}`\}/)
  assert.match(editor, /onClick=\{\(\) => handleRemoveZone\(zone\)\}/)
  assert.match(editor, /Guardar zona/)
  assert.match(editor, /Cancelar edición/)
  assert.match(editor, /Solo puedes tener hasta \$\{MAX_DELIVERY_AREAS\} zonas de venta/)
})

test('guardar el perfil en offline encola la actualización y conserva las zonas localmente', () => {
  const api = source('auth/api.js')
  const profilePage = source('seller/pages/SellerProfile.jsx')
  const completeProfilePage = source('seller/pages/SellerCompleteProfile.jsx')

  assert.match(api, /export async function updateSellerProfile\(token, payload\)[\s\S]*?queueOffline:\s*true/)
  assert.match(api, /if \(!result\?\.queuedOffline\) return result[\s\S]*?saveSellerProfileOffline\(token, optimistic\)/)
  assert.match(api, /await rememberRead\('\/api\/auth\/me', next/)
  assert.match(profilePage, /delivery_areas:\s*dedupeDeliveryAreas\(deliveryAreas, businessArea\)/)
  assert.match(profilePage, /Se enviarán cuando vuelva la conexión/)
  assert.match(completeProfilePage, /delivery_areas:\s*dedupeDeliveryAreas\(deliveryAreas, businessArea\)/)
})
