import type { ChatTurn } from '@moonshot-ai/app-core/client/types';

export interface SessionDecisionMap {
  readonly turnId: string;
  readonly source: string;
  readonly previewSource: string;
  readonly current?: string;
  readonly next?: string;
}

type DecisionMapSection =
  | { readonly kind: 'none' }
  | { readonly kind: 'inactive' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'map'; readonly source: string };

const HEADING = '### Session decision map';
const INACTIVE = 'No active decision map.';

function sectionFromTurn(turn: ChatTurn): DecisionMapSection {
  const lines = turn.text.replaceAll('\r\n', '\n').split('\n');
  const headingIndex = lines.findIndex((line) => line === HEADING);
  if (headingIndex === -1) return { kind: 'none' };

  let index = headingIndex + 1;
  while (lines[index]?.trim() === '') index++;
  if (lines[index]?.trim() === INACTIVE) return { kind: 'inactive' };
  if (lines[index]?.trim() !== '```mermaid') return { kind: 'invalid' };

  const start = ++index;
  while (index < lines.length && lines[index]?.trim() !== '```') index++;
  if (index === lines.length) return { kind: 'invalid' };

  const source = lines.slice(start, index).join('\n').trim();
  if (!source.startsWith('flowchart TD\n') && source !== 'flowchart TD') return { kind: 'invalid' };
  return { kind: 'map', source };
}

function nodeCaption(source: string, id: 'P' | 'N'): string | undefined {
  const match = source.match(new RegExp(`(?:^|\\s)${id}(?:\\["([^"]+)"\\]|\\{"([^"]+)"\\})`, 'm'));
  const label = match?.[1] ?? match?.[2];
  if (label === undefined) return undefined;
  const lines = label.split('<br/>').map((line) => line.trim()).filter(Boolean);
  const caption = lines[0]?.toLowerCase().startsWith(id === 'P' ? 'current' : 'next')
    ? lines.slice(1)
    : lines;
  return caption.join(' · ').replaceAll('&quot;', '"').replaceAll('&amp;', '&') || undefined;
}

interface GraphStatement {
  readonly text: string;
  readonly sourceId?: string;
  readonly targetId?: string;
}

function graphStatement(line: string): GraphStatement {
  const arrow = line.match(/\s(?:-->|-.+?\.->)\s/);
  if (!arrow || arrow.index === undefined) {
    return { text: line, sourceId: line.match(/^\s*([A-Za-z]\w*)/)?.[1] };
  }
  const left = line.slice(0, arrow.index);
  const right = line.slice(arrow.index + arrow[0].length).replace(/^\|[^|]*\|\s*/, '');
  return {
    text: line,
    sourceId: left.match(/^\s*([A-Za-z]\w*)/)?.[1],
    targetId: right.match(/^\s*([A-Za-z]\w*)/)?.[1],
  };
}

export function sessionDecisionMapPreview(source: string): string {
  const [declaration, ...lines] = source.split('\n');
  const statements = lines.filter((line) => line.trim() !== '').map(graphStatement);
  const turnIds = statements.flatMap((statement) => {
    const match = statement.text.match(/\bT(\d+)(?=\s*[[{])/g) ?? [];
    return match.map((id) => ({ id, number: Number(id.slice(1)) }));
  }).toSorted((left, right) => right.number - left.number);
  const latestTurns = new Set(turnIds.slice(0, 3).map((turn) => turn.id));
  if (latestTurns.size === 0) return source;

  const reachable = new Set(latestTurns);
  let changed = true;
  while (changed) {
    changed = false;
    for (const statement of statements) {
      if (!statement.sourceId || !statement.targetId || !reachable.has(statement.sourceId)) continue;
      if (reachable.has(statement.targetId)) continue;
      reachable.add(statement.targetId);
      changed = true;
    }
  }

  const retained = statements.filter((statement) => {
    if (!statement.sourceId) return false;
    if (/^T\d+$/.test(statement.sourceId) && !latestTurns.has(statement.sourceId)) return false;
    if (!reachable.has(statement.sourceId)) return false;
    return statement.targetId === undefined || reachable.has(statement.targetId);
  });
  const definitions = [...latestTurns].flatMap((id) => {
    const definition = statements.map((statement) =>
      statement.text.match(new RegExp(`${id}(?:\\["[^"]*"\\]|\\{"[^"]*"\\})`))?.[0],
    ).find((value) => value !== undefined);
    return definition !== undefined && !retained.some((statement) => statement.text.includes(definition))
      ? [`  ${definition}`]
      : [];
  });
  return [declaration, ...definitions, ...retained.map((statement) => statement.text)].join('\n');
}

export function latestDecisionMapHeading(root: ParentNode): HTMLHeadingElement | undefined {
  return [...root.querySelectorAll('h3')].findLast((heading) => heading.textContent?.trim() === HEADING.slice(4));
}

export function latestSessionDecisionMap(turns: readonly ChatTurn[]): SessionDecisionMap | undefined {
  for (let index = turns.length - 1; index >= 0; index--) {
    const turn = turns[index]!;
    if (turn.role !== 'assistant') continue;
    const section = sectionFromTurn(turn);
    if (section.kind === 'inactive') return undefined;
    if (section.kind !== 'map') continue;
    return {
      turnId: turn.id,
      source: section.source,
      previewSource: sessionDecisionMapPreview(section.source),
      current: nodeCaption(section.source, 'P'),
      next: nodeCaption(section.source, 'N'),
    };
  }
  return undefined;
}
