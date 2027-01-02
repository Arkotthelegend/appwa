const mathLineHtmlPattern = /<div\s+class=["']math-line["']\s*>|<\/div>|<br\s*\/?>/gi;
const displayBracketPattern = /\\\[([\s\S]*?)\\\]/g;
const inlineParenPattern = /\\\(([\s\S]*?)\\\)/g;
const legacyPhysicsPattern = /\\(?:vec\{[A-Za-z]\}(?:_[a-zA-Z])?|Delta\s+[A-Za-z])/g;
const mathSpanDetectPattern = /(?:\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
const mathBlockReplacePattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g;
const fillBlankInMathPattern = /_{2,}/g;

export function hasMathSyntax(text: string): boolean {
  if (!text) return false;
  if (mathSpanDetectPattern.test(text)) return true;
  if (text.includes('\\')) {
    legacyPhysicsPattern.lastIndex = 0;
    return legacyPhysicsPattern.test(text);
  }
  return false;
}

export function normalizeFormulaMarkdown(text: string): string {
  if (!text) return text;
  let normalized = text.replace(mathLineHtmlPattern, '\n');
  normalized = normalized.replace(displayBracketPattern, (_match, inner: string) => `\n$$\n${inner.trim()}\n$$\n`);
  normalized = normalized.replace(inlineParenPattern, (_match, inner: string) => {
    const trimmed = inner.trim();
    return trimmed ? `$${trimmed}$` : '';
  });
  if (!normalized.includes('$') && normalized.includes('\\')) {
    normalized = normalized.replace(legacyPhysicsPattern, (expr) => `$${expr}$`);
  }
  normalized = normalized.replace(mathBlockReplacePattern, (segment) =>
    segment.replace(fillBlankInMathPattern, '\\underline{\\phantom{000}}'),
  );
  return normalized;
}
