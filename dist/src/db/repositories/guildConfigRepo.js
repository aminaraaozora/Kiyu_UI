import { GuildConfigModel } from '../models/index.js';
import { DEFAULTS } from '../../config/defaults.js';
const TTL_MS = 60_000;
const cache = new Map();
function withDefaults(doc) {
    return {
        guildId: doc.guildId,
        locale: doc.locale ?? DEFAULTS.locale,
        admins: doc.admins ?? [],
        prefix: doc.prefix || DEFAULTS.prefix,
        ai: {
            ...DEFAULTS.ai,
            ...doc.ai ?? {}
        },
        leveling: {
            ...DEFAULTS.leveling,
            ...doc.leveling ?? {}
        },
        economy: {
            ...DEFAULTS.economy,
            ...doc.economy ?? {},
            drops: {
                ...DEFAULTS.economy.drops,
                ...doc.economy?.drops ?? {}
            }
        },
        logs: {
            ...DEFAULTS.logs,
            ...doc.logs ?? {}
        },
        emojiSlots: doc.emojiSlots ?? []
    };
}
export async function getConfig(guildId) {
    const hit = cache.get(guildId);
    const now = Date.now();
    if (hit && now - hit.at < TTL_MS) return hit.value;
    const doc = await GuildConfigModel.findOneAndUpdate({
        guildId
    }, {
        $setOnInsert: {
            guildId
        }
    }, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
    }).lean().exec();
    const value = withDefaults(doc ?? {
        guildId
    });
    cache.set(guildId, {
        value,
        at: now
    });
    return value;
}
export function invalidateConfig(guildId) {
    cache.delete(guildId);
}
/** Apply a $set update and refresh the cache with the new document. */ export async function updateConfig(guildId, update) {
    const doc = await GuildConfigModel.findOneAndUpdate({
        guildId
    }, {
        $set: update
    }, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
    }).lean().exec();
    const value = withDefaults(doc ?? {
        guildId
    });
    cache.set(guildId, {
        value,
        at: Date.now()
    });
    return value;
}
export async function ensureConfig(guildId) {
    await getConfig(guildId);
}
export async function addGuildAdmin(guildId, userId) {
    await GuildConfigModel.updateOne({
        guildId
    }, {
        $addToSet: {
            admins: userId
        },
        $setOnInsert: {
            guildId
        }
    }, {
        upsert: true
    }).exec();
    invalidateConfig(guildId);
}
export async function removeGuildAdmin(guildId, userId) {
    await GuildConfigModel.updateOne({
        guildId
    }, {
        $pull: {
            admins: userId
        }
    }).exec();
    invalidateConfig(guildId);
}
