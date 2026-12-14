import { CardBackgroundModel } from '../models/index.js';

/**
 * Stored as base64 text rather than a BSON Binary: a lean query then hands back a plain
 * string on every driver version, so the renderer never receives an unreadable buffer.
 */
export async function getCardBackground(userId: string): Promise<Buffer | null> {
  const row = await CardBackgroundModel.findOne({ userId })
    .select('image')
    .lean<{ image?: string | Buffer }>()
    .exec();
  if (!row?.image) return null;
  return typeof row.image === 'string' ? Buffer.from(row.image, 'base64') : Buffer.from(row.image);
}

export async function setCardBackground(userId: string, image: Buffer, sourceUrl: string): Promise<void> {
  await CardBackgroundModel.updateOne(
    { userId },
    { $set: { image: image.toString('base64'), sourceUrl } },
    { upsert: true },
  ).exec();
}

export async function clearCardBackground(userId: string): Promise<boolean> {
  const result = await CardBackgroundModel.deleteOne({ userId }).exec();
  return (result.deletedCount ?? 0) > 0;
}
