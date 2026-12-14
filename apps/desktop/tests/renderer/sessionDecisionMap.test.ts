// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ChatTurn } from '@moonshot-ai/app-core/client/types';
import { latestDecisionMapHeading, latestSessionDecisionMap, sessionDecisionMapPreview } from '../../src/renderer/lib/sessionDecisionMap';

const source = `flowchart TD
  G["Goal<br/>Build a minimap"] --> T1["T1<br/>Choose the web renderer"]
  T1 --> P["Current<br/>Implementation is active"]
  P --> N["Next<br/>Verify in a browser"]`;

function turn(id: string, role: ChatTurn['role'], text: string): ChatTurn {
  return { id, role, no: 1, text };
}

function mapTurn(id: string, graph = source): ChatTurn {
  return turn(id, 'assistant', `Implementation complete.\n\n### Session decision map\n\`\`\`mermaid\n${graph}\n\`\`\``);
}

describe('latestSessionDecisionMap', () => {
  it('returns the latest complete decision graph with its source turn and captions', () => {
    const older = mapTurn('assistant-1', source.replace('Implementation is active', 'Earlier state'));
    const latest = mapTurn('assistant-2');

    expect(latestSessionDecisionMap([older, turn('user-2', 'user', 'Continue'), latest])).toEqual({
      turnId: 'assistant-2',
      source,
      previewSource: `flowchart TD
  T1["T1<br/>Choose the web renderer"]
  T1 --> P["Current<br/>Implementation is active"]
  P --> N["Next<br/>Verify in a browser"]`,
      current: 'Implementation is active',
      next: 'Verify in a browser',
    });
  });

  it('ignores unrelated Mermaid diagrams and inexact headings', () => {
    const turns = [
      turn('assistant-1', 'assistant', '```mermaid\nflowchart TD\n  A --> B\n```'),
      turn('assistant-2', 'assistant', '## Session decision map\n```mermaid\nflowchart TD\n  A --> B\n```'),
    ];

    expect(latestSessionDecisionMap(turns)).toBeUndefined();
  });

  it('keeps the previous complete graph while a new map is incomplete or invalid', () => {
    const previous = mapTurn('assistant-1');
    const streaming = turn('assistant-2', 'assistant', '### Session decision map\n```mermaid\nflowchart TD\n  G --> P');
    const invalid = turn('assistant-3', 'assistant', '### Session decision map\n```mermaid\nsequenceDiagram\n  A->>B: hello\n```');

    expect(latestSessionDecisionMap([previous, streaming])?.turnId).toBe('assistant-1');
    expect(latestSessionDecisionMap([previous, invalid])?.turnId).toBe('assistant-1');
  });

  it('clears the map when the latest explicit state has no active decision map', () => {
    const previous = mapTurn('assistant-1');
    const inactive = turn('assistant-2', 'assistant', '### Session decision map\nNo active decision map.');

    expect(latestSessionDecisionMap([previous, inactive])).toBeUndefined();
  });

  it('supports optional captions, CRLF input, and escaped label text', () => {
    const graph = `flowchart TD\n  P["Current<br/>Use &quot;web&quot; &amp; local state"] --> N["Next<br/>Ship"]`;
    const result = latestSessionDecisionMap([turn('assistant-1', 'assistant', `### Session decision map\r\n\`\`\`mermaid\r\n${graph.replaceAll('\n', '\r\n')}\r\n\`\`\``)]);

    expect(result?.current).toBe('Use "web" & local state');
    expect(result?.next).toBe('Ship');
    expect(latestSessionDecisionMap([mapTurn('assistant-2', 'flowchart TD\n  A --> B')])).toEqual({
      turnId: 'assistant-2',
      source: 'flowchart TD\n  A --> B',
      previewSource: 'flowchart TD\n  A --> B',
      current: undefined,
      next: undefined,
    });
  });
});

describe('sessionDecisionMapPreview', () => {
  it('keeps only the latest three decision turns and branches reachable from them', () => {
    const graph = `flowchart TD
      G["Goal"] --> T1["T1<br/>First"]
      T1 --> T2{"T2<br/>Second"}
      T2 -->|Accepted| A1["Old alternative"]
      A1 --> T3["T3<br/>Third"]
      T2 -. Deferred .-> D1["Old deferred"]
      T3 --> T4{"T4<br/>Fourth"}
      T4 -->|Accepted| A2["Current alternative"]
      A2 --> T5["T5<br/>Fifth"]
      T4 -. Open .-> O1["Current open item"]
      T5 --> P["Current<br/>Working"]
      P --> N["Next<br/>Test"]`;
    const preview = sessionDecisionMapPreview(graph);

    expect(preview).toContain('T3<br/>Third');
    expect(preview).toContain('T4<br/>Fourth');
    expect(preview).toContain('T5<br/>Fifth');
    expect(preview).toContain('Current alternative');
    expect(preview).toContain('Current open item');
    expect(preview).toContain('Current<br/>Working');
    expect(preview).toContain('Next<br/>Test');
    expect(preview).not.toContain('Goal');
    expect(preview).not.toContain('T1<br/>First');
    expect(preview).not.toContain('T2<br/>Second');
    expect(preview).not.toContain('Old alternative');
    expect(preview).not.toContain('Old deferred');
  });

  it('leaves graphs without turn nodes unchanged', () => {
    const graph = 'flowchart TD\n  G --> P\n  P --> N';
    expect(sessionDecisionMapPreview(graph)).toBe(graph);
  });
});

describe('latestDecisionMapHeading', () => {
  it('selects the latest exact map heading so long source turns reveal the graph itself', () => {
    document.body.innerHTML = `
      <h3>Session decision map</h3>
      <h3>Unrelated heading</h3>
      <h3>Session decision map</h3>
      <h3>session decision map</h3>`;

    expect(latestDecisionMapHeading(document)).toBe(document.querySelectorAll('h3')[2]);
  });
});
