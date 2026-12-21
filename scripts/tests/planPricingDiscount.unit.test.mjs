import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getPlanPeriodDiscountPercent } from '../../src/subscriptions/utils/constants.js'

test('el descuento del periodo se calcula desde los precios configurados', () => {
  const prices = {
    standard: {
      monthly: { amount: 100, currency: 'USD' },
      quarterly: { amount: 250, currency: 'USD' },
      yearly: { amount: 900, currency: 'USD' },
    },
  }

  assert.equal(getPlanPeriodDiscountPercent('standard', 'quarterly', undefined, prices), 17)
  assert.equal(getPlanPeriodDiscountPercent('standard', 'yearly', undefined, prices), 25)
  assert.equal(getPlanPeriodDiscountPercent('standard', 'monthly', undefined, prices), null)
})

test('no muestra descuento si el periodo no ahorra o el precio mensual es cero', () => {
  const prices = {
    standard: {
      monthly: { amount: 100, currency: 'USD' },
      quarterly: { amount: 300, currency: 'USD' },
      yearly: { amount: 1300, currency: 'USD' },
    },
    pro: {
      monthly: { amount: 0, currency: 'USD' },
      quarterly: { amount: 0, currency: 'USD' },
      yearly: { amount: 0, currency: 'USD' },
    },
  }

  assert.equal(getPlanPeriodDiscountPercent('standard', 'quarterly', undefined, prices), null)
  assert.equal(getPlanPeriodDiscountPercent('standard', 'yearly', undefined, prices), null)
  assert.equal(getPlanPeriodDiscountPercent('pro', 'yearly', undefined, prices), null)
})
