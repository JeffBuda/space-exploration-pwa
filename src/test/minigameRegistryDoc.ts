import type { MinigameBinding } from '@/engine/minigames/bind';

const cell = (text: string): string => text.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');

function paramTable(binding: MinigameBinding): string {
  const rows = binding.params.map(
    (spec) =>
      `| \`${spec.id}\` | ${cell(spec.label)} | ${cell(spec.unit)} | ${String(spec.min)} to ${String(spec.max)} | ${String(spec.default)} | ${cell(spec.effect)} |`
  );
  return [
    '| Parameter | Label | Unit | Range | Default | Effect |',
    '| --- | --- | --- | --- | ---: | --- |',
    ...rows,
  ].join('\n');
}

function section(binding: MinigameBinding): string {
  const facts = [
    `- Title: ${binding.presentation?.title ?? binding.kind}`,
    `- Archetype: ${binding.archetype}`,
    `- Triggers: ${binding.triggers.length > 0 ? binding.triggers.join(', ') : 'none (started from the debug tools)'}`,
    `- Screen phase: ${binding.phase}`,
    `- Sim revision: ${String(binding.simRevision)}`,
    `- Length: ${String(binding.maxSteps)} steps`,
    `- Input budget: ${String(binding.inputBudget.maxEvents)} events of up to ${String(binding.inputBudget.arity)} integers`,
    `- d100 assist: succeeds at ${String(binding.assistThreshold)} or more`,
  ];
  return [`## ${binding.kind}`, '', ...facts, '', paramTable(binding)].join('\n');
}

/** The generated registry page (docs/minigames/REGISTRY.md): one section per game, with its parameters. */
export function renderRegistryMarkdown(bindings: readonly MinigameBinding[]): string {
  return [
    '# Minigame registry',
    '',
    'Generated from the defs by `src/minigames/index.test.ts`; run `UPDATE_DOCS=1 npx vitest run src/minigames/index.test.ts` after changing a def or a parameter.',
    '',
    bindings.map(section).join('\n\n'),
    '',
  ].join('\n');
}
