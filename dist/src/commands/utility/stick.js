import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { can } from '../../core/permissions.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { t } from '../../core/i18n.js';
import { clearSticky, getSticky, rememberStickyMessage, setSticky } from '../../services/sticky/stickyService.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('stick').setDescription('Ghim tin nhắn tự động: luôn nằm cuối kênh').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption((o)=>o.setName('text').setDescription('Nội dung sticky (bỏ trống để xem/xoá)').setMaxLength(2000)).addBooleanOption((o)=>o.setName('remove').setDescription('Xoá sticky của kênh này')),
    aliases: [
        'sk',
        'pin'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const guildId = gid(interaction);
        if (!await can(interaction, PermissionFlagsBits.ManageGuild)) {
            throw new UserError('common.error.permission');
        }
        if (!interaction.channel?.isSendable()) throw new UserError('say.error.channel');
        const channelId = interaction.channelId;
        const text = interaction.options.getString('text');
        const remove = interaction.options.getBoolean('remove') ?? false;
        if (remove) {
            const cleared = await clearSticky(guildId, channelId);
            if (!cleared) throw new UserError('stick.error.missing');
            await interaction.editReply(card({
                title: `${emo('cross')} ${t(locale, 'stick.removed.title')}`,
                color: Colors.neutral,
                lines: [
                    t(locale, 'stick.removed.body')
                ]
            }));
            return;
        }
        if (!text) {
            const current = await getSticky(guildId, channelId);
            if (!current) throw new UserError('stick.error.missing');
            await interaction.editReply(card({
                title: `${emo('lock')} ${t(locale, 'stick.current.title')}`,
                color: Colors.mod,
                lines: [
                    current.content
                ]
            }));
            return;
        }
        await setSticky(guildId, channelId, text);
        const sent = await interaction.channel.send({
            content: text,
            allowedMentions: {
                parse: []
            }
        });
        await rememberStickyMessage(guildId, channelId, sent.id);
        await interaction.editReply(card({
            title: `${emo('lock')} ${t(locale, 'stick.set.title')}`,
            color: Colors.win,
            lines: [
                kv(t(locale, 'stick.channel'), `<#${channelId}>`),
                t(locale, 'stick.set.body')
            ]
        }));
    }
};
