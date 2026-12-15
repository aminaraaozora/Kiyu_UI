import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createCase } from '../../db/repositories/modCaseRepo.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { guildOf } from '../../core/cmdHelpers.js';
import { UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
export default {
    data: new SlashCommandBuilder().setName('slowmode').setDescription('Set channel slowmode').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addIntegerOption((o)=>o.setName('seconds').setDescription('Seconds between messages (0 to disable)').setRequired(true).setMinValue(0).setMaxValue(21_600)),
    aliases: [
        'sm',
        'slow'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageChannels)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guild = guildOf(interaction);
        const config = await getConfig(guild.id);
        const seconds = interaction.options.getInteger('seconds', true);
        const channel = interaction.channel;
        if (!channel || !channel.isTextBased() || channel.isDMBased()) {
            throw new UserError('mod.error.notTextChannel');
        }
        await channel.setRateLimitPerUser(seconds, `slowmode by ${interaction.user.username}`);
        const modCase = await createCase({
            guildId: guild.id,
            type: 'slowmode',
            targetId: null,
            moderatorId: interaction.user.id,
            reason: `slowmode ${seconds}s`,
            extra: {
                channelId: channel.id,
                seconds
            }
        });
        await interaction.editReply(card({
            title: `${emo('hourglass')} ${t(config.locale, 'mod.slowmode.title')}`,
            color: Colors.mod,
            lines: [
                kv(t(config.locale, 'mod.slowmode.seconds'), String(seconds)),
                kv(t(config.locale, 'mod.card.caseId'), `#${modCase.caseId}`)
            ]
        }));
    }
};
