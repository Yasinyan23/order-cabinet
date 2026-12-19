<script setup lang="ts">
import { computed } from 'vue'
import { formatRub, PAYMENT, plural, type Order, type PaymentStatus, type Summary } from './model'

const props = defineProps<{ payment: PaymentStatus; summary: Summary; invoice: Order['invoice']; invoiceUrl: string }>()

const info = computed(() => PAYMENT[props.payment])
</script>

<template>
  <section class="card" aria-labelledby="pay-title">
    <div class="card-head">
      <h2 id="pay-title" class="card-title">Оплата</h2>
      <span class="badge" :class="`tone-${info.tone}`">{{ info.title }}</span>
    </div>

    <template v-if="payment === 'not_issued' || !invoice">
      <p class="muted">Счёт выставим после подбора товаров. Оплачивать пока ничего не нужно.</p>
    </template>
    <template v-else>
      <p class="pay-sum">
        <span class="muted">{{ payment === 'paid' ? 'Оплачено' : 'К оплате по счёту' }}</span>
        <strong>{{ formatRub(summary.totalKopecks) }}</strong>
      </p>
      <p class="muted small">
        Счёт {{ invoice.number }} на {{ summary.pricedCount }}
        {{ plural(summary.pricedCount, 'подобранную позицию', 'подобранные позиции', 'подобранных позиций') }}.
        НДС отдельно не начисляется.
      </p>
      <a class="button" :href="invoiceUrl" :download="`Счёт ${invoice.number}.pdf`">
        Скачать счёт (PDF)
      </a>
      <a class="link small" :href="invoiceUrl" target="_blank" rel="noopener">Открыть в новой вкладке</a>
      <p class="note">{{ invoice.note }}</p>
    </template>
  </section>
</template>
