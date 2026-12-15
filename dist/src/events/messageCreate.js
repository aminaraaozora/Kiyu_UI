import { AttachmentBuilder, Events } from 'discord.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';
import { grantXp } from '../services/leveling/levelingService.js';
import { roleRewardsFor } from '../services/leveling/xp.js';
import { dropService } from '../services/drops/dropService.js';
import { routeMessage } from '../services/ai/router.js';
import { levelUpCard, dropCard } from '../ui/cards.js';
import { fetchAvatarBuffer, renderLevelUpBanner } from '../ui/rankImage.js';
import { logger } from '../core/logger.js';
import { NOTICE_TTL_MS, parsePrefix, runPrefixCommand, wrongPrefixCommand } from '../core/prefix.js';
import { t } from '../core/i18n.js';
import { card } from '../ui/cv2.js';
import { emo } from '../ui/emoji.js';
import { Colors } from '../ui/theme.js';
import { repostSticky } from '../services/sticky/stickyService.js';
const ACCENT = `#${Colors.leveling.toString(16).padStart(6, '0')}`;
const DROP_TTL_MS = 60_000;
const HINT_COOLDOWN_S = 60;
let warnedNoContent = false;
async function hintPrefix(message, config, name) {
    const client = message.client;
    if (client.cooldowns.hit(message.author.id, 'prefix-hint', HINT_COOLDOWN_S) > 0) return;
    if (!message.channel.isSendable()) return;
    const sent = await message.channel.send(card({
        title: `${emo('warning')} ${t(config.locale, 'prefix.hint.title')}`,
        color: Colors.mod,
        lines: [
            t(config.locale, 'prefix.hint.body', {
                prefix: config.prefix,
                example: `${config.prefix} ${name}`
            })
        ]
    }));
    setTimeout(()=>void sent.delete().catch(()=>null), NOTICE_TTL_MS).unref?.();
}
async function applyRoleRewards(member, cfg, level) {
    const rewards = roleRewardsFor(cfg.roleRewards, level);
    if (rewards.length === 0) return;
    const targets = cfg.stackRoleRewards ? rewards : [
        rewards[rewards.length - 1]
    ];
    for (const reward of targets){
        await member.roles.add(reward.roleId).catch((err)=>{
            logger.warn({
                err,
                roleId: reward.roleId,
                guildId: member.guild.id
            }, 'role reward failed');
        });
    }
}
async function announceLevelUp(client, message, cfg, level, locale) {
    if (cfg.announce === 'off') return;
    const targetId = cfg.announce === 'channel' ? cfg.announceChannelId : message.channelId;
    if (!targetId) return;
    try {
        const channel = await client.channels.fetch(targetId);
        if (!channel?.isSendable()) return;
        const text = t(locale, 'level.up.body', {
            user: `<@${message.author.id}>`,
            level
        });
        const banner = await renderLevelUpBanner({
            from: Math.max(1, level - 1),
            to: level,
            avatar: await fetchAvatarBuffer(message.author.displayAvatarURL({
                extension: 'png',
                size: 256
            })),
            accent: ACCENT,
            label: t(locale, 'level.up.title')
        }).catch(()=>null);
        if (banner) {
            await channel.send({
                content: text,
                files: [
                    new AttachmentBuilder(banner, {
                        name: 'level-up.png'
                    })
                ],
                allowedMentions: {
                    users: [
                        message.author.id
                    ]
                }
            });
            return;
        }
        await channel.send(levelUpCard({
            locale,
            userId: message.author.id,
            level
        }));
    } catch (err) {
        logger.debug({
            err,
            targetId
        }, 'level up announce failed');
    }
}
async function handleLeveling(client, message, config) {
    if (!message.member) return;
    const grant = await grantXp({
        guildId: message.guildId,
        userId: message.author.id,
        channelId: message.channelId,
        contentLength: message.content.length,
        roleIds: [
            ...message.member.roles.cache.keys()
        ]
    }, config.leveling);
    if (!grant?.levelUp) return;
    await applyRoleRewards(message.member, config.leveling, grant.levelUp.level);
    await announceLevelUp(client, message, config.leveling, grant.levelUp.level, config.locale);
}
async function handleDrop(message, config) {
    if (!message.channel.isSendable()) return;
    const excluded = config.ai.channelId ? [
        config.ai.channelId
    ] : [];
    const drop = dropService.maybeSpawn(message.guildId, message.channelId, message.content.length, config.economy.drops, excluded);
    if (!drop) return;
    await message.channel.send(dropCard({
        locale: config.locale,
        amount: drop.amount,
        id: drop.id
    }));
    setTimeout(()=>dropService.markExpired(drop.id), DROP_TTL_MS).unref?.();
}
export default {
    name: Events.MessageCreate,
    async execute (message) {
        if (!message.inGuild() || message.author.bot || message.system) return;
        const client = message.client;
        if (client.dedupe.seen(`msg:${message.id}`)) return;
        try {
            if (!message.content && !warnedNoContent) {
                warnedNoContent = true;
                logger.warn({
                    guildId: message.guildId
                }, 'messages arrive without content: enable the MESSAGE CONTENT intent in the Discord developer portal');
            }
            const config = await getConfig(message.guildId);
            if (message.content.trim().toLowerCase() === config.prefix.toLowerCase()) {
                await hintPrefix(message, config, 'help');
                return;
            }
            const parsed = parsePrefix(message.content, config.prefix);
            if (parsed) {
                const command = client.commands.get(parsed.name);
                if (command) {
                    await runPrefixCommand(message, {
                        command,
                        args: parsed.args,
                        prefix: config.prefix,
                        locale: config.locale
                    });
                    return;
                }
            } else {
                const alien = wrongPrefixCommand(message.content, config.prefix);
                if (alien && client.commands.has(alien)) {
                    await hintPrefix(message, config, alien);
                    return;
                }
            }
            await handleLeveling(client, message, config);
            await handleDrop(message, config);
            await repostSticky(message);
            await routeMessage(message, client.user.id, client.cooldowns);
        } catch (err) {
            logger.error({
                err,
                guildId: message.guildId,
                channelId: message.channelId
            }, 'messageCreate failed');
        }
    }
};
