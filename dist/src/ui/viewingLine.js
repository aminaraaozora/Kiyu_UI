import { t } from '../core/i18n.js';
import { emo } from './emoji.js';
/**
 * Header sent before the card is drawn, so a command answers in a round trip instead of
 * waiting on the render. Same shape as Tatsu's "Viewing rank card • [ name ] • 2".
 */ export function viewingLine(locale, kind, name, level) {
    const label = t(locale, kind === 'level' ? 'card.viewingLevel' : 'card.viewingProfile');
    const icon = emo(kind === 'level' ? 'trophy' : 'author');
    return `> **${label} • [** ${name} **]** **•** \`LV ${level}\` ${icon}`.trimEnd();
}
