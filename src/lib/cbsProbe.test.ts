import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { runChatOnlyGame } from './copilotChatOnlyWin.test';

it('probe seed 53 to budget', { timeout: 600_000 }, () => {
  const o = runChatOnlyGame('53');
  const lines = o.transcript.split('\n');
  const head = JSON.stringify({ won: o.won, turns: o.turns, category: o.category, finalPhase: o.finalPhase, last: o.lastCopilotText.slice(0, 500) });
  writeFileSync('C:/Users/Jeff/AppData/Local/Temp/cbs-probe-53.txt', head + '\n---TAIL---\n' + lines.slice(-45).join('\n') + '\n---COUNTS---\n' + JSON.stringify({
    landerFails: (o.transcript.match(/back in orbit\. Say "land"/g) ?? []).length,
    proposals: (o.transcript.match(/Proceed\?/g) ?? []).length,
    codexMentions: (o.transcript.match(/Codex progress: (\d+) \/ 118/g) ?? []).slice(-1),
  }));
});
