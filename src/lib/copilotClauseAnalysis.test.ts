/**
 * US-CP-05: one shared clause analysis, wrong-target rejection on subjectless
 * commands, decimal-safe splitting, proposal audit telemetry, and the StarBot
 * Debug log entries a submitted line produces.
 */
import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { analyzeClause } from './copilotClauseAnalysis';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand, SELF_LOCATION_ALIASES } from './shipCopilotParser';

const state = buildCopilotState();

describe('single-pass clause analysis', () => {
  it('shares one extraction between the analysis and the proposal built from it', () => {
    const { analysis } = analyzeClause('mine iron', state);
    const proposal = parseCopilotCommand('mine iron', state);
    expect(proposal?.clauseAnalysis).toBeDefined();
    expect(proposal?.entities).toBe(proposal?.clauseAnalysis?.extracted.entities);
    expect(analysis.rawTokens).toContain('iron');
    expect(proposal?.clauseAnalysis?.rawTokens).toEqual(analysis.rawTokens);
  });

  it('records classifier telemetry on a verb-built proposal', () => {
    const proposal = parseCopilotCommand('mine iron', state);
    expect(proposal?.audit?.selectedIntentId).toBe('mine_element');
    expect(proposal?.audit?.selectionPath).toBe('classifier');
    expect(proposal?.audit?.score).toBeGreaterThan(0);
    expect(proposal?.audit?.resolvedVia).toBe('exact');
  });

  it('records classifier telemetry on a verb-read command', () => {
    const proposal = parseCopilotCommand('status', state);
    expect(proposal?.audit?.selectedIntentId).toBe('check_status');
    expect(proposal?.audit?.selectionPath).toBe('classifier');
  });

  it('records pre-parser telemetry on a contract-detector clause', () => {
    const proposal = parseCopilotCommand('list contracts', state);
    expect(proposal?.audit?.selectedIntentId).toBe('list_contracts');
    expect(proposal?.audit?.selectionPath).toBe('pre_parser');
  });
});

describe('wrong-target rejection on subjectless commands', () => {
  it('rejects an unknown target instead of scanning the current system', () => {
    const proposal = parseCopilotCommand('scan Ghost', state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toBe('Unknown or unrevealed target "Ghost".');
  });

  it('rejects a revealed but non-current target with a scope message', () => {
    const proposal = parseCopilotCommand('status Kepler-186', state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('Kepler-186');
    expect(proposal?.rejection).toContain('current location');
  });

  it('rejects an unknown landing target', () => {
    const proposal = parseCopilotCommand('land UnknownWorld', state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toBe('Unknown or unrevealed target "UnknownWorld".');
  });

  it('accepts self-referential modifiers', () => {
    for (const input of ['scan here', 'scan system', 'scan current system', 'scan this system']) {
      expect(parseCopilotCommand(input, state)?.command?.kind, input).toBe('scan');
    }
    expect(SELF_LOCATION_ALIASES.has('here')).toBe(true);
    expect(SELF_LOCATION_ALIASES.has('current')).toBe(true);
  });
});

describe('decimal-safe clause splitting', () => {
  it('does not split "wait 2.5 minutes" mid-number', () => {
    const proposal = parseCopilotCommand('wait 2.5 minutes', state);
    expect(proposal?.clause).toBe('wait 2.5 minutes');
    expect(proposal?.command?.kind).toBe('wait');
  });
});

describe('StarBot audit entries from a submitted line', () => {
  const submit = (input: string) =>
    submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 1_000, () => 0.5);

  it('carries the error for a rejected target', () => {
    const step = submit('scan Ghost');
    expect(step.auditEntries).toHaveLength(1);
    expect(step.auditEntries?.[0].inputText).toBe('scan Ghost');
    expect(step.auditEntries?.[0].commandKind).toBeNull();
    expect(step.auditEntries?.[0].error).toBe('Unknown or unrevealed target "Ghost".');
  });

  it('carries the mapped command and telemetry for a clean clause', () => {
    const step = submit('status');
    expect(step.auditEntries).toHaveLength(1);
    expect(step.auditEntries?.[0].commandKind).toBe('status');
    expect(step.auditEntries?.[0].error).toBeNull();
    expect(step.auditEntries?.[0].readOnly).toBe(true);
    expect(step.auditEntries?.[0].selectedIntentId).toBe('check_status');
  });

  it('produces one entry per clause of a compound line', () => {
    const step = submit('scan Ghost and status');
    expect(step.auditEntries).toHaveLength(2);
    expect(step.auditEntries?.[0].error).toBe('Unknown or unrevealed target "Ghost".');
    expect(step.auditEntries?.[1].commandKind).toBe('status');
    expect(step.auditEntries?.[1].error).toBeNull();
  });
});
