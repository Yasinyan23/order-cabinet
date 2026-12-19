// Интеграционные тесты API на настоящем PostgreSQL. Без DATABASE_URL пропускаются.
// Каждый прогон работает в своей временной схеме и удаляет её в конце.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import type pg from 'pg'
import { buildApp } from './app.ts'
import { createPool, migrate } from './db.ts'
import { seedDemo } from './seed.ts'

const url = process.env.DATABASE_URL
const schema = `test_${process.pid}`
const TOKEN = 'test-token-853933'
const ADMIN = 'test-admin-key'

describe('API заявки', { skip: !url && 'DATABASE_URL не задан' }, () => {
  let root: pg.Pool
  let pool: pg.Pool
  let app: FastifyInstance

  before(async () => {
    root = createPool(url!)
    await root.query(`CREATE SCHEMA ${schema}`)
    pool = createPool(url!, schema)
    await migrate(pool)
    await seedDemo(pool, {
      orderPath: new URL('../../src/order.json', import.meta.url),
      invoicePath: new URL('../../public/invoice-demo.pdf', import.meta.url),
      token: TOKEN,
    })
    app = buildApp({ pool, adminKey: ADMIN })
  })

  after(async () => {
    await app?.close()
    await pool?.end()
    await root?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await root?.end()
  })

  const get = (path: string) => app.inject({ method: 'GET', url: path })
  const move = (body: object, key = ADMIN) =>
    app.inject({ method: 'POST', url: '/api/admin/orders/853933/transitions', headers: { 'x-admin-key': key }, payload: body })

  test('health', async () => {
    assert.equal((await get('/api/health')).statusCode, 200)
  })

  test('покупатель видит заявку: 10 позиций, 9 подобраны, итог 131 786 ₽', async () => {
    const res = await get(`/api/orders/853933?token=${TOKEN}`)
    assert.equal(res.statusCode, 200)
    const o = res.json()
    assert.equal(o.number, '853933')
    assert.equal(o.stage, 'matching')
    assert.equal(o.payment, 'awaiting')
    assert.equal(o.items.length, 10)
    assert.equal(o.processedCount, 9)
    assert.equal(o.totalKopecks, 13_178_600)
    const pending = o.items.find((i: { status: string }) => i.status === 'pending')
    assert.equal(pending.unitPriceKopecks, null, 'у неподобранной позиции цена null, а не 0')
    assert.equal(pending.lineTotalKopecks, null)
    assert.equal(o.invoice.amountKopecks, 13_178_600)
    assert.equal(o.history.length, 3)
  })

  test('повторный сид ничего не дублирует', async () => {
    const again = await seedDemo(pool, {
      orderPath: new URL('../../src/order.json', import.meta.url),
      invoicePath: new URL('../../public/invoice-demo.pdf', import.meta.url),
      token: TOKEN,
    })
    assert.equal(again, false)
  })

  test('без токена — 400, с чужим токеном или номером — 404', async () => {
    assert.equal((await get('/api/orders/853933')).statusCode, 400)
    assert.equal((await get('/api/orders/853933?token=wrong-token-123')).statusCode, 404)
    assert.equal((await get(`/api/orders/000000?token=${TOKEN}`)).statusCode, 404)
  })

  test('счёт отдаётся PDF-файлом', async () => {
    const res = await get(`/api/orders/853933/invoice?token=${TOKEN}`)
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers['content-type'], 'application/pdf')
    assert.match(String(res.headers['content-disposition']), /filename\*=UTF-8''/)
    assert.equal(res.rawPayload.subarray(0, 4).toString(), '%PDF')
  })

  test('админка: без ключа — 401', async () => {
    assert.equal((await move({ axis: 'payment', to: 'verifying' }, 'nope')).statusCode, 401)
  })

  test('недопустимые переходы — 409 с причиной, статус не меняется', async () => {
    const skip = await move({ axis: 'stage', to: 'shipped' })
    assert.equal(skip.statusCode, 409)
    const early = await move({ axis: 'stage', to: 'assembling' })
    assert.equal(early.statusCode, 409)
    assert.match(early.json().message, /после оплаты/)
    const offer = await move({ axis: 'stage', to: 'offer' })
    assert.match(offer.json().message, /все позиции/)
    assert.equal((await move({ axis: 'stage', to: 'paid' })).statusCode, 400)
    assert.equal((await get(`/api/orders/853933?token=${TOKEN}`)).json().stage, 'matching')
  })

  test('полный путь: проверка оплаты → оплачено → сборка → отгружено', async () => {
    for (const step of [
      { axis: 'payment', to: 'verifying' },
      { axis: 'payment', to: 'paid' },
      { axis: 'stage', to: 'assembling' },
      { axis: 'stage', to: 'shipped' },
    ]) {
      const res = await move(step)
      assert.equal(res.statusCode, 200, `${step.axis} → ${step.to}: ${res.body}`)
    }
    const o = (await get(`/api/orders/853933?token=${TOKEN}`)).json()
    assert.equal(o.stage, 'shipped')
    assert.equal(o.payment, 'paid')
    assert.equal(o.history.length, 7)
  })

  test('правило «сборка только после оплаты» держит и сама БД', async () => {
    await assert.rejects(
      pool.query(`UPDATE orders SET stage = 'assembling', payment = 'awaiting' WHERE number = '853933'`),
      /paid_before_assembly/,
    )
  })
})
