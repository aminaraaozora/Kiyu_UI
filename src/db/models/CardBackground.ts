import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface CardBackgroundShape {
  userId: string;
  /** Base64 PNG cropped to the wide card ratio; `/level` only. */
  level?: string;
  /** Base64 PNG cropped to the square card ratio; `/profile` only. */
  profile?: string;
  updatedAt: Date;
}

const CardBackgroundSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    level: { type: String },
    profile: { type: String },
  },
  { timestamps: true },
);

export const CardBackgroundModel = defineModel<CardBackgroundShape>('CardBackground', CardBackgroundSchema);
