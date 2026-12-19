// Правила переходов статусов. Чистые функции: их проверяют юнит-тесты, API и админка — одним кодом.

export const STAGES = ['received', 'matching', 'offer', 'assembling', 'shipped'] as const
export const PAYMENTS = ['not_issued', 'awaiting', 'verifying', 'paid'] as const

export type Stage = (typeof STAGES)[number]
export type Payment = (typeof PAYMENTS)[number]

export type Transition = { axis: 'stage'; to: Stage } | { axis: 'payment'; to: Payment }

export interface OrderState {
  stage: Stage
  payment: Payment
  pendingCount: number
  pricedCount: number
}

const STAGE_NEXT: Record<Stage, readonly Stage[]> = {
  received: ['matching'],
  // Если покупатель оплатил счёт на уже подобранные позиции, сборка начинается, не дожидаясь остальных.
  matching: ['offer', 'assembling'],
  offer: ['assembling'],
  assembling: ['shipped'],
  shipped: [],
}

const PAYMENT_NEXT: Record<Payment, readonly Payment[]> = {
  not_issued: ['awaiting'],
  awaiting: ['verifying'],
  // Платёж не нашёлся — счёт снова ждёт оплаты.
  verifying: ['paid', 'awaiting'],
  paid: [],
}

/** Возвращает причину отказа или null, если переход допустим. */
export function rejectTransition(state: OrderState, t: Transition): string | null {
  if (t.axis === 'stage') {
    if (!STAGE_NEXT[state.stage].includes(t.to)) return `Этап нельзя сменить с «${state.stage}» на «${t.to}»`
    if (t.to === 'offer' && state.pendingCount > 0) return 'Предложение готово, только когда подобраны все позиции'
    if ((t.to === 'assembling' || t.to === 'shipped') && state.payment !== 'paid') return 'Сборка начинается после оплаты'
    return null
  }
  if (!PAYMENT_NEXT[state.payment].includes(t.to)) return `Оплату нельзя сменить с «${state.payment}» на «${t.to}»`
  if (t.to === 'awaiting' && state.pricedCount === 0) return 'Счёт выставляется после подбора хотя бы одной позиции'
  return null
}
