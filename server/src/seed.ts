import { readFile } from 'node:fs/promises'
import type pg from 'pg'
import { inTransaction } from './db.ts'
import { hashToken } from './repo.ts'

interface SeedItem {
  id: number
  clientName: string
  supplierName: string | null
  supplierSku: string | null
  quantity: number
  unit: string
  unitPriceKopecks: number | null
  lineTotalKopecks: number | null
  shippingEta: string | null
  status: 'matched' | 'pending'
}

export interface SeedOptions {
  orderPath: string | URL
  invoicePath: string | URL
  token: string
}

/** Загружает учебную заявку из order.json. Повторный запуск ничего не меняет. */
export async function seedDemo(db: pg.Pool, opts: SeedOptions): Promise<boolean> {
  const data = JSON.parse(await readFile(opts.orderPath, 'utf8'))
  const pdf = await readFile(opts.invoicePath)
  const items: SeedItem[] = data.items

  // Сверяем учебные данные до записи: сумма строк = qty × цена, итог = 131 786 ₽.
  let total = 0
  for (const i of items) {
    if (i.status !== 'matched') continue
    if (i.quantity * i.unitPriceKopecks! !== i.lineTotalKopecks) throw new Error(`Позиция ${i.id}: сумма не равна qty × цена`)
    total += i.lineTotalKopecks!
  }
  if (total !== data.totalKopecks) throw new Error(`Итог ${total} не совпадает с ${data.totalKopecks}`)

  return inTransaction(db, async (c) => {
    const exists = await c.query('SELECT 1 FROM orders WHERE number = $1', [data.number])
    if (exists.rowCount) return false

    const p = data.payer
    const buyer = await c.query<{ id: number }>(
      'INSERT INTO buyers (name, inn, kpp, address, email, note) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [p.name, p.inn, p.kpp, p.address, p.email, p.note],
    )
    // Учебные данные соответствуют моменту «подобрано 9 из 10, счёт выставлен».
    const order = await c.query<{ id: number }>(
      `INSERT INTO orders (number, buyer_id, stage, payment) VALUES ($1, $2, 'matching', 'awaiting') RETURNING id`,
      [data.number, buyer.rows[0].id],
    )
    const orderId = order.rows[0].id

    for (const i of items) {
      await c.query(
        `INSERT INTO order_items (order_id, position, client_name, supplier_name, supplier_sku, quantity, unit,
                                  unit_price_kopecks, shipping_eta, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [orderId, i.id, i.clientName, i.supplierName, i.supplierSku, i.quantity, i.unit, i.unitPriceKopecks, i.shippingEta, i.status],
      )
    }
    await c.query(
      'INSERT INTO invoices (order_id, number, amount_kopecks, filename, content, note) VALUES ($1, $2, $3, $4, $5, $6)',
      [orderId, data.invoice.number, total, data.invoice.filename, pdf, data.invoice.note],
    )
    await c.query(`INSERT INTO order_access_tokens (order_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 year')`, [
      orderId,
      hashToken(opts.token),
    ])
    await c.query(
      `INSERT INTO order_events (order_id, axis, from_value, to_value, actor, created_at) VALUES
         ($1, 'stage', NULL, 'received', 'system', now() - interval '2 hours'),
         ($1, 'stage', 'received', 'matching', 'manager', now() - interval '90 minutes'),
         ($1, 'payment', 'not_issued', 'awaiting', 'manager', now() - interval '10 minutes')`,
      [orderId],
    )
    return true
  })
}
