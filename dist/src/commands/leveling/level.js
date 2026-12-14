import { SlashCommandBuilder } from 'discord.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { levelCard } from '../../ui/cards.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('level').setDescription('Thẻ cấp độ: lvl, hạng, XP và tiến độ').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
    aliases: [
        'r',
        'rank'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const info = await rankInfo(guildId, target.id);
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && info.rank <= total ? Math.max(1, Math.ceil(info.rank / total * 100)) : undefined;
        await interaction.editReply(levelCard({
            locale,
            displayName: target.displayName,
            handle: target.username,
            avatarURL: target.displayAvatarURL({
                size: 256
            }),
            percentile,
            ...info
        }));
    }
};
