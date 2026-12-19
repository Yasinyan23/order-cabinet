import rawOrder from './order.json'

export type ItemStatus = 'matched' | 'pending'

export interface OrderItem {
  id: number
  clientName: string
  supplierName: string | null
  supplierSku: string | null
  quantity: number
  unit: string
  unitPriceKopecks: number | null
  lineTotalKopecks: number | null
  shippingEta: string | null
  status: ItemStatus
}

export interface Order {
  number: string
  processedCount: number
  totalCount: number
  currency: string
  totalKopecks: number
  payer: { name: string; inn: string; kpp: string; address: string; email: string; note: string }
  /** null, пока счёт не выставлен (в ответе API). */
  invoice: { number: string; filename: string; note: string } | null
  items: OrderItem[]
}

export const order = rawOrder as Order

/** Ход обработки заявки. Оплата — отдельная ось, см. PaymentStatus. */
export type Stage = 'received' | 'matching' | 'offer' | 'assembling' | 'shipped'

export const STAGES: { id: Stage; title: string; hint: string }[] = [
  { id: 'received', title: 'Заявка получена', hint: 'Менеджер проверяет список товаров' },
  { id: 'matching', title: 'Подбираем товары', hint: 'Ищем товары у поставщиков, уточняем цены и сроки' },
  { id: 'offer', title: 'Предложение готово', hint: 'Цены и сроки подтверждены, счёт выставлен' },
  { id: 'assembling', title: 'Собираем заказ', hint: 'Резервируем и комплектуем товары после оплаты' },
  { id: 'shipped', title: 'Отгружено', hint: 'Заказ передан в доставку' },
]

export type PaymentStatus = 'not_issued' | 'awaiting' | 'verifying' | 'paid'

export const PAYMENT: Record<PaymentStatus, { title: string; tone: 'muted' | 'warn' | 'info' | 'ok' }> = {
  not_issued: { title: 'Счёт ещё не выставлен', tone: 'muted' },
  awaiting: { title: 'Ожидает оплаты', tone: 'warn' },
  verifying: { title: 'Проверяем поступление оплаты', tone: 'info' },
  paid: { title: 'Оплачено', tone: 'ok' },
}

export interface Scenario {
  id: string
  label: string
  stage: Stage
  payment: PaymentStatus
  /** На этапе «Заявка получена» подбора ещё нет — все позиции показываем ожидающими. */
  nothingMatched?: boolean
  action: { required: boolean; title: string; text: string }
}

const pendingNote = 'Позиция 10 пока подбирается и в счёт не входит — её стоимость сообщим отдельно.'

/** Демонстрационные состояния. «matching» соответствует учебным данным как есть. */
export const SCENARIOS: Scenario[] = [
  {
    id: 'received',
    label: 'Заявка получена',
    stage: 'received',
    payment: 'not_issued',
    nothingMatched: true,
    action: {
      required: false,
      title: 'Ничего делать не нужно',
      text: 'Мы подбираем товары по вашему списку. Когда цены и сроки будут готовы, пришлём письмо на buyer@example.com.',
    },
  },
  {
    id: 'matching',
    label: 'Подобрано 9 из 10',
    stage: 'matching',
    payment: 'awaiting',
    action: {
      required: true,
      title: 'Проверьте подобранные товары и оплатите счёт',
      text: `Счёт на 9 подобранных позиций готов. После оплаты зарезервируем товары и начнём сборку. ${pendingNote}`,
    },
  },
  {
    id: 'verifying',
    label: 'Оплата на проверке',
    stage: 'matching',
    payment: 'verifying',
    action: {
      required: false,
      title: 'Оплату получили, проверяем',
      text: `Как только платёж поступит на счёт, начнём сборку. ${pendingNote}`,
    },
  },
  {
    id: 'assembling',
    label: 'Оплачено, сборка',
    stage: 'assembling',
    payment: 'paid',
    action: {
      required: false,
      title: 'Собираем заказ',
      text: `Срок отгрузки указан у каждой позиции и считается от даты оплаты. ${pendingNote}`,
    },
  },
  {
    id: 'shipped',
    label: 'Отгружено',
    stage: 'shipped',
    payment: 'paid',
    action: {
      required: false,
      title: 'Заказ отгружен',
      text: 'Подобранные позиции переданы в доставку. Позицию 10 отгрузим отдельно после подбора и оплаты.',
    },
  },
]

export const DEFAULT_SCENARIO = 'matching'

export function findScenario(id: string | null): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS.find((s) => s.id === DEFAULT_SCENARIO)!
}

/** Состояние из API → то же представление, что у демо-сценариев. */
export function scenarioFor(stage: Stage, payment: PaymentStatus): Scenario {
  const known = SCENARIOS.find((s) => s.stage === stage && s.payment === payment)
  if (known) return known
  const st = STAGES.find((s) => s.id === stage)!
  const pay = payment === 'awaiting'
  return {
    id: `${stage}:${payment}`,
    label: st.title,
    stage,
    payment,
    action: { required: pay, title: pay ? 'Оплатите счёт' : st.title, text: st.hint },
  }
}

export function stageIndex(stage: Stage): number {
  return STAGES.findIndex((s) => s.id === stage)
}

/** Позиции глазами покупателя в выбранном состоянии. */
export function visibleItems(items: OrderItem[], scenario: Scenario): OrderItem[] {
  if (!scenario.nothingMatched) return items
  return items.map((i) => ({
    ...i,
    supplierName: null,
    supplierSku: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
    shippingEta: null,
    status: 'pending',
  }))
}

export interface Summary {
  pricedCount: number
  pendingCount: number
  totalKopecks: number
}

/** Итог считается только по оценённым позициям; ожидающие подбора не дают 0 ₽. */
export function summarize(items: OrderItem[]): Summary {
  const priced = items.filter((i) => i.status === 'matched' && i.lineTotalKopecks !== null)
  return {
    pricedCount: priced.length,
    pendingCount: items.length - priced.length,
    totalKopecks: priced.reduce((sum, i) => sum + i.lineTotalKopecks!, 0),
  }
}

const rubWhole = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })
const rubCents = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 2 })

/** Деньги храним в копейках (целые), форматируем только на выводе. */
export function formatRub(kopecks: number): string {
  return (kopecks % 100 ? rubCents : rubWhole).format(kopecks / 100)
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
