import { buildApp } from './app.ts'
import { createPool, migrate } from './db.ts'
import { seedDemo } from './seed.ts'

const env = process.env
if (!env.DATABASE_URL) {
  console.error('DATABASE_URL не задан')
  process.exit(1)
}

const pool = createPool(env.DATABASE_URL)
const applied = await migrate(pool)
if (applied.length) console.log(`Миграции применены: ${applied.join(', ')}`)

if (env.SEED_DEMO === '1') {
  const created = await seedDemo(pool, {
    orderPath: env.SEED_ORDER_PATH ?? new URL('../../src/order.json', import.meta.url),
    invoicePath: env.SEED_INVOICE_PATH ?? new URL('../../public/invoice-demo.pdf', import.meta.url),
    token: env.DEMO_TOKEN ?? 'demo-853933-buyer-link',
  })
  console.log(created ? 'Учебная заявка 853933 загружена' : 'Учебная заявка уже в базе')
}

const app = buildApp({ pool, adminKey: env.ADMIN_KEY, logger: true })
app.addHook('onClose', () => pool.end())
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close())

await app.listen({ port: Number(env.PORT ?? 3000), host: env.HOST ?? '0.0.0.0' })
