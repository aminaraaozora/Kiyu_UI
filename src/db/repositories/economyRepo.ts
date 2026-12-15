import { MemberModel, type MemberShape } from '../models/index.js';
import { InsufficientFundsError, InfraError } from '../../types/errors.js';

/** Minimal structural view of the Member model used by money paths (fakeable in tests). */
export interface AtomicMemberModel {
  findOneAndUpdate(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<MemberShape | null>;
  findOne(filter: Record<string, unknown>): {
    lean<T>(): { exec(): Promise<T | null> };
  };
}

const defaultModel = (): AtomicMemberModel => MemberModel as unknown as AtomicMemberModel;

export const DEFAULT_MEMBER: MemberShape = {
  guildId: '',
  userId: '',
  economy: {
    balance: 0,
    dailyLastClaim: null,
    dailyStreak: 0,
    totalWagered: 0,
    totalWon: 0,
    gamesPlayed: 0,
  },
  leveling: { xp: 0, level: 0, lastXpAt: null, messages: 0 },
  bio: '',
};

export async function getMember(
  guildId: string,
  userId: string,
  model: AtomicMemberModel = defaultModel(),
): Promise<MemberShape | null> {
  return model.findOne({ guildId, userId }).lean<MemberShape>().exec();
}

export async function getBalance(
  guildId: string,
  userId: string,
  model: AtomicMemberModel = defaultModel(),
): Promise<number> {
  const member = await getMember(guildId, userId, model);
  return member?.economy.balance ?? 0;
}

/**
 * Atomic debit with insufficient-funds guard. A single findOneAndUpdate makes the
 * balance check and decrement race-free — never read-then-write money.
 */
export async function debit(
  guildId: string,
  userId: string,
  amount: number,
  opts: { forBet?: boolean } = {},
  model: AtomicMemberModel = defaultModel(),
): Promise<MemberShape> {
  if (!Number.isInteger(amount) || amount <= 0) throw new InsufficientFundsError();

  const inc: Record<string, number> = { 'economy.balance': -amount };
  if (opts.forBet) {
    inc['economy.totalWagered'] = amount;
    inc['economy.gamesPlayed'] = 1;
  }

  const doc = await model.findOneAndUpdate(
    { guildId, userId, 'economy.balance': { $gte: amount } },
    { $inc: inc },
    { new: true },
  );
  if (!doc) throw new InsufficientFundsError();
  return doc;
}

/** Upsert-safe credit. Never negative; upserts a fresh member document when missing. */
export async function credit(
  guildId: string,
  userId: string,
  amount: number,
  opts: { forWin?: boolean } = {},
  model: AtomicMemberModel = defaultModel(),
): Promise<MemberShape> {
  if (!Number.isInteger(amount) || amount < 0) throw new InfraError('invalid credit amount');

  const inc: Record<string, number> = { 'economy.balance': amount };
  if (opts.forWin) inc['economy.totalWon'] = amount;

  const doc = await model.findOneAndUpdate(
    { guildId, userId },
    { $inc: inc },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (!doc) throw new InfraError('credit failed');
  return doc;
}

/**
 * Transfer with a tax sink. Debits the sender atomically, credits the receiver,
 * and compensates the sender if the credit throws.
 */
export async function transfer(
  guildId: string,
  fromUserId: string,
  toUserId: string,
  amount: number,
  taxPercent: number,
  model: AtomicMemberModel = defaultModel(),
): Promise<{ received: number; tax: number }> {
  const tax = Math.floor((amount * taxPercent) / 100);
  const received = amount - tax;

  await debit(guildId, fromUserId, amount, {}, model);
  try {
    await credit(guildId, toUserId, received, {}, model);
  } catch (err) {
    await credit(guildId, fromUserId, amount, {}, model).catch(() => undefined);
    throw new InfraError('transfer credit failed; sender refunded', err);
  }
  return { received, tax };
}

export interface EconomyLeaderboardRow {
  userId: string;
  balance: number;
}

export async function leaderboard(
  guildId: string,
  page: number,
  pageSize = 10,
): Promise<EconomyLeaderboardRow[]> {
  const docs = await MemberModel.find({ guildId, 'economy.balance': { $gt: 0 } })
    .sort({ 'economy.balance': -1 })
    .skip(Math.max(0, page - 1) * pageSize)
    .limit(pageSize)
    .lean<MemberShape[]>()
    .exec();
  return docs.map((d) => ({ userId: d.userId, balance: d.economy.balance }));
}

export async function balanceRank(guildId: string, balance: number): Promise<number> {
  const above = await MemberModel.countDocuments({
    guildId,
    'economy.balance': { $gt: balance },
  }).exec();
  return above + 1;
}

export async function totals(guildId: string): Promise<{
  circulating: number;
  wagered: number;
  won: number;
  gamesPlayed: number;
}> {
  const rows = await MemberModel.aggregate<{
    _id: null;
    circulating: number;
    wagered: number;
    won: number;
    gamesPlayed: number;
  }>([
    { $match: { guildId } },
    {
      $group: {
        _id: null,
        circulating: { $sum: '$economy.balance' },
        wagered: { $sum: '$economy.totalWagered' },
        won: { $sum: '$economy.totalWon' },
        gamesPlayed: { $sum: '$economy.gamesPlayed' },
      },
    },
  ]).exec();
  const r = rows[0];
  return {
    circulating: r?.circulating ?? 0,
    wagered: r?.wagered ?? 0,
    won: r?.won ?? 0,
    gamesPlayed: r?.gamesPlayed ?? 0,
  };
}

/** Admin balance set. Clamps to a non-negative integer. */
export async function adminSetBalance(
  guildId: string,
  userId: string,
  amount: number,
): Promise<number> {
  const value = Math.max(0, Math.trunc(amount));
  await MemberModel.updateOne(
    { guildId, userId },
    { $set: { 'economy.balance': value }, $setOnInsert: { guildId, userId } },
    { upsert: true, setDefaultsOnInsert: true },
  ).exec();
  return value;
}

export async function adminAddBalance(
  guildId: string,
  userId: string,
  delta: number,
): Promise<number> {
  const doc = await MemberModel.findOneAndUpdate(
    { guildId, userId },
    { $inc: { 'economy.balance': delta }, $setOnInsert: { guildId, userId } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean<MemberShape>().exec();
  return doc?.economy.balance ?? 0;
}

/** Profile bio: one short line per member, empty string clears it. */
export async function setBio(guildId: string, userId: string, bio: string): Promise<void> {
  await MemberModel.updateOne({ guildId, userId }, { $set: { bio } }, { upsert: true }).exec();
}
