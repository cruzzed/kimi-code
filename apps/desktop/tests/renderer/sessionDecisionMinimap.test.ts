// @vitest-environment jsdom
import { createApp, h, nextTick, reactive, ref, type App, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SessionDecisionMinimap from '../../src/renderer/components/chat/SessionDecisionMinimap.vue';
import type { SessionDecisionMap } from '../../src/renderer/lib/sessionDecisionMap';

const mocks = vi.hoisted(() => ({
  render: vi.fn(),
  dark: undefined as Ref<boolean> | undefined,
}));

vi.mock('mermaid', () => ({
  default: { render: mocks.render },
}));

vi.mock('@moonshot-ai/app-core/composables', () => ({
  useIsDark: () => mocks.dark,
}));

vi.mock('@moonshot-ai/app-ui', () => ({
  Icon: { template: '<span />' },
}));

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, values?: { text?: string }) => values?.text === undefined ? key : `${key}:${values.text}`,
  }),
}));

const graph = 'flowchart TD\n  G --> P["Current<br/>Working"]\n  P --> N["Next<br/>Test"]';
const svg = '<svg width="600" height="300" viewBox="0 0 600 300"><g class="node" id="sdm-v-0-1-flowchart-P-0"><rect /></g></svg>';

function map(turnId = 'assistant-1', source = graph): SessionDecisionMap {
  return { turnId, source, previewSource: source, current: 'Working', next: 'Test' };
}

describe('SessionDecisionMinimap', () => {
  let app: App | undefined;
  let host: HTMLDivElement | undefined;

  beforeEach(() => {
    mocks.render.mockReset();
    mocks.render.mockResolvedValue({ svg });
    mocks.dark = ref(false);
    host = document.createElement('div');
    document.body.append(host);
  });

  afterEach(() => {
    app?.unmount();
    host?.remove();
    app = undefined;
    host = undefined;
  });

  function mount(props: { map: SessionDecisionMap; onSelect?: (id: string) => void }): void {
    app = createApp({ render: () => h(SessionDecisionMinimap, props) });
    app.mount(host!);
  }

  it('fits the graph, marks the current node, shows captions, and opens the source turn', async () => {
    const select = vi.fn();
    mount({ map: map(), onSelect: select });

    await vi.waitFor(() => expect(host!.querySelector('svg')).not.toBeNull());
    const element = host!.querySelector('svg')!;
    expect(element.hasAttribute('width')).toBe(false);
    expect(element.hasAttribute('height')).toBe(false);
    expect(element.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(element.querySelector('.sdm-current')).not.toBeNull();
    expect(host!.textContent).toContain('conversation.decisionMapCurrent:Working');
    expect(host!.textContent).toContain('conversation.decisionMapNext:Test');
    expect(mocks.render.mock.calls[0]![1]).toContain("'theme': 'default'");

    host!.querySelector<HTMLButtonElement>('.sdm-open')!.click();
    expect(select).toHaveBeenCalledExactlyOnceWith('assistant-1');
  });

  it('ignores stale renders and rerenders for source and color-scheme changes', async () => {
    const props = reactive({ map: map() });
    let resolveFirst: ((value: { svg: string }) => void) | undefined;
    mocks.render
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce({ svg: '<svg viewBox="0 0 10 10"><text>latest</text></svg>' })
      .mockResolvedValueOnce({ svg: '<svg viewBox="0 0 10 10"><text>dark</text></svg>' });
    mount(props);

    await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledOnce());
    props.map = map('assistant-2', `${graph}\n  N --> O1["Open choice"]`);
    await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledTimes(2));
    resolveFirst?.({ svg: '<svg viewBox="0 0 10 10"><text>stale</text></svg>' });
    await nextTick();
    expect(host!.textContent).not.toContain('stale');
    await vi.waitFor(() => expect(host!.textContent).toContain('latest'));

    mocks.dark!.value = true;
    await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledTimes(3));
    expect(mocks.render.mock.calls[2]![1]).toContain("'theme': 'dark'");
    await vi.waitFor(() => expect(host!.textContent).toContain('dark'));
  });

  it('keeps source navigation available when Mermaid rendering fails', async () => {
    const select = vi.fn();
    mocks.render.mockRejectedValue(new Error('Invalid graph'));
    mount({ map: map(), onSelect: select });

    await vi.waitFor(() => expect(host!.textContent).toContain('conversation.decisionMapUnavailable'));
    expect(host!.querySelector('svg')).toBeNull();
    host!.querySelector<HTMLButtonElement>('.sdm-open')!.click();
    expect(select).toHaveBeenCalledExactlyOnceWith('assistant-1');
  });
});
