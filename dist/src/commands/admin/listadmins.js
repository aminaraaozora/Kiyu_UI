import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('list-admins').setDescription('List members allowed to run admin commands').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
    aliases: [
        'la',
        'lad'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageGuild)) {
            throw new UserError('common.error.permission');
        }
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const admins = (await getConfig(guildId)).admins;
        await interaction.editReply(card({
            title: `${emo('crown')} ${t(locale, 'admin.list.title')}`,
            color: Colors.neutral,
            lines: admins.length === 0 ? [
                t(locale, 'admin.list.empty')
            ] : [
                admins.map((id)=>`<@${id}>`).join('\n'),
                kv(t(locale, 'admin.list.count'), String(admins.length))
            ]
        }));
    }
};
