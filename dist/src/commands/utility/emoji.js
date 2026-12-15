import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { DEFAULT_SLOTS, SLOT_COUNT, isUsableSlot, normalizeSlots } from '../../ui/emojiSlots.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { getConfig, updateConfig } from '../../db/repositories/guildConfigRepo.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('emoji').setDescription('Chỉnh 10 emoji hiện trên card level / profile').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addIntegerOption((o)=>o.setName('slot').setDescription(`Ô emoji cần đổi (1-${SLOT_COUNT})`).setMinValue(1).setMaxValue(SLOT_COUNT)).addStringOption((o)=>o.setName('value').setDescription('Emoji tuỳ chỉnh, tên emoji của bot, hoặc emoji unicode như ⚠️ ☃️').setMaxLength(64)).addBooleanOption((o)=>o.setName('reset').setDescription('Trả cả 10 ô về bộ mặc định')),
    aliases: [
        'em',
        'ej',
        'slt'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const guildId = gid(interaction);
        const title = `${emo('star')} ${t(locale, 'utility.emoji.title')}`;
        const editable = interaction.options.getInteger('slot') !== null || interaction.options.getBoolean('reset');
        if (editable && !await can(interaction, PermissionFlagsBits.ManageGuild)) {
            throw new UserError('common.error.permission');
        }
        const config = await getConfig(guildId);
        if (interaction.options.getBoolean('reset')) {
            await updateConfig(guildId, {
                emojiSlots: []
            });
            await interaction.editReply(card({
                title,
                color: Colors.economy,
                lines: [
                    t(locale, 'utility.emoji.reset')
                ]
            }));
            return;
        }
        const slot = interaction.options.getInteger('slot');
        const value = interaction.options.getString('value');
        if (slot !== null && value) {
            if (!await isUsableSlot(value)) {
                await interaction.editReply(card({
                    title,
                    color: Colors.error,
                    lines: [
                        t(locale, 'utility.emoji.unusable')
                    ]
                }));
                return;
            }
            const slots = normalizeSlots(config.emojiSlots);
            slots[slot - 1] = value;
            await updateConfig(guildId, {
                emojiSlots: slots
            });
            await interaction.editReply(card({
                title,
                color: Colors.economy,
                lines: [
                    t(locale, 'utility.emoji.saved', {
                        slot
                    }),
                    `> ${value}`
                ]
            }));
            return;
        }
        const slots = normalizeSlots(config.emojiSlots);
        await interaction.editReply(card({
            title,
            color: Colors.economy,
            lines: [
                t(locale, 'utility.emoji.list'),
                ...slots.map((entry, index)=>`**${index + 1}.** ${entry}`),
                '',
                t(locale, 'utility.emoji.hint', {
                    count: SLOT_COUNT,
                    fallback: DEFAULT_SLOTS.join(' ')
                })
            ]
        }));
    }
};
