import { CardBackgroundModel } from '../models/index.js';
export async function getCardBackground(userId) {
    const row = await CardBackgroundModel.findOne({
        userId
    }).select('image').lean().exec();
    return row?.image ?? null;
}
export async function setCardBackground(userId, image, sourceUrl) {
    await CardBackgroundModel.updateOne({
        userId
    }, {
        $set: {
            image,
            sourceUrl
        }
    }, {
        upsert: true
    }).exec();
}
export async function clearCardBackground(userId) {
    const result = await CardBackgroundModel.deleteOne({
        userId
    }).exec();
    return (result.deletedCount ?? 0) > 0;
}
