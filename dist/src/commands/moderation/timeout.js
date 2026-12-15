import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { moderateMember } from '../../services/moderation/moderate.js';
import { caseCard } from '../../services/moderation/moderationService.js';
import { formatDuration, parseDuration } from '../../services/moderation/duration.js';
import { LIMITS } from '../../config/defaults.js';
import { UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
export default {
    data: new SlashCommandBuilder().setName('timeout').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).setDescription('Timeout a member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('duration').setDescription('e.g. 10m, 2h, 1d').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')),
    cooldownSeconds: 3,
    aliases: [
        'to',
        'tm'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ModerateMembers)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const reason = interaction.options.getString('reason') ?? '';
        const raw = interaction.options.getString('duration', true);
        const durationMs = parseDuration(raw);
        if (!durationMs) throw new UserError('mod.error.invalidDuration');
        if (durationMs > LIMITS.timeoutMaxMs) {
            throw new UserError('mod.error.durationTooLong', {
                max: formatDuration(LIMITS.timeoutMaxMs)
            });
        }
        const { modCase, locale } = await moderateMember(interaction, {
            type: 'timeout',
            permission: PermissionFlagsBits.ModerateMembers,
            reason,
            durationMs,
            action: async (target)=>{
                await target.timeout(durationMs, `${interaction.user.username}: ${reason || 'no reason'}`);
            }
        });
        await interaction.editReply(caseCard(modCase, locale));
    }
};
