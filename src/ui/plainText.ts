/** Discord markup that would otherwise be drawn literally on a canvas. */
const MARKUP = /<a?:[a-zA-Z0-9_~]+:\d+>|<@[!&]?\d+>|<#\d+>|<t:\d+(?::[tTdDfFR])?>|@(?:everyone|here)/g;
/** Unicode pictographs: no emoji font on the host means these draw as tofu or vanish. */
const PICTOGRAPHIC = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu;
/** Variation selectors and joiners left behind once the pictograph itself is gone. */
const JOINERS = /\uFE0F|\u200D|\u20E3/g;
const LEADING_SEPARATOR = /^[\s|•·:;,\-/–—]+/;

/**
 * Role names and stored strings often carry emoji (`<:crown:123>`, `✅`) or a leading `|`.
 * On a canvas those render as raw text or disappear, so reduce everything to words.
 */
export function plain(text: string): string {
  return text
    .replace(MARKUP, '')
    .replace(PICTOGRAPHIC, '')
    .replace(JOINERS, '')
    .replace(/\s+/g, ' ')
    .replace(LEADING_SEPARATOR, '')
    .trim();
}
