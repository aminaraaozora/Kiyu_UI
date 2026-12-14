import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MediaGalleryBuilder,
  SectionBuilder,
  StringSelectMenuBuilder,
  ThumbnailBuilder,
} from 'discord.js';
import type { Locale } from '../config/defaults.js';
import { t } from '../core/i18n.js';
import { card, kv, progressBar, separator, text, type CardPayload } from './cv2.js';
import { buttonEmoji, emo, money } from './emoji.js';
import { cardEmojiName, type CardRank } from './deck.js';
import { Colors } from './theme.js';
import { sanitizeUserText, truncate } from './sanitize.js';
import type { SlotResult } from '../services/gambling/slots/engine.js';
import { SYMBOL_BY_ID, type SlotSymbolId } from '../services/gambling/slots/constants.js';
import type { CoinflipResult } from '../services/gambling/coinflip.js';
import type { BjGame } from '../services/gambling/blackjack/store.js';
import { handValue, isBlackjack, type Card as BjCard, type Settlement } from '../services/gambling/blackjack/engine.js';

type Row = ActionRowBuilder<ButtonBuilder>;

function row(...buttons: ButtonBuilder[]): Row {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
}

function btn(customId: string, label: string, style: ButtonStyle, disabled = false): ButtonBuilder {
  const b = new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);
  if (disabled) b.setDisabled(true);
  return b;
}

function medal(index: number): string {
  if (index === 0) return emo('medal_gold');
  if (index === 1) return emo('medal_silver');
  if (index === 2) return emo('medal_bronze');
  return `**#${index + 1}**`;
}

interface LevelSnapshot {
  level: number;
  rank: number;
  intoLevel: number;
  needed: number;
  xp: number;
  messages: number;
}

/** `lvl 19` header + name + rank + XP bar. Discord allows three text blocks per section. */
function levelHeader(
  input: { locale: Locale; displayName: string; handle: string; avatarURL: string; percentile?: number } & LevelSnapshot,
): SectionBuilder {
  const { locale } = input;
  const remaining = Math.max(0, input.needed - input.intoLevel);
  const meta = [
    `\`#${input.rank}\``,
    input.percentile !== undefined ? t(locale, 'level.percentile', { percent: input.percentile }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return new SectionBuilder()
    .addTextDisplayComponents(
      text(`# ${t(locale, 'level.headline', { level: input.level })}`),
      text(`**${sanitizeUserText(input.displayName, 32)}** · \`@${sanitizeUserText(input.handle, 32)}\`\n-# ${meta}`),
      text(
        [
          `${progressBar(input.intoLevel, input.needed, 14)} **${input.intoLevel.toLocaleString()} / ${input.needed.toLocaleString()}**`,
          `-# ${t(locale, 'level.toNext', { xp: remaining.toLocaleString(), level: input.level + 1 })}`,
        ].join('\n'),
      ),
    )
    .setThumbnailAccessory(new ThumbnailBuilder().setURL(input.avatarURL));
}

export function levelCard(
  input: {
    locale: Locale;
    displayName: string;
    handle: string;
    avatarURL: string;
    percentile?: number;
  } & LevelSnapshot,
): CardPayload {
  const { locale } = input;
  return card({
    title: `${emo('trophy')} ${t(locale, 'level.card.title')}`,
    titleSize: 'h3',
    color: Colors.leveling,
    extra: [
      levelHeader(input),
      separator(),
      text(kv(t(locale, 'level.messages'), input.messages.toLocaleString())),
      text(kv(t(locale, 'level.xpTotal'), input.xp.toLocaleString())),
    ],
  });
}

export function profileCard(
  input: {
    locale: Locale;
    displayName: string;
    avatarURL: string;
    balance: number;
    totalWagered: number;
    totalWon: number;
    gamesPlayed: number;
    dailyStreak: number;
    handle?: string;
    level?: LevelSnapshot & { percentile?: number };
    roles?: string[];
    joinedAt?: number;
  },
): CardPayload {
  const { locale } = input;
  const handle = input.handle ?? input.displayName;
  const header = input.level
    ? levelHeader({ locale, displayName: input.displayName, handle, avatarURL: input.avatarURL, ...input.level })
    : new SectionBuilder()
        .addTextDisplayComponents(
          text(`# ${sanitizeUserText(input.displayName, 32)}`),
          text(`\`@${sanitizeUserText(handle, 32)}\``),
        )
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(input.avatarURL));

  const activity = [
    t(locale, 'economy.gamesInline', { n: input.gamesPlayed.toLocaleString() }),
    t(locale, 'economy.streakInline', { n: String(input.dailyStreak) }),
    t(locale, 'economy.wageredInline', { amount: money(input.totalWagered, locale) }),
  ].join(' · ');

  const extras = [
    separator(),
    text(kv(t(locale, 'economy.balance'), money(input.balance, locale))),
    text(`**${t(locale, 'profile.activity')}**\n${activity}`),
  ];
  if (input.roles && input.roles.length > 0) {
    extras.push(text(`**${t(locale, 'profile.roles')}**\n${input.roles.join(' ')}`));
  }

  return card({
    title: `${emo('money_bag')} ${t(locale, input.level ? 'profile.title' : 'economy.profile.title')}`,
    titleSize: input.level ? 'h3' : 'h1',
    color: Colors.economy,
    extra: [header, ...extras],
    footer: input.joinedAt
      ? t(locale, 'profile.joined', { ts: `<t:${Math.floor(input.joinedAt / 1000)}:R>` })
      : undefined,
  });
}

export function economyLeaderboardCard(input: {
  locale: Locale;
  rows: { userId: string; balance: number }[];
  page: number;
}): CardPayload {
  const { locale } = input;
  const lines =
    input.rows.length === 0
      ? [t(locale, 'leaderboard.empty')]
      : input.rows.map(
          (r, i) => `${medal(i)} <@${r.userId}> — ${money(r.balance, locale)}`,
        );
  return card({
    title: `${emo('trophy')} ${t(locale, 'leaderboard.economy.title')}`,
    color: Colors.economy,
    lines,
    footer: t(locale, 'leaderboard.page', { page: input.page }),
  });
}

export function levelLeaderboardCard(input: {
  locale: Locale;
  rows: { userId: string; xp: number; level: number }[];
  page: number;
}): CardPayload {
  const { locale } = input;
  const lines =
    input.rows.length === 0
      ? [t(locale, 'leaderboard.empty')]
      : input.rows.map(
          (r, i) => `${medal(i)} <@${r.userId}> — ${t(locale, 'level.levelShort', { level: r.level })} (${r.xp.toLocaleString()} XP)`,
        );
  return card({
    title: `${emo('chart')} ${t(locale, 'leaderboard.level.title')}`,
    color: Colors.leveling,
    lines,
    footer: t(locale, 'leaderboard.page', { page: input.page }),
  });
}

const SLOT_WIDTH = 21;

/**
 * OwO-style monospace machine. Custom emojis render at full message size only in plain
 * message content, so the frame is sent as text instead of a Components V2 card.
 */
export function slotMachine(reels: readonly SlotSymbolId[], suffix = ''): string {
  return slotFrame(reels, suffix);
}

/** `null` cells render the animated spin emoji, so stopped reels land one by one. */
export function slotFrame(reels: readonly (SlotSymbolId | null)[], suffix = ''): string {
  const cells = reels.map((id) => (id === null ? emo('spin') : emo(SYMBOL_BY_ID[id].emoji)));
  const border = '─'.repeat(SLOT_WIDTH);
  const empty = `│${' '.repeat(SLOT_WIDTH)}│`;
  return [
    '__ SLOTS __',
    `┌${border}┐`,
    `│ ${cells[0] ?? ' '} │ ${cells[1] ?? ' '} │ ${cells[2] ?? ' '} │${suffix ? `  ${suffix}` : ''}`,
    empty,
    `└${border}┘`,
  ].join('\n');
}

export function slotsSpinCard(input: {
  locale: Locale;
  reels?: SlotSymbolId[];
  bet: number;
  displayName: string;
  frame: number;
}): PlainMessage {
  const { locale } = input;
  const dots = '.'.repeat((input.frame % 3) + 1);
  const content = input.reels
    ? slotMachine(input.reels, `${t(locale, 'gambling.slots.spinning')}${dots}`)
    : `${t(locale, 'gambling.slots.spinning')}${dots}`;
  return plain(content);
}

export function slotsCard(input: {
  locale: Locale;
  result: SlotResult;
  bet: number;
  balance: number;
  displayName: string;
}): PlainMessage {
  const { locale, result } = input;
  const won = result.payout > 0;
  const name = sanitizeUserText(input.displayName, 40);
  const sentence = won
    ? t(locale, 'gambling.slots.resultWin', {
        name,
        bet: coins(input.bet, locale),
        payout: coins(result.payout, locale),
      })
    : t(locale, 'gambling.slots.resultLose', { name, bet: coins(input.bet, locale) });
  return plain(
    `${slotMachine(result.reels, sentence)}\n-# ${t(locale, 'economy.balance')} ${coins(
      input.balance,
      locale,
    )}`,
  );
}

function gifExtra(url?: string): MediaGalleryBuilder[] {
  return url ? [new MediaGalleryBuilder().addItems((item) => item.setURL(url))] : [];
}

export function coinflipSpinCard(input: {
  locale: Locale;
  pick: 'heads' | 'tails';
  bet: number;
  displayName: string;
  frame: number;
  gifUrl?: string;
}): CardPayload {
  const { locale } = input;
  const pick =
    input.pick === 'heads'
      ? t(locale, 'gambling.coinflip.heads')
      : t(locale, 'gambling.coinflip.tails');
  const lines = [
    kv(t(locale, 'gambling.coinflip.pick'), `${emo(input.pick === 'heads' ? 'coin_heads' : 'coin_tails')} ${pick}`),
    kv(t(locale, 'gambling.bet'), money(input.bet, locale)),
    `${t(locale, 'gambling.coinflip.flipping')}${'.'.repeat((input.frame % 3) + 1)}`,
  ];
  return card({
    title: `${emo('dice')} ${t(locale, 'gambling.coinflip.title')} — ${sanitizeUserText(input.displayName, 40)}`,
    color: Colors.economy,
    lines,
    extra: gifExtra(input.gifUrl),
  });
}

export function coinflipCard(input: {
  locale: Locale;
  result: CoinflipResult;
  balance: number;
  displayName: string;
}): CardPayload {
  const { locale, result } = input;
  const sideEmoji = result.side === 'heads' ? emo('coin_heads') : emo('coin_tails');
  const lines = [
    kv(t(locale, 'gambling.coinflip.pick'), result.pick === 'heads' ? t(locale, 'gambling.coinflip.heads') : t(locale, 'gambling.coinflip.tails')),
    kv(t(locale, 'gambling.coinflip.result'), `${sideEmoji} ${result.side === 'heads' ? t(locale, 'gambling.coinflip.heads') : t(locale, 'gambling.coinflip.tails')}`),
    kv(t(locale, 'gambling.bet'), money(result.payout > 0 ? result.payout : 0, locale)),
    kv(t(locale, 'economy.balance'), money(input.balance, locale)),
  ];
  return card({
    title: `${emo('dice')} ${t(locale, 'gambling.coinflip.title')} — ${sanitizeUserText(input.displayName, 40)}`,
    color: result.won ? Colors.win : Colors.loss,
    lines,
  });
}

function cardLabel(card: BjCard, _locale: Locale): string {
  return emo(cardEmojiName(card.suit, card.rank.toLowerCase() as CardRank));
}

export interface PlainMessage {
  content: string;
  components: Row[];
  allowedMentions: { parse: [] };
}

/** Compact coin amount for OwO-style sentences: `🪙 1,000`. */
function coins(amount: number, locale: Locale): string {
  return `${emo('kcoin')} ${Math.trunc(amount).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}`;
}

/** Plain message payload: no Components V2, so custom emojis keep their full size. */
function plain(content: string, components: Row[] = []): PlainMessage {
  return { content, components, allowedMentions: { parse: [] } };
}

/**
 * OwO-style blackjack layout: dealer row, player row and emoji-only hit/stand buttons
 * inside the standard card container.
 */
export function blackjackMessage(input: {
  locale: Locale;
  game: BjGame;
  settlement?: Settlement;
  balance: number;
  displayName: string;
}): CardPayload {
  const { locale, game, settlement } = input;
  const name = sanitizeUserText(input.displayName, 40);
  const awaiting = game.status === 'awaiting' && !settlement;
  const dealerCards = awaiting
    ? [cardLabel(game.dealer[0]!, locale), emo('card_back')]
    : game.dealer.map((card) => cardLabel(card, locale));
  const dealerTotal = awaiting
    ? handValue([game.dealer[0]!]).total
    : handValue(game.dealer).total;

  const lines = [
    t(locale, 'blackjack.intro', { name, bet: coins(game.stake, locale) }),
    '',
    `**${t(locale, 'blackjack.dealer')} [${dealerTotal}${awaiting ? '+?' : ''}]**`,
    dealerCards.join(' '),
    '',
    `**${name} [${handValue(game.player).total}]**`,
    game.player.map((card) => cardLabel(card, locale)).join(' '),
    '',
  ];

  let color: number = Colors.ai;
  if (settlement) {
    const sign = settlement.net >= 0 ? '+' : '-';
    color = settlement.net > 0 ? Colors.win : settlement.net < 0 ? Colors.loss : Colors.neutral;
    lines.push(
      `🎲 ~ ${t(locale, `blackjack.outcome.${settlement.outcome}`)} ${sign}${coins(
        Math.abs(settlement.net),
        locale,
      )} · ${t(locale, 'economy.balance')} ${coins(input.balance, locale)}`,
    );
  } else if (isBlackjack(game.player)) {
    color = Colors.win;
    lines.push(`🎉 ${t(locale, 'blackjack.blackjack')}`);
  } else {
    lines.push(`🎲 ~ ${t(locale, 'blackjack.inProgress')}`);
  }

  const components: Row[] = [];
  if (awaiting) {
    // Emoji-only buttons so the row reads like OwO's reaction bar.
    components.push(
      row(
        new ButtonBuilder()
          .setCustomId(`bj:${game.id}:hit`)
          .setStyle(ButtonStyle.Primary)
          .setEmoji('✊'),
        new ButtonBuilder()
          .setCustomId(`bj:${game.id}:stand`)
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🛑'),
      ),
    );
  }

  return card({
    title: `${emo('cards')} ${t(locale, 'blackjack.title')}`,
    color,
    lines,
    rows: components,
    footer: awaiting ? t(locale, 'blackjack.footer') : undefined,
  });
}

export function dropCard(input: { locale: Locale; amount: number; id: string }): CardPayload {
  return card({
    title: `${emo('tada')} ${t(input.locale, 'drop.title')}`,
    color: Colors.economy,
    lines: [
      t(input.locale, 'drop.body', { amount: input.amount.toLocaleString() }),
      t(input.locale, 'drop.hint'),
    ],
    rows: [
      row(
        new ButtonBuilder()
          .setCustomId(`drop:claim:${input.id}`)
          .setLabel(t(input.locale, 'drop.button'))
          .setStyle(ButtonStyle.Success)
          .setEmoji(buttonEmoji('money_bag')),
      ),
    ],
  });
}

export function payConfirmCard(input: {
  locale: Locale;
  amount: number;
  received: number;
  tax: number;
  targetId: string;
  id: string;
}): CardPayload {
  const { locale } = input;
  return card({
    title: `${emo('money_wings')} ${t(locale, 'economy.pay.confirm.title')}`,
    color: Colors.economy,
    lines: [
      t(locale, 'economy.pay.confirm.body', {
        amount: input.amount.toLocaleString(),
        target: `<@${input.targetId}>`,
        received: input.received.toLocaleString(),
        tax: input.tax.toLocaleString(),
      }),
      t(locale, 'economy.pay.confirm.warning'),
    ],
    rows: [
      row(
        btn(`pay:confirm:${input.id}`, t(locale, 'common.confirm'), ButtonStyle.Success),
        btn(`pay:cancel:${input.id}`, t(locale, 'common.cancel'), ButtonStyle.Danger),
      ),
    ],
  });
}

export function payResultCard(input: {
  locale: Locale;
  amount: number;
  received: number;
  tax: number;
  targetId: string;
  balance: number;
}): CardPayload {
  const { locale } = input;
  return card({
    title: `${emo('money_wings')} ${t(locale, 'economy.pay.title')}`,
    color: Colors.win,
    lines: [
      t(locale, 'economy.pay.body', {
        amount: input.amount.toLocaleString(),
        target: `<@${input.targetId}>`,
        received: input.received.toLocaleString(),
        tax: input.tax.toLocaleString(),
      }),
      kv(t(locale, 'economy.balance'), money(input.balance, locale)),
    ],
  });
}

export function aiStatsCard(input: {
  locale: Locale;
  userRequests: number;
  guildRequests: number;
  guildCap: number;
  globalTokens: number;
  globalBudget: number;
  top: { userId: string; requests: number }[];
  model: string;
  breakerOpen: boolean;
}): CardPayload {
  const { locale } = input;
  const lines = [
    kv(t(locale, 'ai.stats.user'), `${input.userRequests}`),
    kv(t(locale, 'ai.stats.guild'), `${input.guildRequests} / ${input.guildCap}`),
    progressBar(input.guildRequests, input.guildCap),
    kv(
      t(locale, 'ai.stats.global'),
      `${input.globalTokens.toLocaleString()} / ${input.globalBudget.toLocaleString()}`,
    ),
    kv(t(locale, 'ai.stats.model'), input.model),
    kv(t(locale, 'ai.stats.breaker'), input.breakerOpen ? t(locale, 'ai.stats.open') : t(locale, 'ai.stats.closed')),
  ];
  if (input.top.length > 0) {
    lines.push('', t(locale, 'ai.stats.top'));
    for (const [i, u] of input.top.entries()) {
      lines.push(`${medal(i)} <@${u.userId}> — ${u.requests}`);
    }
  }
  return card({ title: `${emo('robot')} ${t(locale, 'ai.stats.title')}`, color: Colors.ai, lines });
}

export function helpCard(input: {
  locale: Locale;
  groups: { title: string; items: { name: string; description: string; aliases?: readonly string[] }[] }[];
  selectRow?: ActionRowBuilder<StringSelectMenuBuilder>;
}): CardPayload {
  const { locale } = input;
  const lines: string[] = [];
  for (const g of input.groups) {
    lines.push(`**${g.title}**`);
    for (const item of g.items) {
      const aliases = item.aliases?.length ? ` (${item.aliases.map((a) => `\`${a}\``).join(', ')})` : '';
      lines.push(`\`/${item.name}\`${aliases} — ${truncate(item.description, 80)}`);
    }
    lines.push('');
  }
  return card({
    title: `${emo('robot')} ${t(locale, 'help.title')}`,
    color: Colors.ai,
    lines,
    footer: t(locale, 'help.footer'),
    selectRows: input.selectRow ? [input.selectRow] : [],
  });
}

export function simpleCard(input: {
  locale: Locale;
  title: string;
  body: string;
  color?: number;
  ephemeral?: boolean;
}): CardPayload {
  return card({
    title: input.title,
    color: input.color ?? Colors.neutral,
    lines: [input.body],
  });
}

export function levelUpCard(input: {
  locale: Locale;
  userId: string;
  level: number;
}): CardPayload {
  return card({
    title: `${emo('tada')} ${t(input.locale, 'level.up.title')}`,
    color: Colors.leveling,
    lines: [t(input.locale, 'level.up.body', { user: `<@${input.userId}>`, level: input.level })],
  });
}

export function giveawayCard(input: {
  locale: Locale;
  giveawayId: string;
  prize: string;
  hostId: string;
  winnerCount: number;
  endsAt: number;
  entries: number;
  winnerIds?: string[];
  ended?: boolean;
}): CardPayload {
  const { locale } = input;
  const winners = input.winnerIds ?? [];
  const lines = [
    `**${sanitizeUserText(input.prize, 200)}**`,
    kv(t(locale, 'giveaway.card.host'), `<@${input.hostId}>`),
    kv(t(locale, 'giveaway.card.winners'), `${input.winnerCount}`),
    kv(t(locale, 'giveaway.card.entries'), `${input.entries}`),
  ];

  if (input.ended) {
    lines.push(kv(t(locale, 'giveaway.card.status'), t(locale, 'giveaway.card.ended')));
    lines.push(
      winners.length > 0
        ? t(locale, 'giveaway.card.won', { winners: winners.map((id) => `<@${id}>`).join(', ') })
        : t(locale, 'giveaway.card.noEntries'),
    );
  } else {
    lines.push(kv(t(locale, 'giveaway.card.ends'), `<t:${Math.floor(input.endsAt / 1000)}:R>`));
  }

  const button = new ButtonBuilder()
    .setCustomId(`giveaway:enter:${input.giveawayId}`)
    .setLabel(t(locale, input.ended ? 'giveaway.button.ended' : 'giveaway.button.enter'))
    .setStyle(input.ended ? ButtonStyle.Secondary : ButtonStyle.Success)
    .setEmoji(buttonEmoji('ticket'))
    .setDisabled(Boolean(input.ended));

  return card({
    title: `${emo(input.ended ? 'party_face' : 'gift')} ${t(locale, 'giveaway.card.title')}`,
    color: input.ended ? Colors.win : Colors.economy,
    lines,
    rows: [row(button)],
    ...(winners.length > 0 ? { mentions: winners } : {}),
  });
}
