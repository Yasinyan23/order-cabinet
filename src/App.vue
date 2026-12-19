<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import ItemsList from './ItemsList.vue'
import PaymentCard from './PaymentCard.vue'
import StatusTrack from './StatusTrack.vue'
import { loadOrder, type LoadedOrder } from './api'
import { findScenario, scenarioFor, SCENARIOS, STAGES, summarize, visibleItems } from './model'

const params = new URLSearchParams(location.search)
const loaded = shallowRef<LoadedOrder | null>(null)
const error = ref<string | null>(null)
loadOrder(params).then(
  (l) => (loaded.value = l),
  (e: Error) => (error.value = e.message),
)

// Статическое демо: состояние хранится в ?state=…, чтобы любое можно было открыть по ссылке.
const scenarioId = ref(findScenario(params.get('state')).id)
watch(scenarioId, (id) => {
  const url = new URL(location.href)
  url.searchParams.set('state', id)
  history.replaceState(null, '', url)
})

const scenario = computed(() => {
  const live = loaded.value?.live
  return live ? scenarioFor(live.stage, live.payment) : findScenario(scenarioId.value)
})
const items = computed(() => (loaded.value ? visibleItems(loaded.value.order.items, scenario.value) : []))
const summary = computed(() => summarize(items.value))
const stageTitle = computed(() => STAGES.find((s) => s.id === scenario.value.stage)!.title)
</script>

<template>
  <div v-if="loaded && !loaded.live" class="demo-bar" role="region" aria-label="Демонстрация состояний">
    <div class="wrap demo-inner">
      <span class="demo-label">Прототип · показать состояние:</span>
      <div class="demo-options" role="radiogroup" aria-label="Состояние заявки">
        <label v-for="s in SCENARIOS" :key="s.id" class="demo-option" :class="{ active: s.id === scenarioId }">
          <input v-model="scenarioId" type="radio" name="scenario" :value="s.id" />
          {{ s.label }}
        </label>
      </div>
    </div>
  </div>

  <header class="site-header">
    <div class="wrap">
      <span class="brand">Кабинет покупателя</span>
      <span v-if="loaded" class="muted small">{{ loaded.order.payer.name }}</span>
    </div>
  </header>

  <main v-if="error" class="wrap">
    <section class="card state-card" role="alert">
      <h1>Не получилось открыть заявку</h1>
      <p class="muted">{{ error }}</p>
    </section>
  </main>

  <main v-else-if="!loaded" class="wrap" aria-busy="true">
    <section class="card state-card"><p class="muted">Загружаем заявку…</p></section>
  </main>

  <main v-else class="wrap">
    <div class="page-head">
      <div>
        <p class="muted small">Заявка на товары</p>
        <h1>Заявка № {{ loaded.order.number }}</h1>
      </div>
      <span class="badge tone-accent">{{ stageTitle }}</span>
    </div>

    <div class="action" :class="{ required: scenario.action.required }" role="status">
      <p class="action-kicker">{{ scenario.action.required ? 'Нужно ваше действие' : 'Сейчас' }}</p>
      <p class="action-title">{{ scenario.action.title }}</p>
      <p class="action-text">{{ scenario.action.text }}</p>
    </div>

    <div class="layout">
      <div class="col-main">
        <StatusTrack :scenario="scenario" :summary="summary" :total="loaded.order.items.length" />
        <ItemsList :items="items" :summary="summary" />
      </div>

      <aside class="col-side">
        <PaymentCard :payment="scenario.payment" :summary="summary" :invoice="loaded.order.invoice" :invoice-url="loaded.invoiceUrl" />

        <section class="card" aria-labelledby="payer-title">
          <h2 id="payer-title" class="card-title">Плательщик</h2>
          <dl class="requisites">
            <div><dt>Организация</dt><dd>{{ loaded.order.payer.name }}</dd></div>
            <div><dt>ИНН / КПП</dt><dd>{{ loaded.order.payer.inn }} / {{ loaded.order.payer.kpp }}</dd></div>
            <div><dt>Адрес</dt><dd>{{ loaded.order.payer.address }}</dd></div>
            <div><dt>Почта для документов</dt><dd>{{ loaded.order.payer.email }}</dd></div>
          </dl>
          <p class="note">{{ loaded.order.payer.note }}</p>
        </section>
      </aside>
    </div>
  </main>

  <footer class="wrap footer muted small">
    Учебный прототип. Все реквизиты и документы вымышленные.
  </footer>
</template>
