import { PROBE_VM_LIMITS } from '../limits';
import type { VmOptions } from '../vm/debugTypes';
import {
  runEntityScript,
  type CommandValue,
  type EntityRunResult,
  type EntityRunSpec,
  type EntityRunState,
} from './entityRun';
import {
  probeApiOf,
  probeHostOf,
  type ProbeBodySnapshot,
  type ProbeEdgeSnapshot,
  type ProbeHostContext,
} from './probeRecords';

export {
  probeApiOf,
  probeHostOf,
  type ProbeBodySnapshot,
  type ProbeEdgeSnapshot,
  type ProbeHostContext,
};

/** Persistent per-probe VM state passed into one turn evaluation. */
export type ProbeRunState = EntityRunState;

/** Action command returned by a probe script's `main()`. */
export type ProbeCommand =
  | { readonly kind: 'scan_system' }
  | { readonly kind: 'scan_body'; readonly bodyId: string }
  | { readonly kind: 'catalog_elements' }
  | { readonly kind: 'next_hop_toward'; readonly bearing: string };

function parseArgProbeCommand(verb: string, arg: unknown): ProbeCommand | 'rejected' {
  if (typeof arg !== 'string') {
    return 'rejected';
  }
  if (verb === 'scan_body') {
    return { kind: 'scan_body', bodyId: arg };
  }
  return verb === 'next_hop_toward' ? { kind: 'next_hop_toward', bearing: arg } : 'rejected';
}

function parseCommandValue(cmd: CommandValue): ProbeCommand | 'rejected' {
  if (cmd.verb === 'scan_system' && cmd.args.length === 0) {
    return { kind: 'scan_system' };
  }
  if (cmd.verb === 'catalog_elements' && cmd.args.length === 0) {
    return { kind: 'catalog_elements' };
  }
  return parseArgProbeCommand(cmd.verb, cmd.args[0]);
}

/** Pure result of executing one probe script turn. */
export type ProbeScriptRunResult = EntityRunResult<ProbeCommand>;

const PROBE_SPEC: Omit<EntityRunSpec<ProbeCommand>, 'host'> = Object.freeze({
  target: 'probe',
  label: 'Probes',
  limits: PROBE_VM_LIMITS,
  parseCommand: parseCommandValue,
});

/**
 * Pure entry point for executing one Recon Probe script turn under `PROBE_VM_LIMITS` (2,000 instructions,
 * 64 call frames, 10,000 allocations, 64 KB JSON memory) with strict fog-of-war non-leakage.
 */
export function runProbeScript(
  context: ProbeHostContext,
  source: string,
  state: ProbeRunState,
  options?: VmOptions
): ProbeScriptRunResult {
  return runEntityScript({ ...PROBE_SPEC, host: probeHostOf(context) }, source, state, options);
}
