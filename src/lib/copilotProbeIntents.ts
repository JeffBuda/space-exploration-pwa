/**
 * Read-only probe intents: asking about one flying probe. Pure data, merged into the catalog's
 * `INTENTS`. Each one answers through `copilotProbeParser`, so none of them ever proposes a change.
 * The probe summary is `check_probes` in the catalog, not an intent here.
 */
export const PROBE_INTENTS = [
  {
    id: 'probe_status_one',
    examples: ['status of probe {probe}', 'probe {probe} status', 'status of this probe'],
    aliases: [],
    optionalSlots: ['probe'],
    readOnly: true,
    commandKind: 'probe_detail',
  },
  {
    id: 'probe_findings',
    examples: [
      'what has probe {probe} found',
      'what did probe {probe} find',
      'what has this probe found',
    ],
    aliases: [],
    optionalSlots: ['probe'],
    readOnly: true,
    commandKind: 'probe_detail',
  },
  {
    id: 'probe_route',
    examples: [
      'where has probe {probe} been',
      'where did probe {probe} go',
      'where has this probe been',
    ],
    aliases: [],
    optionalSlots: ['probe'],
    readOnly: true,
    commandKind: 'probe_detail',
  },
  {
    id: 'probe_range',
    examples: [
      'how much fuel does probe {probe} have left',
      'how much range does probe {probe} have left',
      'how much fuel does this probe have left',
    ],
    aliases: [],
    optionalSlots: ['probe'],
    readOnly: true,
    commandKind: 'probe_detail',
  },
] as const;
