import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rejectTransition, type OrderState } from './status.ts'

const base: OrderState = { stage: 'matching', payment: 'awaiting', pendingCount: 1, pricedCount: 9 }

test('этапы идут только вперёд и по порядку', () => {
  assert.equal(rejectTransition({ ...base, stage: 'received', payment: 'not_issued' }, { axis: 'stage', to: 'matching' }), null)
  assert.match(rejectTransition(base, { axis: 'stage', to: 'shipped' })!, /нельзя/)
  assert.match(rejectTransition(base, { axis: 'stage', to: 'received' })!, /нельзя/)
})

test('сборка — только после оплаты', () => {
  assert.match(rejectTransition(base, { axis: 'stage', to: 'assembling' })!, /после оплаты/)
  assert.equal(rejectTransition({ ...base, payment: 'paid' }, { axis: 'stage', to: 'assembling' }), null)
})

test('«предложение готово» — только когда подобрано всё', () => {
  assert.match(rejectTransition(base, { axis: 'stage', to: 'offer' })!, /все позиции/)
  assert.equal(rejectTransition({ ...base, pendingCount: 0 }, { axis: 'stage', to: 'offer' }), null)
})

test('оплата: выставлен → проверка → оплачен, с возвратом при ненайденном платеже', () => {
  assert.equal(rejectTransition(base, { axis: 'payment', to: 'verifying' }), null)
  assert.equal(rejectTransition({ ...base, payment: 'verifying' }, { axis: 'payment', to: 'paid' }), null)
  assert.equal(rejectTransition({ ...base, payment: 'verifying' }, { axis: 'payment', to: 'awaiting' }), null)
  assert.match(rejectTransition(base, { axis: 'payment', to: 'paid' })!, /нельзя/)
})

test('счёт не выставить, пока ничего не подобрано', () => {
  const fresh: OrderState = { stage: 'matching', payment: 'not_issued', pendingCount: 10, pricedCount: 0 }
  assert.match(rejectTransition(fresh, { axis: 'payment', to: 'awaiting' })!, /после подбора/)
})
