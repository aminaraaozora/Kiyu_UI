import { Schema } from 'mongoose';
import { defineModel } from './define.js';
import { DEFAULTS } from '../../config/defaults.js';
const RoleRewardSchema = new Schema({
    level: {
        type: Number,
        required: true
    },
    roleId: {
        type: String,
        required: true
    }
}, {
    _id: false
});
const RoleMultiplierSchema = new Schema({
    roleId: {
        type: String,
        required: true
    },
    multiplier: {
        type: Number,
        required: true
    }
}, {
    _id: false
});
const GuildConfigSchema = new Schema({
    guildId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    emojiSlots: {
        type: [
            String
        ],
        default: []
    },
    locale: {
        type: String,
        enum: [
            'vi',
            'en'
        ],
        default: DEFAULTS.locale
    },
    admins: {
        type: [
            String
        ],
        default: []
    },
    prefix: {
        type: String,
        default: DEFAULTS.prefix
    },
    ai: {
        enabled: {
            type: Boolean,
            default: DEFAULTS.ai.enabled
        },
        channelId: {
            type: String,
            default: null
        },
        persona: {
            type: String,
            default: null
        },
        model: {
            type: String,
            default: null
        },
        perUserDailyRequests: {
            type: Number,
            default: DEFAULTS.ai.perUserDailyRequests
        },
        perGuildDailyRequests: {
            type: Number,
            default: DEFAULTS.ai.perGuildDailyRequests
        },
        maxInputChars: {
            type: Number,
            default: DEFAULTS.ai.maxInputChars
        },
        maxOutputTokens: {
            type: Number,
            default: DEFAULTS.ai.maxOutputTokens
        },
        historyTurns: {
            type: Number,
            default: DEFAULTS.ai.historyTurns
        },
        conversationTtlMinutes: {
            type: Number,
            default: DEFAULTS.ai.conversationTtlMinutes
        },
        cooldownSeconds: {
            type: Number,
            default: DEFAULTS.ai.cooldownSeconds
        }
    },
    leveling: {
        enabled: {
            type: Boolean,
            default: DEFAULTS.leveling.enabled
        },
        xpMin: {
            type: Number,
            default: DEFAULTS.leveling.xpMin
        },
        xpMax: {
            type: Number,
            default: DEFAULTS.leveling.xpMax
        },
        cooldownSeconds: {
            type: Number,
            default: DEFAULTS.leveling.cooldownSeconds
        },
        minMessageChars: {
            type: Number,
            default: DEFAULTS.leveling.minMessageChars
        },
        announce: {
            type: String,
            enum: [
                'current',
                'channel',
                'off'
            ],
            default: DEFAULTS.leveling.announce
        },
        announceChannelId: {
            type: String,
            default: null
        },
        stackRoleRewards: {
            type: Boolean,
            default: DEFAULTS.leveling.stackRoleRewards
        },
        roleRewards: {
            type: [
                RoleRewardSchema
            ],
            default: []
        },
        roleMultipliers: {
            type: [
                RoleMultiplierSchema
            ],
            default: []
        },
        ignoredChannelIds: {
            type: [
                String
            ],
            default: []
        },
        ignoredRoleIds: {
            type: [
                String
            ],
            default: []
        }
    },
    economy: {
        minBet: {
            type: Number,
            default: DEFAULTS.economy.minBet
        },
        maxBet: {
            type: Number,
            default: DEFAULTS.economy.maxBet
        },
        dailyBase: {
            type: Number,
            default: DEFAULTS.economy.dailyBase
        },
        dailyStreakBonus: {
            type: Number,
            default: DEFAULTS.economy.dailyStreakBonus
        },
        dailyStreakCap: {
            type: Number,
            default: DEFAULTS.economy.dailyStreakCap
        },
        giveTaxPercent: {
            type: Number,
            default: DEFAULTS.economy.giveTaxPercent
        },
        drops: {
            enabled: {
                type: Boolean,
                default: DEFAULTS.economy.drops.enabled
            },
            chancePercent: {
                type: Number,
                default: DEFAULTS.economy.drops.chancePercent
            },
            minAmount: {
                type: Number,
                default: DEFAULTS.economy.drops.minAmount
            },
            maxAmount: {
                type: Number,
                default: DEFAULTS.economy.drops.maxAmount
            },
            channelCooldownSeconds: {
                type: Number,
                default: DEFAULTS.economy.drops.channelCooldownSeconds
            }
        }
    },
    logs: {
        modlogChannelId: {
            type: String,
            default: null
        }
    }
}, {
    timestamps: true
});
export const GuildConfigModel = defineModel('GuildConfig', GuildConfigSchema);
