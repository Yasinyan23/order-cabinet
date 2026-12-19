import { createHash } from 'node:crypto'
import type pg from 'pg'
import { inTransaction } from './db.ts'
import { rejectTransition, type Payment, type Stage, type Transition } from './status.ts'

export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest()

interface OrderRow {
  id: number
  number: string
  stage: Stage
  payment: Payment
  name: string
  inn: string
  kpp: string | null
  address: string
  email: string
  note: string | null
}

async function findOrderRow(db: pg.Pool, number: string, token: string): Promise<OrderRow | null> {
  const { rows } = await db.query<OrderRow>(
    `SELECT o.id, o.number, o.stage, o.payment, b.name, b.inn, b.kpp, b.address, b.email, b.note
       FROM order_access_tokens t
       JOIN orders o ON o.id = t.order_id
       JOIN buyers b ON b.id = o.buyer_id
      WHERE t.token_hash = $1 AND o.number = $2 AND t.expires_at > now()`,
    [hashToken(token), number],
  )
  return rows[0] ?? null
}

/** Заявка глазами покупателя — та же форма, что у статического order.json во фронтенде. */
export async function getBuyerOrder(db: pg.Pool, number: string, token: string) {
  const o = await findOrderRow(db, number, token)
  if (!o) return null

  const [items, invoice, events] = await Promise.all([
    db.query(
      `SELECT position AS id, client_name AS "clientName", supplier_name AS "supplierName",
              supplier_sku AS "supplierSku", quantity, unit, unit_price_kopecks AS "unitPriceKopecks",
              line_total_kopecks AS "lineTotalKopecks", shipping_eta AS "shippingEta", status
         FROM order_items WHERE order_id = $1 ORDER BY position`,
      [o.id],
    ),
    db.query(
      `SELECT number, filename, note, amount_kopecks AS "amountKopecks"
         FROM invoices WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
      [o.id],
    ),
    db.query(
      `SELECT axis, from_value AS "from", to_value AS "to", created_at AS "at"
         FROM order_events WHERE order_id = $1 ORDER BY created_at, id`,
      [o.id],
    ),
  ])

  const priced = items.rows.filter((i) => i.status === 'matched')
  return {
    number: o.number,
    stage: o.stage,
    payment: o.payment,
    currency: 'RUB',
    processedCount: priced.length,
    totalCount: items.rows.length,
    totalKopecks: priced.reduce((sum, i) => sum + i.lineTotalKopecks, 0),
    payer: { name: o.name, inn: o.inn, kpp: o.kpp ?? '', address: o.address, email: o.email, note: o.note ?? '' },
    invoice: o.payment === 'not_issued' ? null : (invoice.rows[0] ?? null),
    items: items.rows,
    history: events.rows,
  }
}

export async function getInvoicePdf(db: pg.Pool, number: string, token: string) {
  const o = await findOrderRow(db, number, token)
  if (!o || o.payment === 'not_issued') return null
  const { rows } = await db.query<{ number: string; content: Buffer }>(
    'SELECT number, content FROM invoices WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
    [o.id],
  )
  return rows[0] ?? null
}

export type TransitionResult = { ok: true; stage: Stage; payment: Payment } | { ok: false; status: 404 | 409; reason: string }

/** Меняет одну ось статуса под блокировкой строки и пишет событие в историю. */
export function applyTransition(db: pg.Pool, number: string, t: Transition, actor: string): Promise<TransitionResult> {
  return inTransaction(db, async (c) => {
    const { rows } = await c.query<{ id: number; stage: Stage; payment: Payment }>(
      'SELECT id, stage, payment FROM orders WHERE number = $1 FOR UPDATE',
      [number],
    )
    const order = rows[0]
    if (!order) return { ok: false, status: 404, reason: 'Заявка не найдена' }

    const counts = await c.query<{ pending: number; priced: number }>(
      `SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending,
              count(*) FILTER (WHERE status = 'matched')::int AS priced
         FROM order_items WHERE order_id = $1`,
      [order.id],
    )
    const { pending, priced } = counts.rows[0]
    const reason = rejectTransition({ ...order, pendingCount: pending, pricedCount: priced }, t)
    if (reason) return { ok: false, status: 409, reason }

    const from = t.axis === 'stage' ? order.stage : order.payment
    const sql =
      t.axis === 'stage'
        ? 'UPDATE orders SET stage = $2, updated_at = now() WHERE id = $1 RETURNING stage, payment'
        : 'UPDATE orders SET payment = $2, updated_at = now() WHERE id = $1 RETURNING stage, payment'
    const updated = await c.query<{ stage: Stage; payment: Payment }>(sql, [order.id, t.to])
    await c.query('INSERT INTO order_events (order_id, axis, from_value, to_value, actor) VALUES ($1, $2, $3, $4, $5)', [
      order.id,
      t.axis,
      from,
      t.to,
      actor,
    ])
    return { ok: true, ...updated.rows[0] }
  })
}
