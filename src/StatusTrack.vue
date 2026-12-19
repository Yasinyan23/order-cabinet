<script setup lang="ts">
import { computed } from 'vue'
import { STAGES, stageIndex, type Scenario, type Summary } from './model'

const props = defineProps<{ scenario: Scenario; summary: Summary; total: number }>()

const current = computed(() => stageIndex(props.scenario.stage))
const next = computed(() => STAGES[current.value + 1])
</script>

<template>
  <section class="card" aria-labelledby="status-title">
    <h2 id="status-title" class="card-title">Обработка заявки</h2>
    <ol class="track">
      <li
        v-for="(stage, i) in STAGES"
        :key="stage.id"
        class="step"
        :class="{ done: i < current, current: i === current }"
        :aria-current="i === current ? 'step' : undefined"
      >
        <span class="dot" aria-hidden="true">{{ i < current ? '✓' : i + 1 }}</span>
        <span class="step-text">
          <span class="step-title">{{ stage.title }}</span>
          <span v-if="i === current" class="step-hint">
            {{ stage.hint }}
            <template v-if="stage.id === 'matching'">
              <span class="progress" role="img" :aria-label="`Подобрано ${summary.pricedCount} из ${total}`">
                <span class="bar" :style="{ width: (summary.pricedCount / total) * 100 + '%' }"></span>
              </span>
              <strong>Подобрано {{ summary.pricedCount }} из {{ total }} позиций</strong>
            </template>
          </span>
          <span v-else-if="i < current" class="sr-only">— пройдено</span>
        </span>
      </li>
    </ol>
    <p v-if="next" class="next">
      <span class="muted">Дальше:</span> {{ next.title.toLowerCase() }} — {{ next.hint.toLowerCase() }}.
    </p>
  </section>
</template>
