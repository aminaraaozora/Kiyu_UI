import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { adminAddBalance, adminSetBalance, getBalance } from '../../db/repositories/economyRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('economy')
    .setDescription('Admin economy controls')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) =>
      s
        .setName('set')
        .setDescription('Set a member balance')
        .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
        .addIntegerOption((o) =>
          o.setName('amount').setDescription('New balance').setRequired(true).setMinValue(0),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Add or remove kcoin')
        .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
        .addIntegerOption((o) =>
          o.setName('amount').setDescription('Delta (negative to remove)').setRequired(true),
        ),
    ),
  aliases: ['eco', 'econ'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const target = interaction.options.getUser('user', true);
    const amount = interaction.options.getInteger('amount', true);
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      await adminSetBalance(guildId, target.id, amount);
    } else {
      await adminAddBalance(guildId, target.id, amount);
    }

    const balance = await getBalance(guildId, target.id);
    await interaction.editReply(
      card({
        title: `${emo('wrench')} ${t(locale, 'economy.admin.title')}`,
        color: Colors.economy,
        lines: [
          t(locale, 'economy.admin.body', {
            user: `<@${target.id}>`,
            action: sub,
            amount: amount.toLocaleString(),
          }),
          kv(t(locale, 'economy.balance'), money(balance, locale)),
        ],
      }),
    );
  },
} satisfies Command;
