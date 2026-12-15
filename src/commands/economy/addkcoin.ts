import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { adminAddBalance, getBalance } from '../../db/repositories/economyRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { LIMITS } from '../../config/defaults.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('add-kcoin')
    .setDescription('Give kcoin to a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('How much kcoin to add')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(LIMITS.maxBetCap),
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('Why (optional)').setMaxLength(200).setRequired(false),
    ),
  aliases: ['ak', 'add'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) {
      throw new UserError('common.error.permission');
    }
    await interaction.deferReply();

    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const target = interaction.options.getUser('user', true);
    const amount = interaction.options.getInteger('amount', true);
    const reason = interaction.options.getString('reason');

    if (target.bot) throw new UserError('economy.addkcoin.error.bot');

    await adminAddBalance(guildId, target.id, amount);
    const balance = await getBalance(guildId, target.id);

    const lines = [
      t(locale, 'economy.addkcoin.body', {
        user: `<@${target.id}>`,
        amount: money(amount, locale),
      }),
      kv(t(locale, 'economy.balance'), money(balance, locale)),
    ];
    if (reason) lines.push(kv(t(locale, 'economy.addkcoin.reason'), reason));

    await interaction.editReply(
      card({
        title: `${emo('kcoin')} ${t(locale, 'economy.addkcoin.title')}`,
        color: Colors.economy,
        lines,
      }),
    );
  },
} satisfies Command;
