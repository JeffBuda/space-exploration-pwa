/** Every limit PyBot enforces, in one place so a later tier can change them (PB-007, PB-053, PB-142). */
export const PYBOT_LIMITS = Object.freeze({
  /** Characters of source (PB-142: 32 KB). Code is ASCII outside strings and comments, so this is also bytes. */
  maxSourceChars: 32 * 1024,
  maxLines: 2_000,
  maxLineChars: 200,
  /** Depth of nested (, [ and {. The parser recurses once per level, so this bounds its stack. */
  maxBracketDepth: 32,
  /** Depth of indented blocks (LANGUAGE.md section 1). */
  maxBlockDepth: 16,
  /** lambda, yield, else and ** on one logical line. Each one can nest the parser once more. */
  maxRightNestedTokens: 32,
  /** Longest left-nested chain of one operator, call or subscript, so the AST depth stays bounded. */
  maxChain: 64,
});
