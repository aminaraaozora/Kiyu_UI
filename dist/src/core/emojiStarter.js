import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { upsertEmoji } from '../db/repositories/emojiRepo.js';
import { hasEmoji, setEmojiEntry } from '../ui/emoji.js';
import { EMOJI_ART_VERSION } from '../ui/theme.js';
import { logger } from './logger.js';
const API = 'https://discord.com/api/v10';
/** The ten emojis a fresh install needs: the card row, currency and card suits. */ export const STARTER_EMOJIS = [
    'kcoin',
    'star',
    'gem',
    'crown',
    'cherry',
    'seven',
    'spade',
    'heart',
    'diamond',
    'club'
];
function assetPath(name) {
    return resolve(process.cwd(), 'assets', 'emojis', 'generated', `${name}.png`);
}
async function upload(applicationId, name, png) {
    const res = await fetch(`${API}/applications/${applicationId}/emojis`, {
        method: 'POST',
        headers: {
            Authorization: `Bot ${env.DISCORD_TOKEN}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            name,
            image: `data:image/png;base64,${png.toString('base64')}`
        })
    });
    if (!res.ok) {
        logger.warn({
            name,
            status: res.status,
            body: (await res.text()).slice(0, 200)
        }, 'starter emoji upload failed');
        return null;
    }
    return await res.json();
}
/**
 * Self-setup for a fresh install: upload whichever of the ten starter emojis the bot does
 * not own yet, then record them so every card can use the artwork instead of a unicode glyph.
 */ export async function ensureStarterEmojis(client) {
    const applicationId = client.application?.id ?? env.DISCORD_CLIENT_ID;
    if (!applicationId || !env.DISCORD_TOKEN) return 0;
    const missing = STARTER_EMOJIS.filter((name)=>!hasEmoji(name));
    if (missing.length === 0) return 0;
    let uploaded = 0;
    for (const name of missing){
        const path = assetPath(name);
        if (!existsSync(path)) {
            logger.warn({
                path
            }, 'starter emoji artwork missing, run `npm run emojis:sync`');
            continue;
        }
        const png = readFileSync(path);
        const created = await upload(applicationId, name, png).catch((err)=>{
            logger.warn({
                err,
                name
            }, 'starter emoji upload threw');
            return null;
        });
        if (!created) continue;
        setEmojiEntry(name, {
            id: created.id,
            animated: created.animated ?? false
        });
        await upsertEmoji({
            name,
            emojiId: created.id,
            animated: created.animated ?? false,
            source: 'starter',
            sha256: createHash('sha256').update(png).digest('hex'),
            artVersion: EMOJI_ART_VERSION,
            uploadedAt: new Date()
        }).catch((err)=>logger.warn({
                err,
                name
            }, 'starter emoji record failed'));
        uploaded += 1;
    }
    if (uploaded > 0) logger.info({
        uploaded
    }, 'starter emojis created');
    return uploaded;
}
