import { MediaGalleryBuilder, MediaGalleryItemBuilder, SlashCommandBuilder } from 'discord.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('avatar').setDescription('Show a member avatar').addUserOption((o)=>o.setName('user').setDescription('Member')),
    aliases: [
        'av',
        'pfp'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const url = target.displayAvatarURL({
            size: 512
        });
        await interaction.editReply(card({
            title: `${emo('star')} ${target.displayName}`,
            color: Colors.ai,
            lines: [
                kv(t(locale, 'utility.avatar.hint'), `[png](${url})`)
            ],
            extra: [
                new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(url))
            ]
        }));
    }
};
