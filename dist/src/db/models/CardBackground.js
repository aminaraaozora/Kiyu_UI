import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const CardBackgroundSchema = new Schema({
    userId: {
        type: String,
        required: true,
        unique: true
    },
    level: {
        type: String
    },
    profile: {
        type: String
    }
}, {
    timestamps: true
});
export const CardBackgroundModel = defineModel('CardBackground', CardBackgroundSchema);
