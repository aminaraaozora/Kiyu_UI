import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { can } from '../../core/permissions.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { updateConfig } from '../../db/repositories/guildConfigRepo.js';
import { t } from '../../core/i18n.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('setprefix').setDescription('Đổi prefix cho lệnh dạng tin nhắn (mặc định: k)').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption((o)=>o.setName('prefix').setDescription('Prefix mới, 1-5 ký tự, không dấu cách').setRequired(true).setMinLength(1).setMaxLength(5)),
    aliases: [
        'sp',
        'pre'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const guildId = gid(interaction);
        if (!await can(interaction, PermissionFlagsBits.ManageGuild)) {
            throw new UserError('common.error.permission');
        }
        const prefix = interaction.options.getString('prefix', true).trim();
        if (!prefix || /\s/.test(prefix)) throw new UserError('setprefix.error.invalid');
        await updateConfig(guildId, {
            prefix
        });
        await interaction.editReply(card({
            title: `${emo('wrench')} ${t(locale, 'setprefix.title')}`,
            color: Colors.win,
            lines: [
                kv(t(locale, 'setprefix.current'), `\`${prefix}\``),
                t(locale, 'setprefix.example', {
                    prefix
                })
            ]
        }));
    }
};
