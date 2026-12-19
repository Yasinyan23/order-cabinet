import { order as staticOrder, type Order, type PaymentStatus, type Stage } from './model'

/** Задан при сборке с бэкендом (docker compose). Без него — статическое демо на учебном JSON. */
const API_BASE: string | undefined = import.meta.env.VITE_API_BASE || undefined

export interface LoadedOrder {
  order: Order
  /** Состояние с сервера; null в статическом демо, где состояние выбирают переключателем. */
  live: { stage: Stage; payment: PaymentStatus } | null
  invoiceUrl: string
}

export async function loadOrder(params: URLSearchParams): Promise<LoadedOrder> {
  if (!API_BASE) {
    return { order: staticOrder, live: null, invoiceUrl: `${import.meta.env.BASE_URL}${staticOrder.invoice!.filename}` }
  }

  const number = params.get('order')
  const token = params.get('token')
  if (!number || !token) throw new Error('Откройте заявку по ссылке из письма: в ней есть номер заявки и ключ доступа.')

  const base = `${API_BASE}/orders/${encodeURIComponent(number)}`
  const query = `?token=${encodeURIComponent(token)}`
  let res: Response
  try {
    res = await fetch(base + query)
  } catch {
    throw new Error('Нет связи с сервером. Проверьте интернет и обновите страницу.')
  }
  if (res.status === 404) throw new Error('Заявка не найдена или ссылка устарела. Запросите новую ссылку у менеджера.')
  if (!res.ok) throw new Error('Не удалось загрузить заявку. Попробуйте обновить страницу.')

  const data = (await res.json()) as Order & { stage: Stage; payment: PaymentStatus }
  return { order: data, live: { stage: data.stage, payment: data.payment }, invoiceUrl: `${base}/invoice${query}` }
}
