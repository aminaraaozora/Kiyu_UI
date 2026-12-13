import { SlashCommandBuilder } from 'discord.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { rankCard } from '../../ui/cards.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('rank').setDescription('Show a member rank card').addUserOption((o)=>o.setName('user').setDescription('Member to inspect')),
    aliases: [
        'r'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const info = await rankInfo(guildId, target.id);
        await interaction.editReply(rankCard({
            locale,
            displayName: target.displayName,
            avatarURL: target.displayAvatarURL({
                size: 256
            }),
            rank: info.rank,
            level: info.level,
            intoLevel: info.intoLevel,
            needed: info.needed,
            xp: info.xp,
            messages: info.messages
        }));
    }
};
