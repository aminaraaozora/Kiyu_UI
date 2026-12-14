import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface CardBackgroundShape {
  userId: string;
  /** Already cropped to 16:9 and re-encoded, so rendering never re-downloads. */
  image: Buffer;
  sourceUrl: string;
  updatedAt: Date;
}

const CardBackgroundSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    image: { type: Buffer, required: true },
    sourceUrl: { type: String, required: true },
  },
  { timestamps: true },
);

export const CardBackgroundModel = defineModel<CardBackgroundShape>('CardBackground', CardBackgroundSchema);
