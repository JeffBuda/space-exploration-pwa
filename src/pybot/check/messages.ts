import { ALIAS_MESSAGES } from './alias/messages';
import type { AliasCode, DiagnosticCode, LadderStep, UnsupportedCode } from './codes';
import { membersOf } from './names';
import { type Detail, fixed, type MessageSpec } from './messageSpec';
import { UNSUPPORTED_MESSAGES } from './unsupportedMessages';

const OTHER_MESSAGES: Readonly<
  Record<Exclude<DiagnosticCode, UnsupportedCode | AliasCode>, MessageSpec>
> = Object.freeze({
  'assign.attribute': {
    text: ({ subject }: Detail) =>
      `You cannot assign to .${subject}. Game records are read-only, so store the value in a name or in memory instead.`,
    ladder: null,
  },
  'annotation.not_type': {
    text: ({ subject }: Detail) =>
      `${subject} is not a type PyBot can annotate with. Use int, float, str, bool, list, dict, tuple, None, a string enum such as Element, a union with |, or a subscript such as list[int].`,
    ladder: null,
  },
  too_large: fixed('This script is over 32 KB. Make it shorter.'),
  too_many_lines: fixed('This script is over 2,000 lines. Make it shorter.'),
  line_too_long: fixed('This line is over 200 characters. Break it into shorter lines.'),
  tab: fixed('Tab characters are not allowed. Use four spaces for each level of indent.'),
  control_character: fixed('This character is not allowed in a script.'),
  non_ascii: fixed('Only plain ASCII characters are allowed outside strings and comments.'),
  nesting: fixed(
    'Brackets are nested more than 32 levels deep. Split the expression into smaller steps.'
  ),
  block_nesting: fixed(
    'Blocks are nested more than 16 levels deep. Move the inner part into its own def.'
  ),
  unindent_mismatch: fixed('This indent does not match any level above it.'),
  too_deep: fixed('This chain of operators is longer than 64 steps. Split it into smaller steps.'),
  syntax: fixed(
    'This is not valid Python here. Check the spelling, brackets, colons and indentation.'
  ),
  'name.reserved': {
    text: ({ subject }: Detail) =>
      `${subject} is a game name and cannot be assigned. Choose another name.`,
    ladder: null,
  },
  'name.unavailable': {
    text: ({ subject }: Detail) => `${subject} is not available in PyBot v1.`,
    ladder: null,
  },
  'name.undefined': {
    text: ({ subject }: Detail) =>
      `${subject} is not defined. Check the spelling, or assign it before you use it.`,
    ladder: null,
  },
  'name.helper_not_imported': {
    text: ({ subject, extra }: Detail) => {
      const mod = extra === '' ? 'pybot.v1' : extra;
      return `${subject} comes from the ${mod} module. Add from ${mod} import ${subject} at the top of the script.`;
    },
    ladder: null,
  },
  'parameter.duplicate': {
    text: ({ subject }: Detail) => `The parameter ${subject} is used twice in this def.`,
    ladder: null,
  },
  'parameter.default_order': fixed(
    'Parameters with default values must come after parameters without defaults.'
  ),
  'top_level.not_allowed': fixed(
    'Only import, from ... import, def and constant assignments are allowed at the top level. Move this line into a def, such as main().'
  ),
  'top_level.not_constant': fixed(
    'A top-level assignment must give a constant, such as WARP_RESERVE = 5. Move this line into a def.'
  ),
  'main.missing': fixed(
    'A script needs def main(): with no parameters. The game calls main() on every run.'
  ),
  'main.not_def': fixed('main must be defined with def. Do not give the name main a value.'),
  'main.parameters': fixed('main() takes no parameters in PyBot. Remove them.'),
  'import.module': {
    text: ({ subject }: Detail) =>
      `Only math, random and pybot.v1 can be imported. ${subject} is not available.`,
    ladder: null,
  },
  'import.member': {
    text: ({ subject, extra }: Detail) =>
      `${extra} has no ${subject} in PyBot v1. Its names are: ${membersOf(extra).join(', ')}.`,
    ladder: null,
  },
  'import.not_top_level': fixed('Import at the top of the script, not inside a def.'),
  'import.wrong_target': {
    text: ({ subject, extra }: Detail) =>
      `${subject} is only available in ${extra} scripts, not in this script.`,
    ladder: null,
  },
  'compare.is_not_none': fixed('is and is not only work with None here, as in x is None.'),
  'call.round_arity': fixed('round takes exactly one argument in PyBot v1, as in round(x).'),
  'call.duplicate_keyword': {
    text: ({ subject }: Detail) => `The keyword argument ${subject} is passed twice in this call.`,
    ladder: null,
  },
  'lambda.capture_reassigned': {
    text: ({ subject }: Detail) =>
      `The lambda captures ${subject}, which is reassigned or bound in a loop. Bind ${subject} once before the lambda.`,
    ladder: 'L10',
  },
  'dict.key_type': {
    text: ({ subject }: Detail) =>
      `Dictionary keys must be str or int in PyBot. This key is ${subject}.`,
    ladder: null,
  },
  'control.break_outside_loop': fixed('break can only be used inside a for or while loop.'),
  'control.continue_outside_loop': fixed('continue can only be used inside a for or while loop.'),
  'iterator.kept': {
    text: ({ subject }: Detail) =>
      `${subject}() gives a one-time iterator. PyBot runs it only in a for loop, or directly inside list(), tuple(), dict(), sorted(), sum(), min(), max(), any(), all(), zip(), enumerate() or reversed().`,
    ladder: null,
  },
});

/** Every diagnostic code has its text and ladder pointer here, so no refusal can lack a message. */
const MESSAGES: Readonly<Record<DiagnosticCode, MessageSpec>> = Object.freeze({
  ...UNSUPPORTED_MESSAGES,
  ...OTHER_MESSAGES,
  ...ALIAS_MESSAGES,
});

export function messageOf(code: DiagnosticCode, detail: Detail): string {
  return MESSAGES[code].text(detail);
}

export function ladderOf(code: DiagnosticCode): LadderStep | null {
  return MESSAGES[code].ladder;
}
