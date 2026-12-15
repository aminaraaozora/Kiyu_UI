import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createCase } from '../../db/repositories/modCaseRepo.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { guildOf } from '../../core/cmdHelpers.js';
import { UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
export default {
    data: new SlashCommandBuilder().setName('unlock').setDescription('Unlock the current channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addStringOption((o)=>o.setName('reason').setDescription('Reason')),
    aliases: [
        'ul',
        'unl'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageChannels)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guild = guildOf(interaction);
        const config = await getConfig(guild.id);
        const channel = interaction.channel;
        if (!channel || !channel.isTextBased() || channel.isDMBased() || channel.isThread()) {
            throw new UserError('mod.error.notTextChannel');
        }
        const textChannel = channel;
        const reason = interaction.options.getString('reason') ?? '';
        await textChannel.permissionOverwrites.edit(guild.roles.everyone, {
            SendMessages: null
        });
        const modCase = await createCase({
            guildId: guild.id,
            type: 'unlock',
            targetId: null,
            moderatorId: interaction.user.id,
            reason,
            extra: {
                channelId: channel.id
            }
        });
        await interaction.editReply(card({
            title: `${emo('check')} ${t(config.locale, 'mod.unlock.title')}`,
            color: Colors.win,
            lines: [
                t(config.locale, 'mod.unlock.body', {
                    channel: `<#${channel.id}>`,
                    caseId: modCase.caseId
                })
            ]
        }));
    }
};
