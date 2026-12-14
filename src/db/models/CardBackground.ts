import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface CardBackgroundShape {
  userId: string;
  /** Base64 PNG already cropped to 16:9, so rendering never re-downloads. */
  image: string;
  sourceUrl: string;
  updatedAt: Date;
}

const CardBackgroundSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    image: { type: String, required: true },
    sourceUrl: { type: String, required: true },
  },
  { timestamps: true },
);

export const CardBackgroundModel = defineModel<CardBackgroundShape>('CardBackground', CardBackgroundSchema);
