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
    data: new SlashCommandBuilder().setName('purge').setDescription('Bulk delete recent messages').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption((o)=>o.setName('count').setDescription('How many messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)),
    aliases: [
        'pg',
        'clr'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageMessages)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guild = guildOf(interaction);
        const config = await getConfig(guild.id);
        const count = interaction.options.getInteger('count', true);
        const channel = interaction.channel;
        if (!channel || !channel.isTextBased() || !('bulkDelete' in channel)) {
            throw new UserError('mod.error.notTextChannel');
        }
        const deleted = await channel.bulkDelete(count, true);
        const modCase = await createCase({
            guildId: guild.id,
            type: 'purge',
            targetId: null,
            moderatorId: interaction.user.id,
            reason: `purge ${deleted.size}`,
            extra: {
                count: deleted.size,
                channelId: channel.id
            }
        });
        await interaction.editReply(card({
            title: `${emo('scissors')} ${t(config.locale, 'mod.purge.title')}`,
            color: Colors.mod,
            lines: [
                kv(t(config.locale, 'mod.purge.count'), String(deleted.size)),
                kv(t(config.locale, 'mod.card.caseId'), `#${modCase.caseId}`)
            ]
        }));
    }
};
