<script setup lang="ts">
import mermaid from 'mermaid';
import { nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useIsDark } from '@moonshot-ai/app-core/composables';
import { Icon } from '@moonshot-ai/app-ui';
import type { SessionDecisionMap } from '../../lib/sessionDecisionMap';

const props = defineProps<{
  map: SessionDecisionMap;
}>();

const emit = defineEmits<{
  select: [turnId: string];
}>();

const { t } = useI18n();
const isDark = useIsDark();
const preview = ref<HTMLElement | null>(null);
const svg = shallowRef('');
const failed = shallowRef(false);
const componentId = useId().replaceAll(':', '');
let generation = 0;

async function renderMap(): Promise<void> {
  const current = ++generation;
  failed.value = false;
  try {
    const directive = `%%{init: {'theme': '${isDark.value ? 'dark' : 'default'}', 'flowchart': {'htmlLabels': false}}}%%`;
    const result = await mermaid.render(`sdm-${componentId}-${current}`, `${directive}\n${props.map.previewSource}`);
    if (current !== generation) return;
    svg.value = result.svg;
    await nextTick();
    if (current !== generation) return;
    const element = preview.value?.querySelector('svg');
    if (!(element instanceof SVGSVGElement)) return;
    element.removeAttribute('width');
    element.removeAttribute('height');
    element.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    element.querySelector('.node[id^="flowchart-P-"], .node[id*="-flowchart-P-"]')?.classList.add('sdm-current');
  } catch {
    if (current !== generation) return;
    svg.value = '';
    failed.value = true;
  }
}

watch([() => props.map.previewSource, isDark], () => {
  void renderMap();
}, { immediate: true });

onBeforeUnmount(() => {
  generation++;
});
</script>

<template>
  <section class="sdm" :aria-label="t('conversation.decisionMapTitle')">
    <button type="button" class="sdm-open" :aria-label="t('conversation.decisionMapOpen')" @click="emit('select', map.turnId)">
      <span class="sdm-heading">
        <Icon name="worktree-branch" size="sm" />
        <span>{{ t('conversation.decisionMapTitle') }}</span>
        <Icon name="expand" size="sm" />
      </span>
      <span v-if="svg" ref="preview" class="sdm-preview" aria-hidden="true" v-html="svg" />
      <span v-else class="sdm-fallback">
        {{ failed ? t('conversation.decisionMapUnavailable') : t('conversation.loading') }}
      </span>
      <span v-if="map.current" class="sdm-caption">{{ t('conversation.decisionMapCurrent', { text: map.current }) }}</span>
      <span v-if="map.next" class="sdm-caption">{{ t('conversation.decisionMapNext', { text: map.next }) }}</span>
    </button>
  </section>
</template>

<style scoped>
.sdm { flex: none; border-top: var(--p-hairline) solid var(--color-line); background: var(--color-bg); }
.sdm-open { display: flex; flex-direction: column; gap: var(--space-2); width: 100%; padding: var(--space-3) var(--space-4); border: 0; background: transparent; color: var(--color-text); text-align: left; cursor: pointer; }
.sdm-open:hover { background: var(--color-hover); }
.sdm-open:focus-visible { outline: none; box-shadow: var(--p-focus-ring); }
.sdm-heading { display: flex; align-items: center; gap: var(--space-2); width: 100%; font-size: var(--text-xs); font-weight: var(--weight-medium); }
.sdm-heading > span { flex: 1; }
.sdm-heading > :last-child { color: var(--color-text-faint); }
.sdm-preview { display: flex; align-items: center; justify-content: center; width: 100%; height: 144px; overflow: hidden; border: var(--p-hairline) solid var(--color-line); border-radius: var(--radius-md); background: var(--color-surface); }
.sdm-preview :deep(svg) { display: block; width: 100%; height: 100%; max-width: 100%; }
.sdm-preview :deep(.sdm-current rect),
.sdm-preview :deep(.sdm-current polygon),
.sdm-preview :deep(.sdm-current circle) { stroke: var(--color-accent) !important; stroke-width: 2px !important; }
.sdm-fallback { display: flex; align-items: center; justify-content: center; min-height: 48px; color: var(--color-text-muted); font-size: var(--text-xs); }
.sdm-caption { overflow: hidden; color: var(--color-text-muted); font-size: var(--text-xs); line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.is-floating .sdm { background: var(--color-surface-raised); }
</style>
