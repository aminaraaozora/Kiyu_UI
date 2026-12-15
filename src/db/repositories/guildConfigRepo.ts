import { GuildConfigModel } from '../models/index.js';
import { DEFAULTS, type GuildConfigShape } from '../../config/defaults.js';

const TTL_MS = 60_000;
const cache = new Map<string, { value: GuildConfigShape; at: number }>();

function withDefaults(doc: Partial<GuildConfigShape> & { guildId: string }): GuildConfigShape {
  return {
    guildId: doc.guildId,
    locale: doc.locale ?? DEFAULTS.locale,
    admins: doc.admins ?? [],
    prefix: doc.prefix || DEFAULTS.prefix,
    ai: { ...DEFAULTS.ai, ...(doc.ai ?? {}) },
    leveling: { ...DEFAULTS.leveling, ...(doc.leveling ?? {}) },
    economy: {
      ...DEFAULTS.economy,
      ...(doc.economy ?? {}),
      drops: { ...DEFAULTS.economy.drops, ...(doc.economy?.drops ?? {}) },
    },
    logs: { ...DEFAULTS.logs, ...(doc.logs ?? {}) },
    emojiSlots: doc.emojiSlots ?? [],
  };
}

export async function getConfig(guildId: string): Promise<GuildConfigShape> {
  const hit = cache.get(guildId);
  const now = Date.now();
  if (hit && now - hit.at < TTL_MS) return hit.value;

  const doc = await GuildConfigModel.findOneAndUpdate(
    { guildId },
    { $setOnInsert: { guildId } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
    .lean<GuildConfigShape>()
    .exec();

  const value = withDefaults((doc ?? { guildId }) as GuildConfigShape);
  cache.set(guildId, { value, at: now });
  return value;
}

export function invalidateConfig(guildId: string): void {
  cache.delete(guildId);
}

/** Apply a $set update and refresh the cache with the new document. */
export async function updateConfig(
  guildId: string,
  update: Record<string, unknown>,
): Promise<GuildConfigShape> {
  const doc = await GuildConfigModel.findOneAndUpdate(
    { guildId },
    { $set: update },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
    .lean<GuildConfigShape>()
    .exec();
  const value = withDefaults((doc ?? { guildId }) as GuildConfigShape);
  cache.set(guildId, { value, at: Date.now() });
  return value;
}

export async function ensureConfig(guildId: string): Promise<void> {
  await getConfig(guildId);
}

export async function addGuildAdmin(guildId: string, userId: string): Promise<void> {
  await GuildConfigModel.updateOne(
    { guildId },
    { $addToSet: { admins: userId }, $setOnInsert: { guildId } },
    { upsert: true },
  ).exec();
  invalidateConfig(guildId);
}

export async function removeGuildAdmin(guildId: string, userId: string): Promise<void> {
  await GuildConfigModel.updateOne({ guildId }, { $pull: { admins: userId } }).exec();
  invalidateConfig(guildId);
}
