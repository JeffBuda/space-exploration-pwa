/**
 * Read-only probe intents: asking about one probe, or listing probes. Pure data, merged into the
 * catalog's `INTENTS`. Each one answers through `copilotProbeParser`, so none of them ever proposes
 * a change. The probe summary is `check_probes` in the catalog, not an intent here. The questions
 * added with probe names (where, logs, launch facts, lists) are `exactOnly`: only their own parser
 * reaches them, so their words cannot change how any other sentence is read.
 */
/** Fields shared by every probe intent: no aliases, a probe slot, read-only, drill-down command. */
const probeIntentBase = {
  aliases: [],
  optionalSlots: ['probe'],
  readOnly: true,
  commandKind: 'probe_detail',
} as const;

/** Fields shared by the exact-only probe intents. */
const probeExactBase = { aliases: [], readOnly: true, exactOnly: true } as const;

export const PROBE_INTENTS = [
  {
    id: 'probe_status_one',
    examples: ['status of probe {probe}', 'probe {probe} status', 'status of this probe'],
    ...probeIntentBase,
  },
  {
    id: 'probe_findings',
    examples: [
      'what has probe {probe} found',
      'what did probe {probe} find',
      'what has this probe found',
    ],
    ...probeIntentBase,
  },
  {
    id: 'probe_route',
    examples: [
      'where has probe {probe} been',
      'where did probe {probe} go',
      'where has this probe been',
    ],
    ...probeIntentBase,
  },
  {
    id: 'probe_range',
    examples: [
      'how much fuel does probe {probe} have left',
      'how much range does probe {probe} have left',
      'how much fuel does this probe have left',
    ],
    ...probeIntentBase,
  },
  {
    id: 'probe_catalog',
    examples: ['probe {probe} catalog', 'catalog of probe {probe}', 'catalog of this probe'],
    ...probeIntentBase,
  },
  {
    id: 'probe_fault',
    examples: ['probe {probe} fault', 'fault of probe {probe}', 'is probe {probe} faulted'],
    ...probeIntentBase,
  },
  {
    id: 'probe_where',
    examples: ['where is Magellan-1', 'where is probe {probe}', 'find Magellan-1'],
    optionalSlots: ['probe'],
    commandKind: 'probe_detail',
    ...probeExactBase,
  },
  {
    id: 'probe_logs',
    examples: ['logs of Magellan-1', 'logs of probe {probe}', 'what did Magellan-1 log'],
    optionalSlots: ['probe'],
    commandKind: 'probe_detail',
    ...probeExactBase,
  },
  {
    id: 'probe_launch_facts',
    examples: [
      'launch facts of Magellan-1',
      'launch facts of probe {probe}',
      'where was Magellan-1 launched from',
    ],
    optionalSlots: ['probe'],
    commandKind: 'probe_detail',
    ...probeExactBase,
  },
  {
    id: 'probe_list',
    examples: ['list lost probes', 'how many probes are flying', 'which probes have lost contact'],
    commandKind: 'probe_list',
    ...probeExactBase,
  },
  {
    id: 'probe_found_element',
    examples: ['which probes found iron', 'which probes found hydrogen', 'who found gold'],
    commandKind: 'probe_list',
    ...probeExactBase,
  },
] as const;
