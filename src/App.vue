<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ItemsList from './ItemsList.vue'
import PaymentCard from './PaymentCard.vue'
import StatusTrack from './StatusTrack.vue'
import { findScenario, order, SCENARIOS, STAGES, summarize, visibleItems } from './model'

// Состояние демо хранится в ?state=…, чтобы любое состояние можно было открыть по ссылке.
const scenarioId = ref(findScenario(new URLSearchParams(location.search).get('state')).id)
watch(scenarioId, (id) => {
  const url = new URL(location.href)
  url.searchParams.set('state', id)
  history.replaceState(null, '', url)
})

const scenario = computed(() => findScenario(scenarioId.value))
const items = computed(() => visibleItems(order.items, scenario.value))
const summary = computed(() => summarize(items.value))
const stageTitle = computed(() => STAGES.find((s) => s.id === scenario.value.stage)!.title)
</script>

<template>
  <div class="demo-bar" role="region" aria-label="Демонстрация состояний">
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
      <span class="muted small">{{ order.payer.name }}</span>
    </div>
  </header>

  <main class="wrap">
    <div class="page-head">
      <div>
        <p class="muted small">Заявка на товары</p>
        <h1>Заявка № {{ order.number }}</h1>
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
        <StatusTrack :scenario="scenario" :summary="summary" :total="order.items.length" />
        <ItemsList :items="items" :summary="summary" />
      </div>

      <aside class="col-side">
        <PaymentCard :payment="scenario.payment" :summary="summary" />

        <section class="card" aria-labelledby="payer-title">
          <h2 id="payer-title" class="card-title">Плательщик</h2>
          <dl class="requisites">
            <div><dt>Организация</dt><dd>{{ order.payer.name }}</dd></div>
            <div><dt>ИНН / КПП</dt><dd>{{ order.payer.inn }} / {{ order.payer.kpp }}</dd></div>
            <div><dt>Адрес</dt><dd>{{ order.payer.address }}</dd></div>
            <div><dt>Почта для документов</dt><dd>{{ order.payer.email }}</dd></div>
          </dl>
          <p class="note">{{ order.payer.note }}</p>
        </section>
      </aside>
    </div>
  </main>

  <footer class="wrap footer muted small">
    Учебный прототип. Все реквизиты и документы вымышленные.
  </footer>
</template>
