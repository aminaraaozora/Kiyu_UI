import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface MemberShape {
  guildId: string;
  userId: string;
  economy: {
    balance: number;
    dailyLastClaim: Date | null;
    dailyStreak: number;
    totalWagered: number;
    totalWon: number;
    gamesPlayed: number;
  };
  leveling: {
    xp: number;
    level: number;
    lastXpAt: Date | null;
    messages: number;
  };
  /** Free-form line shown on the profile card. */
  bio: string;
}

const MemberSchema = new Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    economy: {
      balance: { type: Number, default: 0, min: 0 },
      dailyLastClaim: { type: Date, default: null },
      dailyStreak: { type: Number, default: 0 },
      totalWagered: { type: Number, default: 0 },
      totalWon: { type: Number, default: 0 },
      gamesPlayed: { type: Number, default: 0 },
    },
    leveling: {
      xp: { type: Number, default: 0, min: 0 },
      level: { type: Number, default: 0, min: 0 },
      lastXpAt: { type: Date, default: null },
      messages: { type: Number, default: 0 },
    },
    bio: { type: String, default: '', maxlength: 160 },
  },
  { timestamps: true },
);

MemberSchema.index({ guildId: 1, userId: 1 }, { unique: true });
MemberSchema.index({ guildId: 1, 'economy.balance': -1 });
MemberSchema.index({ guildId: 1, 'leveling.xp': -1 });

export const MemberModel = defineModel<MemberShape>('Member', MemberSchema);
