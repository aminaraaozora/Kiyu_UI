import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getConfig, removeGuildAdmin } from '../../db/repositories/guildConfigRepo.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { isBotOwner, isGuildAdmin } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('remove-admin').setDescription('Owner only: revoke a member admin commands').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addUserOption((o)=>o.setName('user').setDescription('Member to demote').setRequired(true)),
    aliases: [
        'ra',
        'rma'
    ],
    async execute (interaction) {
        if (!isBotOwner(interaction.user.id)) throw new UserError('admin.error.ownerOnly');
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user', true);
        const config = await getConfig(guildId);
        if (!isGuildAdmin(target.id, config.admins)) throw new UserError('admin.error.notAdmin');
        await removeGuildAdmin(guildId, target.id);
        await interaction.editReply(card({
            title: `${emo('scissors')} ${t(locale, 'admin.remove.title')}`,
            color: Colors.mod,
            lines: [
                t(locale, 'admin.remove.body', {
                    user: `<@${target.id}>`
                })
            ]
        }));
    }
};
