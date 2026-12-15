export type Locale = 'vi' | 'en';
export type AnnounceMode = 'current' | 'channel' | 'off';

export interface RoleReward {
  level: number;
  roleId: string;
}
export interface RoleMultiplier {
  roleId: string;
  multiplier: number;
}

export interface GuildConfigShape {
  guildId: string;
  locale: Locale;
  /** User ids allowed to run admin commands in this guild, on top of Discord permissions. */
  admins: string[];
  /** Message prefix, e.g. `k balance`. Changed with `/setprefix`. */
  prefix: string;
  ai: {
    enabled: boolean;
    channelId: string | null;
    persona: string | null;
    model: string | null;
    perUserDailyRequests: number;
    perGuildDailyRequests: number;
    maxInputChars: number;
    maxOutputTokens: number;
    historyTurns: number;
    conversationTtlMinutes: number;
    cooldownSeconds: number;
  };
  leveling: {
    enabled: boolean;
    xpMin: number;
    xpMax: number;
    cooldownSeconds: number;
    minMessageChars: number;
    announce: AnnounceMode;
    announceChannelId: string | null;
    stackRoleRewards: boolean;
    roleRewards: RoleReward[];
    roleMultipliers: RoleMultiplier[];
    ignoredChannelIds: string[];
    ignoredRoleIds: string[];
  };
  economy: {
    minBet: number;
    maxBet: number;
    dailyBase: number;
    dailyStreakBonus: number;
    dailyStreakCap: number;
    giveTaxPercent: number;
    drops: {
      enabled: boolean;
      chancePercent: number;
      minAmount: number;
      maxAmount: number;
      channelCooldownSeconds: number;
    };
  };
  logs: { modlogChannelId: string | null };
  /** Ten card emoji slots; each entry is a custom emoji, a bundled name, or a unicode glyph. */
  emojiSlots: string[];
}

/** Central defaults. Copied into every new GuildConfig document. */
export const DEFAULTS: Omit<GuildConfigShape, 'guildId'> = {
  locale: 'vi',
  admins: [],
  prefix: 'k',
  ai: {
    enabled: true,
    channelId: null,
    persona: null,
    model: null,
    perUserDailyRequests: 50,
    perGuildDailyRequests: 300,
    maxInputChars: 1500,
    maxOutputTokens: 1024,
    historyTurns: 20,
    conversationTtlMinutes: 30,
    cooldownSeconds: 8,
  },
  leveling: {
    enabled: true,
    xpMin: 15,
    xpMax: 25,
    cooldownSeconds: 60,
    minMessageChars: 3,
    announce: 'current',
    announceChannelId: null,
    stackRoleRewards: false,
    roleRewards: [],
    roleMultipliers: [],
    ignoredChannelIds: [],
    ignoredRoleIds: [],
  },
  economy: {
    minBet: 10,
    maxBet: 100_000,
    dailyBase: 250,
    dailyStreakBonus: 25,
    dailyStreakCap: 20,
    giveTaxPercent: 2,
    drops: {
      enabled: true,
      chancePercent: 2,
      minAmount: 50,
      maxAmount: 200,
      channelCooldownSeconds: 300,
    },
  },
  logs: { modlogChannelId: null },
  emojiSlots: [],
};

/** Hard env ceilings guild admins can never exceed. */
export const ENV_CEILINGS = {
  perUserDailyRequests: 500,
  perGuildDailyRequests: 5000,
  maxInputChars: 1500,
  maxOutputTokens: 1024,
  historyTurns: 20,
} as const;

export const LIMITS = {
  maxBetCap: 10_000_000,
  textBudgetPerMessage: 3800,
  maxComponentsPerMessage: 40,
  maxAiMessagesPerReply: 3,
  timeoutMaxMs: 28 * 24 * 60 * 60 * 1000,
} as const;
