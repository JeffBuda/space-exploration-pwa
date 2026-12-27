/** Naming one system in a map tool. A body stands for the system it orbits in, and a misspelling is fixed with a note, as every read does. */
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import { noteCorrection, type ParseContext } from './parseContext';
import { ambiguousText, findPlace } from './place';
import { systemName } from './sources/shared';
import type { Parsed } from './types';

export function resolveSystem(text: string, ctx: ParseContext): Parsed<string> {
  const hit = findPlace(text, ctx.state);
  if (hit.kind === 'none') {
    return { ok: false, error: `No system or body matches “${text}”. Try "debug find ${text}".` };
  }
  if (hit.kind === 'ambiguous') {
    return { ok: false, error: ambiguousText(text, hit.ids, ctx.state) };
  }
  const systemId = findBodyById(ctx.state, hit.id)?.systemId ?? hit.id;
  if (hit.via === 'typo') noteCorrection(ctx, text, systemName(ctx.state, systemId));
  return { ok: true, value: systemId };
}
