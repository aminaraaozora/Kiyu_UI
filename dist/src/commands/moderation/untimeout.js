import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createCase } from '../../db/repositories/modCaseRepo.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { caseCard, postModlog } from '../../services/moderation/moderationService.js';
import { checkHierarchy } from '../../services/moderation/hierarchy.js';
import { actorMember, guildOf, resolveTarget } from '../../core/cmdHelpers.js';
import { HierarchyError, UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
export default {
    data: new SlashCommandBuilder().setName('untimeout').setDescription('Remove a timeout from a member').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')),
    cooldownSeconds: 3,
    aliases: [
        'ut',
        'unt'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ModerateMembers)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guild = guildOf(interaction);
        const config = await getConfig(guild.id);
        const { target, bot } = resolveTarget(interaction);
        const actor = actorMember(interaction);
        const reason = interaction.options.getString('reason') ?? '';
        const guard = checkHierarchy({
            guild,
            actor,
            target,
            bot,
            requiredPermission: PermissionFlagsBits.ModerateMembers
        });
        if (!guard.ok) throw new HierarchyError(guard.reason);
        await target.timeout(null, `${interaction.user.username}: ${reason || 'no reason'}`);
        const modCase = await createCase({
            guildId: guild.id,
            type: 'untimeout',
            targetId: target.id,
            moderatorId: interaction.user.id,
            reason
        });
        await postModlog(interaction.client, guild.id, modCase);
        await interaction.editReply(caseCard(modCase, config.locale));
    }
};
