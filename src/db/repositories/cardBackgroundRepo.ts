import { CardBackgroundModel } from '../models/index.js';

export type CardSlot = 'level' | 'profile';

/**
 * Stored as base64 text rather than a BSON Binary: a lean query then hands back a plain
 * string on every driver version, so the renderer never receives an unreadable buffer.
 */
export async function getCardBackground(userId: string, slot: CardSlot): Promise<Buffer | null> {
  const row = await CardBackgroundModel.findOne({ userId })
    .select(slot)
    .lean<Record<string, string | Buffer | undefined>>()
    .exec();
  const value = row?.[slot];
  if (!value) return null;
  return typeof value === 'string' ? Buffer.from(value, 'base64') : Buffer.from(value);
}

export async function setCardBackground(userId: string, slot: CardSlot, image: Buffer): Promise<void> {
  await CardBackgroundModel.updateOne(
    { userId },
    { $set: { [slot]: image.toString('base64') } },
    { upsert: true },
  ).exec();
}

export async function clearCardBackground(userId: string, slot?: CardSlot): Promise<boolean> {
  if (!slot) {
    const result = await CardBackgroundModel.deleteOne({ userId }).exec();
    return (result.deletedCount ?? 0) > 0;
  }
  const result = await CardBackgroundModel.updateOne({ userId }, { $unset: { [slot]: '' } }).exec();
  return (result.modifiedCount ?? 0) > 0;
}
