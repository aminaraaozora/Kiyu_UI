/** Discord markup that would otherwise be drawn literally on a canvas. */
const MARKUP = /<a?:[a-zA-Z0-9_~]+:\d+>|<@[!&]?\d+>|<#\d+>|<t:\d+(?::[tTdDfFR])?>|@(?:everyone|here)/g;
const LEADING_SEPARATOR = /^[\s|•·:;,\-/–—]+/;

/**
 * Discord markup cannot be drawn (`<:crown:123>` would show as text), so strip it. Unicode
 * emoji stay: the card font stack ends in Twemoji, which paints them in colour.
 */
export function plain(text: string): string {
  return text
    .replace(MARKUP, '')
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(LEADING_SEPARATOR, '')
    .trim();
}

/**
 * Text that must reach the canvas untouched: role names keep their separators, diacritics
 * and unicode emoji. Only runs of whitespace are collapsed, which no name depends on.
 */
export function verbatim(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
