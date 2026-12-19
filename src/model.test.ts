import { describe, expect, it } from 'vitest'
import { findScenario, formatRub, order, plural, scenarioFor, SCENARIOS, STAGES, summarize, visibleItems } from './model'

describe('учебные данные', () => {
  it('сумма каждой позиции = количество × цена', () => {
    for (const i of order.items.filter((i) => i.status === 'matched')) {
      expect(i.lineTotalKopecks).toBe(i.quantity * i.unitPriceKopecks!)
    }
  })

  it('итог по оценённым позициям совпадает с заявкой и счётом: 131 786 ₽', () => {
    const s = summarize(order.items)
    expect(s.totalKopecks).toBe(order.totalKopecks)
    expect(s.totalKopecks).toBe(13_178_600)
    expect(s.pricedCount).toBe(9)
    expect(s.pendingCount).toBe(1)
  })
})

describe('состояния', () => {
  it('у каждого сценария существующий этап', () => {
    for (const s of SCENARIOS) expect(STAGES.some((st) => st.id === s.stage)).toBe(true)
  })

  it('неизвестный сценарий → состояние учебных данных', () => {
    expect(findScenario('nope').id).toBe('matching')
    expect(findScenario(null).id).toBe('matching')
  })

  it('на этапе «Заявка получена» нет цен и итога', () => {
    const s = summarize(visibleItems(order.items, findScenario('received')))
    expect(s.pricedCount).toBe(0)
    expect(s.totalKopecks).toBe(0)
    expect(s.pendingCount).toBe(10)
  })
})

describe('форматирование', () => {
  it('рубли без копеек и с копейками', () => {
    expect(formatRub(13_178_600).replace(/\s/g, ' ')).toBe('131 786 ₽')
    expect(formatRub(203_850).replace(/\s/g, ' ')).toBe('2 038,50 ₽')
  })

  it('склонения', () => {
    expect(plural(1, 'позиция', 'позиции', 'позиций')).toBe('позиция')
    expect(plural(3, 'позиция', 'позиции', 'позиций')).toBe('позиции')
    expect(plural(11, 'позиция', 'позиции', 'позиций')).toBe('позиций')
    expect(plural(22, 'позиция', 'позиции', 'позиций')).toBe('позиции')
  })
})

describe('scenarioFor', () => {
  it('известное сочетание статусов даёт тот же сценарий, что в демо', () => {
    expect(scenarioFor('matching', 'awaiting').id).toBe('matching')
    expect(scenarioFor('assembling', 'paid').id).toBe('assembling')
  })
  it('незнакомое сочетание не ломает страницу и просит оплату, если счёт ждёт', () => {
    const s = scenarioFor('offer', 'awaiting')
    expect(s.stage).toBe('offer')
    expect(s.action.required).toBe(true)
  })
})
