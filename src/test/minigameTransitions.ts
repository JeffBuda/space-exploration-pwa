import type { MinigameBinding } from '@/engine/minigames/bind';

/** The generated transition diagram (docs/minigames/TRANSITIONS.md), one Mermaid chart per minigame. */
export function renderTransitionsMarkdown(bindings: readonly MinigameBinding[]): string {
  const sections = bindings.map((binding) => {
    const edges = binding.transitions.map(({ from, to, on }) => `  ${from} --> ${to}: ${on}`);
    return [`## ${binding.kind}`, '', '```mermaid', 'stateDiagram-v2', ...edges, '```'].join('\n');
  });
  return [
    '# Minigame transitions',
    '',
    'Generated from each sim by `registry.test.ts`; run `UPDATE_DOCS=1 npx vitest run registry` after changing a sim.',
    '',
    sections.join('\n\n'),
    '',
  ].join('\n');
}
