import { createHash, timingSafeEqual } from 'node:crypto'
import Fastify, { type FastifyInstance } from 'fastify'
import type pg from 'pg'
import { applyTransition, getBuyerOrder, getInvoicePdf } from './repo.ts'
import { PAYMENTS, STAGES, type Transition } from './status.ts'

export interface AppOptions {
  pool: pg.Pool
  /** Без ключа админские маршруты не регистрируются. */
  adminKey?: string
  logger?: boolean
}

const NOT_FOUND = { error: 'not_found', message: 'Заявка не найдена или ссылка устарела' }

const orderParams = {
  type: 'object',
  required: ['number'],
  properties: { number: { type: 'string', pattern: '^[0-9A-Za-z-]{1,32}$' } },
} as const

const tokenQuery = {
  type: 'object',
  required: ['token'],
  properties: { token: { type: 'string', minLength: 8, maxLength: 200 } },
} as const

const sha = (s: string) => createHash('sha256').update(s).digest()

export function buildApp({ pool, adminKey, logger = false }: AppOptions): FastifyInstance {
  const app = Fastify({
    // Токен доступа приходит в query — в логи пишем путь без него.
    logger: logger && { serializers: { req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url.split('?')[0] }) } },
  })

  app.get('/api/health', async () => {
    await pool.query('SELECT 1')
    return { status: 'ok' }
  })

  app.get<{ Params: { number: string }; Querystring: { token: string } }>(
    '/api/orders/:number',
    { schema: { params: orderParams, querystring: tokenQuery } },
    async (req, reply) => {
      const order = await getBuyerOrder(pool, req.params.number, req.query.token)
      reply.header('cache-control', 'private, no-store')
      return order ?? reply.code(404).send(NOT_FOUND)
    },
  )

  app.get<{ Params: { number: string }; Querystring: { token: string } }>(
    '/api/orders/:number/invoice',
    { schema: { params: orderParams, querystring: tokenQuery } },
    async (req, reply) => {
      const invoice = await getInvoicePdf(pool, req.params.number, req.query.token)
      if (!invoice) return reply.code(404).send(NOT_FOUND)
      const name = `Счёт ${invoice.number}.pdf`
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `inline; filename="invoice-${invoice.number}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`)
        .header('cache-control', 'private, no-store')
        .send(invoice.content)
    },
  )

  if (adminKey) {
    const expected = sha(adminKey)
    app.post<{ Params: { number: string }; Body: { axis: 'stage' | 'payment'; to: string; actor?: string } }>(
      '/api/admin/orders/:number/transitions',
      {
        schema: {
          params: orderParams,
          body: {
            type: 'object',
            required: ['axis', 'to'],
            additionalProperties: false,
            properties: {
              axis: { enum: ['stage', 'payment'] },
              to: { enum: [...STAGES, ...PAYMENTS] },
              actor: { type: 'string', minLength: 1, maxLength: 64 },
            },
          },
        },
        onRequest: async (req, reply) => {
          const given = req.headers['x-admin-key']
          if (typeof given !== 'string' || !timingSafeEqual(sha(given), expected)) {
            return reply.code(401).send({ error: 'unauthorized' })
          }
        },
      },
      async (req, reply) => {
        const { axis, to, actor = 'manager' } = req.body
        const valid = axis === 'stage' ? (STAGES as readonly string[]).includes(to) : (PAYMENTS as readonly string[]).includes(to)
        if (!valid) return reply.code(400).send({ error: 'bad_request', message: `«${to}» не относится к оси «${axis}»` })
        const result = await applyTransition(pool, req.params.number, { axis, to } as Transition, actor)
        if (!result.ok) return reply.code(result.status).send({ error: result.status === 404 ? 'not_found' : 'conflict', message: result.reason })
        return { stage: result.stage, payment: result.payment }
      },
    )
  }

  return app
}
