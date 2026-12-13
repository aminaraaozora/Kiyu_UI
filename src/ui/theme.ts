import {
  CARD_RANKS,
  CARD_SUITS,
  cardEmojiName,
  cardUnicode,
  type CardEmojiName,
} from './deck.js';

export const Colors = {
  ai: 0x5865f2,
  economy: 0xf1c40f,
  win: 0x57f287,
  loss: 0xed4245,
  neutral: 0x2b2d31,
  leveling: 0x1abc9c,
  mod: 0xe67e22,
  error: 0xed4245,
} as const;

const BASE_EMOJI_NAMES = [
  'kcoin',
  'money_bag',
  'money_wings',
  'slot_machine',
  'cherry',
  'lemon',
  'orange',
  'watermelon',
  'bell',
  'star',
  'gem',
  'seven',
  'spade',
  'heart',
  'diamond',
  'club',
  'card_back',
  'joker',
  'trophy',
  'medal_gold',
  'medal_silver',
  'medal_bronze',
  'hourglass',
  'battery',
  'robot',
  'hammer',
  'lock',
  'tada',
  'gift',
  'confetti',
  'party_face',
  'clover',
  'balloon',
  'ticket',
  'sparkles',
  'crown',
  'warning',
  'wrench',
  'scissors',
  'chart',
  'check',
  'cross',
  'dice',
  'coin_heads',
  'coin_tails',
  'cards',
  'spin',
  'author',
] as const;

export type BaseEmojiName = (typeof BASE_EMOJI_NAMES)[number];
export type EmojiName = BaseEmojiName | CardEmojiName;

export const EmojiNames: readonly EmojiName[] = [
  ...BASE_EMOJI_NAMES,
  ...CARD_SUITS.flatMap((suit) => CARD_RANKS.map((rank) => cardEmojiName(suit, rank))),
];

const BASE_FALLBACK: Record<BaseEmojiName, string> = {
  kcoin: '\u{1FA99}',
  money_bag: '\u{1F4B0}',
  money_wings: '\u{1F4B8}',
  slot_machine: '\u{1F3B0}',
  cherry: '\u{1F352}',
  lemon: '\u{1F34B}',
  orange: '\u{1F34A}',
  watermelon: '\u{1F349}',
  bell: '\u{1F514}',
  star: '\u{2B50}',
  gem: '\u{1F48E}',
  seven: '7\u{FE0F}\u{20E3}',
  spade: '\u{2660}\u{FE0F}',
  heart: '\u{2665}\u{FE0F}',
  diamond: '\u{2666}\u{FE0F}',
  club: '\u{2663}\u{FE0F}',
  card_back: '\u{1F0B2}',
  joker: '\u{1F0CF}',
  trophy: '\u{1F3C6}',
  medal_gold: '\u{1F947}',
  medal_silver: '\u{1F948}',
  medal_bronze: '\u{1F949}',
  hourglass: '\u{231B}',
  battery: '\u{1F50B}',
  robot: '\u{1F916}',
  hammer: '\u{1F528}',
  lock: '\u{1F512}',
  tada: '\u{1F389}',
  gift: '\u{1F381}',
  confetti: '\u{1F38A}',
  party_face: '\u{1F973}',
  clover: '\u{1F340}',
  balloon: '\u{1F388}',
  ticket: '\u{1F39F}\u{FE0F}',
  sparkles: '\u{2728}',
  crown: '\u{1F451}',
  warning: '\u{26A0}\u{FE0F}',
  wrench: '\u{1F527}',
  scissors: '\u{2702}\u{FE0F}',
  chart: '\u{1F4C8}',
  check: '\u{2705}',
  cross: '\u{274C}',
  dice: '\u{1F3B2}',
  coin_heads: '\u{1FA99}',
  coin_tails: '\u{1F7E1}',
  cards: '\u{1F0CF}',
  spin: '\u{1F300}',
  author: '\u{1F464}',
};

const CARD_FALLBACK = Object.fromEntries(
  CARD_SUITS.flatMap((suit) =>
    CARD_RANKS.map((rank) => [cardEmojiName(suit, rank), cardUnicode(suit, rank)]),
  ),
) as Record<CardEmojiName, string>;

export const UNICODE_FALLBACK: Record<EmojiName, string> = {
  ...BASE_FALLBACK,
  ...CARD_FALLBACK,
};

export const BRAND = 'Kiyu UI';

export const REPO = {
  owner: 'aminaraaozora',
  name: 'Kiyu_UI',
  url: 'https://github.com/aminaraaozora/Kiyu_UI',
  avatar: 'https://github.com/aminaraaozora.png?size=64',
  commitUrl: (hash: string) => `https://github.com/aminaraaozora/Kiyu_UI/commit/${hash}`,
} as const;

/** Bump whenever `scripts/emoji/render.ts` changes the artwork so boot can re-upload it. */
export const EMOJI_ART_VERSION = 5;
