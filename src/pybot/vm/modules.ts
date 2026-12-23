import { enumMemberValue, isEnumModule } from '../check/enums';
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
import { strValue, type Value } from './values';

const VIRTUAL_SUBMODULES: readonly string[] = Object.freeze([
  'pybot.telemetry',
  'pybot.sensors',
  'pybot.nav',
  'pybot.log',
  'pybot.memory',
  'pybot.debug',
]);

/** True when `module.attr` refers to a dynamic host state record (`pybot.state.*`, `pybot.v1.*`, or `pybot.<host_record>`). */
export function isStateMember(module: string, attr: string): boolean {
  const canonical = canonicalModuleName(module);
  if (canonical === 'pybot.state' || canonical === 'pybot.v1') {
    return HOST_GLOBALS.includes(attr);
  }
  return canonical === 'pybot' && HOST_GLOBALS.includes(attr) && attr !== 'memory';
}

function pybotRootMember(attr: string): Value | undefined {
  if (isPyBotSubmodule(attr)) {
    return { type: 'module', name: canonicalModuleName(`pybot.${attr}`) };
  }
  const child = submoduleOf('pybot', attr);
  if (child !== undefined) {
    return { type: 'module', name: canonicalModuleName(child) };
  }
  if (isVerbName(attr)) {
    return { type: 'builtin', name: attr };
  }
  return preludeMember(attr);
}

function pybotV1Member(attr: string): Value | undefined {
  const child = submoduleOf('pybot.v1', attr);
  if (child !== undefined) {
    return { type: 'module', name: canonicalModuleName(child) };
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
  const canonical = isFluentNotesModule(module) ? 'pybot.v1.notes' : module;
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
  const canonical = canonicalModuleName(module);
  if (canonical === 'pybot.v1') {
    return pybotV1Member(attr);
  }
  if (isEnumModule(canonical)) {
    const literal = enumMemberValue(canonical, attr);
    return literal === undefined ? undefined : strValue(literal);
  }
  const child = submoduleOf(canonical, attr);
  if (child !== undefined) {
    return { type: 'module', name: canonicalModuleName(child) };
  }
  const builtin = pybotBuiltinSubmoduleMember(canonical, attr);
  if (builtin !== undefined) {
    return builtin;
  }
  return canonical === 'pybot.helpers' ? pybotHelperMember(attr) : fluentMember(canonical, attr);
}

/**
 * A static member of a whitelisted module PyBot runs: math, random, pybot, `pybot.v1` PlayKit
 * (enums, domain namespaces, helpers, verbs, queries), and Phase 1 probe submodules.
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
