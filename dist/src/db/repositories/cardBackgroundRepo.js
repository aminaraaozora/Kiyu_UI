import { CardBackgroundModel } from '../models/index.js';
/**
 * Stored as base64 text rather than a BSON Binary: a lean query then hands back a plain
 * string on every driver version, so the renderer never receives an unreadable buffer.
 */ export async function getCardBackground(userId, slot) {
    const row = await CardBackgroundModel.findOne({
        userId
    }).select(slot).lean().exec();
    const value = row?.[slot];
    if (!value) return null;
    return typeof value === 'string' ? Buffer.from(value, 'base64') : Buffer.from(value);
}
export async function setCardBackground(userId, slot, image) {
    await CardBackgroundModel.updateOne({
        userId
    }, {
        $set: {
            [slot]: image.toString('base64')
        }
    }, {
        upsert: true
    }).exec();
}
export async function clearCardBackground(userId, slot) {
    if (!slot) {
        const result = await CardBackgroundModel.deleteOne({
            userId
        }).exec();
        return (result.deletedCount ?? 0) > 0;
    }
    const result = await CardBackgroundModel.updateOne({
        userId
    }, {
        $unset: {
            [slot]: ''
        }
    }).exec();
    return (result.modifiedCount ?? 0) > 0;
}
