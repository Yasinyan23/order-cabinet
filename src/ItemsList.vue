<script setup lang="ts">
import { formatRub, plural, type OrderItem, type Summary } from './model'

defineProps<{ items: OrderItem[]; summary: Summary }>()

const dash = (s: string) => s.replace(/(\d)-(\d)/g, '$1–$2')
</script>

<template>
  <section class="card" aria-labelledby="items-title">
    <div class="card-head">
      <h2 id="items-title" class="card-title">Товары</h2>
      <span class="muted">
        {{ items.length }} {{ plural(items.length, 'позиция', 'позиции', 'позиций') }} в заявке
      </span>
    </div>

    <div class="items-legend" aria-hidden="true">
      <span>Ваша позиция → предложенный товар</span>
      <span>Кол-во</span>
      <span>Цена</span>
      <span>Сумма</span>
    </div>

    <ol class="items">
      <li v-for="item in items" :key="item.id" class="item" :class="{ pending: item.status === 'pending' }">
        <span class="item-num" aria-hidden="true">{{ item.id }}</span>

        <div class="item-names">
          <p class="client">
            <span class="tag">Вы запросили</span>
            {{ item.clientName }}
          </p>
          <p v-if="item.supplierName" class="supplier">
            <span class="tag tag-accent">Предлагаем</span>
            <span>{{ item.supplierName }}</span>
            <span class="sku">арт. {{ item.supplierSku }}</span>
          </p>
          <p v-else class="supplier waiting">
            <span class="tag tag-wait">Ожидает подбора</span>
            Подбираем подходящий товар у поставщиков. Цену и срок покажем здесь.
          </p>
          <p v-if="item.shippingEta" class="eta">Отгрузка: {{ dash(item.shippingEta) }}</p>
        </div>

        <dl class="item-figures">
          <div>
            <dt>Кол-во</dt>
            <dd>{{ item.quantity }} {{ item.unit }}</dd>
          </div>
          <div>
            <dt>Цена</dt>
            <dd>{{ item.unitPriceKopecks !== null ? formatRub(item.unitPriceKopecks) : 'уточняется' }}</dd>
          </div>
          <div class="sum">
            <dt>Сумма</dt>
            <dd>{{ item.lineTotalKopecks !== null ? formatRub(item.lineTotalKopecks) : 'уточняется' }}</dd>
          </div>
        </dl>
      </li>
    </ol>

    <div class="total" aria-live="polite">
      <template v-if="summary.pricedCount">
        <p class="total-line">
          <span>
            Итого за {{ summary.pricedCount }} {{ plural(summary.pricedCount, 'подобранную позицию', 'подобранные позиции', 'подобранных позиций') }}
          </span>
          <strong>{{ formatRub(summary.totalKopecks) }}</strong>
        </p>
        <p v-if="summary.pendingCount" class="total-note">
          Ещё {{ summary.pendingCount }} {{ plural(summary.pendingCount, 'позиция ожидает', 'позиции ожидают', 'позиций ожидают') }} подбора
          и в сумму не {{ summary.pendingCount === 1 ? 'входит' : 'входят' }}. Когда подберём товар, добавим его стоимость —
          итог заказа может вырасти. Без вашего согласия сумма к оплате не изменится.
        </p>
      </template>
      <p v-else class="total-note">
        Стоимость появится, когда подберём товары. Сейчас по заявке ничего оплачивать не нужно.
      </p>
    </div>
  </section>
</template>
