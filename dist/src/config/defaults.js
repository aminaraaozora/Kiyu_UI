/** Central defaults. Copied into every new GuildConfig document. */ export const DEFAULTS = {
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
        cooldownSeconds: 8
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
        ignoredRoleIds: []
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
            channelCooldownSeconds: 300
        }
    },
    logs: {
        modlogChannelId: null
    },
    emojiSlots: []
};
/** Hard env ceilings guild admins can never exceed. */ export const ENV_CEILINGS = {
    perUserDailyRequests: 500,
    perGuildDailyRequests: 5000,
    maxInputChars: 1500,
    maxOutputTokens: 1024,
    historyTurns: 20
};
export const LIMITS = {
    maxBetCap: 10_000_000,
    textBudgetPerMessage: 3800,
    maxComponentsPerMessage: 40,
    maxAiMessagesPerReply: 3,
    timeoutMaxMs: 28 * 24 * 60 * 60 * 1000
};
