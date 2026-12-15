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
export function lockTarget(interaction) {
    const channel = interaction.channel;
    if (!channel || !channel.isTextBased() || channel.isDMBased() || channel.isThread()) {
        throw new UserError('mod.error.notTextChannel');
    }
    return channel;
}
export default {
    data: new SlashCommandBuilder().setName('lock').setDescription('Lock the current channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addStringOption((o)=>o.setName('reason').setDescription('Reason')),
    aliases: [
        'lk',
        'lc'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageChannels)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guild = guildOf(interaction);
        const config = await getConfig(guild.id);
        const channel = lockTarget(interaction);
        const reason = interaction.options.getString('reason') ?? '';
        await channel.permissionOverwrites.edit(guild.roles.everyone, {
            SendMessages: false
        });
        const modCase = await createCase({
            guildId: guild.id,
            type: 'lock',
            targetId: null,
            moderatorId: interaction.user.id,
            reason,
            extra: {
                channelId: channel.id
            }
        });
        await interaction.editReply(card({
            title: `${emo('lock')} ${t(config.locale, 'mod.lock.title')}`,
            color: Colors.mod,
            lines: [
                t(config.locale, 'mod.lock.body', {
                    channel: `<#${channel.id}>`,
                    caseId: modCase.caseId
                })
            ]
        }));
    }
};
