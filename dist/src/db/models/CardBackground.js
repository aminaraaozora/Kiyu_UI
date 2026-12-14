import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const CardBackgroundSchema = new Schema({
    userId: {
        type: String,
        required: true,
        unique: true
    },
    image: {
        type: String,
        required: true
    },
    sourceUrl: {
        type: String,
        required: true
    }
}, {
    timestamps: true
});
export const CardBackgroundModel = defineModel('CardBackground', CardBackgroundSchema);
