import { enumMemberValue, isEnumModule } from '../check/enums';
import {
  canonicalModuleName,
  HOST_GLOBALS,
  HOST_SERVICE_MEMBERS,
  isFluentNotesModule,
  membersOf,
  submoduleOf,
} from '../check/names';
import { isVerbName } from '../verbs/table';
import { fluentMember } from './fluentPrelude';
import { moduleMember as mathMember } from './mathModule';
import { preludeMember } from './prelude';
import { randomMemberName } from './random/randomTable';
import { lookup } from '../../lib/records';
import { strValue, type Value } from './values';

const VIRTUAL_SUBMODULES: readonly string[] = Object.freeze(['pybot.v1.debug']);

/** True when `module.attr` refers to a dynamic host state record (`pybot.v1.<host_record>`). */
export function isStateMember(module: string, attr: string): boolean {
  return canonicalModuleName(module) === 'pybot.v1' && HOST_GLOBALS.includes(attr);
}

function hostRootMember(attr: string): Value | undefined {
  const name = `host.${attr}`;
  return lookup(HOST_SERVICE_MEMBERS, name) === undefined ? undefined : { type: 'module', name };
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
  return undefined;
}

function pybotSubmoduleMember(module: string, attr: string): Value | undefined {
  const canonical = canonicalModuleName(module);
  if (canonical === 'pybot.v1') {
    return pybotV1Member(attr);
  }
  if (canonical === 'pybot.v1.enums') {
    const enumModule = `pybot.v1.${attr}`;
    return isEnumModule(enumModule) ? { type: 'module', name: enumModule } : undefined;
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
  return fluentMember(canonical, attr);
}

/**
 * A static member of a module PyBot runs: math, random, `pybot.v1` PlayKit (enums, domain namespaces, helpers, verbs,
 * queries), and the probe services the prelude reaches through its internal `host` root (never importable).
 */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module === 'host') {
    return hostRootMember(attr);
  }
  if (module.startsWith('host.')) {
    return virtualBuiltin(module, attr);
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
