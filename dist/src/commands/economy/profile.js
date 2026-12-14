import { SlashCommandBuilder } from 'discord.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { profileCard } from '../../ui/cards.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ROLE_LIMIT = 4;
export default {
    data: new SlashCommandBuilder().setName('profile').setDescription('Hồ sơ: cấp độ, kcoin, vai trò').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
    aliases: [
        'pr'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const guildMember = interaction.options.getMember('user') ?? interaction.member;
        const [member, level] = await Promise.all([
            getMember(guildId, target.id),
            rankInfo(guildId, target.id)
        ]);
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && level.rank <= total ? Math.max(1, Math.ceil(level.rank / total * 100)) : undefined;
        const roles = guildMember ? [
            ...guildMember.roles.cache.values()
        ].filter((role)=>role.id !== guildMember.guild.id).sort((a, b)=>b.position - a.position).slice(0, ROLE_LIMIT).map((role)=>`<@&${role.id}>`) : [];
        await interaction.editReply(profileCard({
            locale,
            displayName: target.displayName,
            handle: target.username,
            avatarURL: target.displayAvatarURL({
                size: 256
            }),
            balance: member?.economy.balance ?? 0,
            totalWagered: member?.economy.totalWagered ?? 0,
            totalWon: member?.economy.totalWon ?? 0,
            gamesPlayed: member?.economy.gamesPlayed ?? 0,
            dailyStreak: member?.economy.dailyStreak ?? 0,
            level: {
                ...level,
                percentile
            },
            roles,
            joinedAt: guildMember?.joinedTimestamp ?? undefined
        }));
    }
};
