import {
  canonicalModuleName,
  HOST_GLOBALS,
  isFluentNotesModule,
  isPyBotSubmodule,
  membersOf,
  submoduleOf,
} from '../check/names';
import { isQueryName } from '../queries/spec';
import { isVerbName } from '../verbs/table';
import { fluentMember } from './fluentPrelude';
import { moduleMember as mathMember } from './mathModule';
import { preludeMember } from './prelude';
import { randomMemberName } from './random/randomTable';
import type { Value } from './values';

const VIRTUAL_SUBMODULES: readonly string[] = Object.freeze([
  'pybot.telemetry',
  'pybot.sensors',
  'pybot.nav',
  'pybot.log',
  'pybot.memory',
  'pybot.debug',
]);

/** True when `module.attr` refers to a dynamic host state record (`pybot.state.*` or `pybot.<host_record>`). */
export function isStateMember(module: string, attr: string): boolean {
  if (module === 'pybot.state') {
    return HOST_GLOBALS.includes(attr);
  }
  return module === 'pybot' && HOST_GLOBALS.includes(attr) && attr !== 'memory';
}

function pybotRootMember(attr: string): Value | undefined {
  if (isPyBotSubmodule(attr)) {
    return { type: 'module', name: `pybot.${attr}` };
  }
  if (isVerbName(attr)) {
    return { type: 'builtin', name: attr };
  }
  return preludeMember(attr);
}

function pybotHelperMember(attr: string): Value | undefined {
  const helper = preludeMember(attr);
  return helper?.type === 'function' ? helper : undefined;
}

function virtualBuiltin(module: string, attr: string): Value | undefined {
  if (!membersOf(module).includes(attr)) {
    return undefined;
  }
  const canonical = isFluentNotesModule(module) ? 'pybot.fluent.v1.notes' : module;
  return { type: 'builtin', name: `${canonical}.${attr}` };
}

function pybotBuiltinSubmoduleMember(module: string, attr: string): Value | undefined {
  if (isFluentNotesModule(module) || VIRTUAL_SUBMODULES.includes(module)) {
    return virtualBuiltin(module, attr);
  }
  if (module === 'pybot.commands') {
    return isVerbName(attr) ? { type: 'builtin', name: attr } : undefined;
  }
  return module === 'pybot.queries' && isQueryName(attr)
    ? { type: 'builtin', name: attr }
    : undefined;
}

function pybotSubmoduleMember(module: string, attr: string): Value | undefined {
  const child = submoduleOf(module, attr);
  if (child !== undefined) {
    return { type: 'module', name: canonicalModuleName(child) };
  }
  const builtin = pybotBuiltinSubmoduleMember(module, attr);
  if (builtin !== undefined) {
    return builtin;
  }
  return module === 'pybot.helpers' ? pybotHelperMember(attr) : fluentMember(module, attr);
}

/**
 * A static member of a whitelisted module PyBot runs: math, random, pybot, Phase 1 pybot submodules,
 * and `pybot.fluent.v1` domain namespaces.
 */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module === 'pybot') {
    return pybotRootMember(attr);
  }
  if (module.startsWith('pybot.')) {
    return pybotSubmoduleMember(module, attr);
  }
  if (module === 'random') {
    const name = randomMemberName(attr);
    return name === undefined ? undefined : { type: 'builtin', name };
  }
  return mathMember(module, attr);
}
