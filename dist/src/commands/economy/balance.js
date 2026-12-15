import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { profileCard } from '../../ui/cards.js';
import { gid } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('balance').setDescription('Show a member kcoin balance').addUserOption((o)=>o.setName('user').setDescription('Member to inspect')),
    aliases: [
        'b',
        'bal',
        'kc2'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = (await getConfig(guildId)).locale;
        const target = interaction.options.getUser('user') ?? interaction.user;
        const member = await getMember(guildId, target.id);
        const balance = member?.economy.balance ?? 0;
        await interaction.editReply(profileCard({
            locale,
            displayName: target.displayName,
            avatarURL: target.displayAvatarURL({
                size: 128
            }),
            balance,
            totalWagered: member?.economy.totalWagered ?? 0,
            totalWon: member?.economy.totalWon ?? 0,
            gamesPlayed: member?.economy.gamesPlayed ?? 0,
            dailyStreak: member?.economy.dailyStreak ?? 0
        }));
    }
};
