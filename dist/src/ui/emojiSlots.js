import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { emojiImageById } from './emojiImages.js';
import { STARTER_EMOJIS } from '../core/emojiStarter.js';
export const SLOT_COUNT = 10;
const CUSTOM = /^<(a?):([a-zA-Z0-9_~]+):(\d+)>$/;
const BUNDLED = /^[a-z0-9_]{2,32}$/;
/** Default row: the ten emojis the bot uploads on boot. */ export const DEFAULT_SLOTS = STARTER_EMOJIS;
/** Pad or trim whatever is stored to exactly ten usable entries. */ export function normalizeSlots(stored) {
    const slots = [];
    for(let index = 0; index < SLOT_COUNT; index++){
        const value = stored?.[index]?.trim();
        slots.push(value && value.length > 0 ? value : DEFAULT_SLOTS[index] ?? '⭐');
    }
    return slots;
}
function bundledArt(name) {
    if (!BUNDLED.test(name)) return null;
    const path = resolve(process.cwd(), 'assets', 'emojis', 'generated', `${name}.png`);
    try {
        return existsSync(path) ? readFileSync(path) : null;
    } catch  {
        return null;
    }
}
/**
 * Turn one slot value into something the card can paint. A slot may hold a custom emoji
 * mention, the name of a bundled artwork, or any unicode glyph the user typed.
 */ export async function slotBadge(value) {
    const custom = CUSTOM.exec(value);
    if (custom) {
        const buffer = await emojiImageById(custom[3] ?? '');
        return buffer ?? null;
    }
    const local = bundledArt(value);
    if (local) return local;
    const glyph = value.trim();
    return glyph.length > 0 ? {
        glyph
    } : null;
}
export async function resolveSlots(stored) {
    const badges = await Promise.all(normalizeSlots(stored).map((value)=>slotBadge(value)));
    return badges.filter((badge)=>badge !== null);
}
/** True when the value can be painted, used to reject typos in `/emoji set`. */ export async function isUsableSlot(value) {
    return await slotBadge(value) !== null;
}
