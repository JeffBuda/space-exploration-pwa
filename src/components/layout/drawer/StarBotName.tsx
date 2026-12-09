/** The StarBot name with a robot-face glyph. The glyph is decorative, so screen readers skip it. */
export function StarBotName() {
  return (
    <span className="inline-flex items-center gap-1 leading-none">
      <span aria-hidden="true">🤖</span>
      <span>StarBot</span>
    </span>
  );
}
