import type { AliasCode } from '../codes';
import type { Detail, MessageSpec } from '../messageSpec';

function spec(text: (detail: Detail) => string): MessageSpec {
  return { text, ladder: null };
}

/** The fix every message offers: a copy is a new list or dict, so nothing else can hold it. */
function copyOf(name: string): string {
  return `${name}_copy = list(${name}) (or dict(${name}))`;
}

const CANNOT_MATCH = 'PyBot copies a list or dict on every change, so it cannot match that.';

/**
 * Plain-English refusals for a program in which a list or dict that Python changes in place could also be reached
 * another way (LANGUAGE.md section 3, PB-125, PB-126). Each names the offending name or path and a fix that Check accepts.
 */
export const ALIAS_MESSAGES: Readonly<Record<AliasCode, MessageSpec>> = Object.freeze({
  'alias.parameter': spec(
    ({ subject }) =>
      `${subject} is a parameter, so changing it in place would also change the list or dict the caller passed in. ${CANNOT_MATCH} Copy it first, for example ${copyOf(subject)}, and change the copy.`
  ),
  'alias.module_level': spec(
    ({ subject }) =>
      `${subject} is defined outside this def, so other code may read the same list or dict. ${CANNOT_MATCH} Copy it first, for example ${copyOf(subject)}, and change the copy.`
  ),
  'alias.shared': spec(
    ({ subject, extra }) =>
      `${subject} could be the same list or dict as ${extra}, so Python would show a change through ${subject} there too. ${CANNOT_MATCH} Copy it first, for example ${copyOf(subject)}, and change the copy.`
  ),
  'alias.augment': spec(
    ({ subject, extra }) =>
      `${subject} += ... changes ${subject} in place if it holds a list, and ${subject} ${extra}. ${CANNOT_MATCH} Write ${subject} = ${subject} + ... instead: it gives the same answer for a number, text or tuple, and builds a new list for a list.`
  ),
  'alias.escapes': spec(
    ({ subject, extra }) =>
      `${subject} is kept a second time here (stored, passed on or returned inside a bigger value), but it is changed in place on line ${extra}. Python would show that change through both. ${CANNOT_MATCH} Keep a copy instead, for example list(${subject}) (or dict(${subject})).`
  ),
  'alias.nested': spec(
    ({ subject, extra }) =>
      `${extra} is stored inside ${subject}, so changing it in place would also change what ${subject} holds. ${CANNOT_MATCH} Write the whole new value back instead, for example ${subject}[i] = ${subject}[i] + [value].`
  ),
  'alias.loop': spec(
    ({ subject, extra }) =>
      `${subject} is changed inside the for loop on line ${extra} that is still reading it. Python's loop would see the change and PyBot's would not. Loop over a copy instead, for example for item in list(${subject}):.`
  ),
  'alias.order': spec(
    ({ subject }) =>
      `${subject} is read and changed in the same statement, so the answer could depend on the order Python evaluates it in. Put the change on a line of its own.`
  ),
  'alias.unnamed': spec(
    () =>
      'PyBot changes a list or dict in place only through a plain name, as in items.append(1), or through memory. To update one inside another value, write the whole new value back, for example d[key] = d[key] + [value].'
  ),
  'alias.memory_value': spec(
    ({ subject }) =>
      `${subject} is also changed in place elsewhere in this script, so the value stored here must be a new one, not a name or item that something else could share. Store a copy, for example ${subject} = list(value).`
  ),
  'alias.memory_read': spec(
    ({ subject }) =>
      `${subject} is changed in place elsewhere in this script, so reading it into another name or value here would keep a second reference to it. Use a copy instead, for example list(${subject}) (or dict(${subject})).`
  ),
  'alias.memory_bare': spec(
    () =>
      'memory cannot be assigned, passed or returned as a whole, because that would keep a second reference to everything in it. Read and write one key at a time, as in memory["count"].'
  ),
  'alias.memory_method': spec(
    ({ subject }) =>
      `${subject} cannot be used while this script changes a list or dict stored in memory in place, because it would keep a second reference to it. Read and write one key at a time instead, as in memory["count"] = value.`
  ),
});
