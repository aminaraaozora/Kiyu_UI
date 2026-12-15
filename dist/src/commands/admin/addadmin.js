import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addGuildAdmin, getConfig } from '../../db/repositories/guildConfigRepo.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { isBotOwner, isGuildAdmin } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('add-admin').setDescription('Owner only: let a member run admin commands').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addUserOption((o)=>o.setName('user').setDescription('Member to promote').setRequired(true)),
    aliases: [
        'aa',
        'ada'
    ],
    async execute (interaction) {
        if (!isBotOwner(interaction.user.id)) throw new UserError('admin.error.ownerOnly');
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user', true);
        if (target.bot) throw new UserError('admin.error.bot');
        const config = await getConfig(guildId);
        if (isGuildAdmin(target.id, config.admins)) throw new UserError('admin.error.alreadyAdmin');
        await addGuildAdmin(guildId, target.id);
        await interaction.editReply(card({
            title: `${emo('crown')} ${t(locale, 'admin.add.title')}`,
            color: Colors.economy,
            lines: [
                t(locale, 'admin.add.body', {
                    user: `<@${target.id}>`
                })
            ]
        }));
    }
};
