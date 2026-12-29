import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  encodeShareZoneQuery,
  parseShareZoneSearch,
} from '../../src/buyer/utils/shareZoneQuery.js'

const HAVANA_MUNICIPALITIES = [
  'arroyo-naranjo',
  'boyeros',
  'centro-habana',
  'cerro',
  'cotorro',
  'diez-de-octubre',
  'guanabacoa',
  'la-habana-del-este',
  'la-habana-vieja',
  'la-lisa',
  'marianao',
  'playa',
  'plaza-de-la-revolucion',
  'regla',
  'san-miguel-del-padron',
]

const HAVANA_LOCATIONS = HAVANA_MUNICIPALITIES.map((municipalityId) => ({
  provinceId: 'la-habana',
  municipalityId,
}))

const LEGACY_STORE_SEARCH = [
  'provincia=la-habana',
  'municipio=arroyo-naranjo',
  ...HAVANA_MUNICIPALITIES.slice(1).map((id) => `municipios_adicionales=${id}`),
  ...HAVANA_LOCATIONS.map((location) => `ubicacion=${location.provinceId}%3A${location.municipalityId}`),
].join('&')

test('el enlace compartido usa valores posicionales sin nombres redundantes', () => {
  const query = encodeShareZoneQuery(HAVANA_LOCATIONS)
  assert.equal(query, `la-habana&${HAVANA_MUNICIPALITIES.join('&')}`)
  assert.doesNotMatch(query, /municipios_adicionales|provincia|municipio|ubicacion/)
})

test('el producto compartido conserva el id y trata la zona como posicional', () => {
  const query = encodeShareZoneQuery(HAVANA_LOCATIONS, { producto: 'abc123' })
  assert.equal(query, `producto=abc123&la-habana&${HAVANA_MUNICIPALITIES.join('&')}`)
})

test('lee la zona posicional de una tienda o producto compartido', () => {
  const parsed = parseShareZoneSearch(`?producto=abc123&la-habana&${HAVANA_MUNICIPALITIES.join('&')}`)
  assert.equal(parsed.legacy, false)
  assert.equal(parsed.productId, 'abc123')
  assert.equal(parsed.provinceId, 'la-habana')
  assert.equal(parsed.municipalityId, 'arroyo-naranjo')
  assert.deepEqual(parsed.additionalMunicipalityIds, HAVANA_MUNICIPALITIES.slice(1))
  assert.deepEqual(parsed.locations, HAVANA_LOCATIONS)
})

test('sigue abriendo el enlace legacy con municipios_adicionales y ubicacion', () => {
  const parsed = parseShareZoneSearch(`?${LEGACY_STORE_SEARCH}`)
  assert.equal(parsed.legacy, true)
  assert.equal(parsed.provinceId, 'la-habana')
  assert.equal(parsed.municipalityId, 'arroyo-naranjo')
  assert.deepEqual(parsed.additionalMunicipalityIds, HAVANA_MUNICIPALITIES.slice(1))
  assert.deepEqual(parsed.locations, HAVANA_LOCATIONS)
})

test('la jaba compartida admite zona posicional y el formato legacy', () => {
  const positional = parseShareZoneSearch('?jaba=p1.2&la-habana&playa&plaza-de-la-revolucion')
  assert.equal(positional.jaba, 'p1.2')
  assert.equal(positional.municipalityId, 'playa')
  assert.deepEqual(positional.additionalMunicipalityIds, ['plaza-de-la-revolucion'])

  const legacy = parseShareZoneSearch(
    '?provincia=la-habana&municipio=playa&municipios_adicionales=plaza-de-la-revolucion&jaba=p1.2&ubicacion=la-habana%3Aplaya&ubicacion=la-habana%3Aplaza-de-la-revolucion',
  )
  assert.equal(legacy.legacy, true)
  assert.equal(legacy.jaba, 'p1.2')
  assert.deepEqual(legacy.additionalMunicipalityIds, ['plaza-de-la-revolucion'])
})

test('varias provincias se codifican como pares posicionales', () => {
  const locations = [
    { provinceId: 'la-habana', municipalityId: 'playa' },
    { provinceId: 'mayabeque', municipalityId: 'san-jose-de-las-lajas' },
  ]
  const query = encodeShareZoneQuery(locations, { jaba: 'p1.1' })
  assert.equal(query, 'jaba=p1.1&la-habana:playa&mayabeque:san-jose-de-las-lajas')
  const parsed = parseShareZoneSearch(`?${query}`)
  assert.equal(parsed.provinceId, 'la-habana')
  assert.equal(parsed.municipalityId, 'playa')
  assert.deepEqual(parsed.locations, locations)
})
