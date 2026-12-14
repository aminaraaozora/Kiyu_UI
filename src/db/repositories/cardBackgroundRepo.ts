import { CardBackgroundModel } from '../models/index.js';

export async function getCardBackground(userId: string): Promise<Buffer | null> {
  const row = await CardBackgroundModel.findOne({ userId }).select('image').lean<{ image?: Buffer }>().exec();
  return row?.image ?? null;
}

export async function setCardBackground(userId: string, image: Buffer, sourceUrl: string): Promise<void> {
  await CardBackgroundModel.updateOne({ userId }, { $set: { image, sourceUrl } }, { upsert: true }).exec();
}

export async function clearCardBackground(userId: string): Promise<boolean> {
  const result = await CardBackgroundModel.deleteOne({ userId }).exec();
  return (result.deletedCount ?? 0) > 0;
}
