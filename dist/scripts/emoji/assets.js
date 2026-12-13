import { CARD_RANKS, CARD_SUITS, cardEmojiName, cardUnicode } from '../../src/ui/deck.js';
function hex(value) {
    const n = Number.parseInt(value.replace('#', ''), 16);
    return [
        n >> 16 & 0xff,
        n >> 8 & 0xff,
        n & 0xff
    ];
}
const PALETTES = {
    gold: {
        bg: [
            hex('3a2c0a'),
            hex('7a5a12')
        ],
        fg: hex('ffd166'),
        accent: hex('fff3c4')
    },
    violet: {
        bg: [
            hex('1f1140'),
            hex('3b2470')
        ],
        fg: hex('b388ff'),
        accent: hex('e6d9ff')
    },
    teal: {
        bg: [
            hex('062b2b'),
            hex('0f4a4a')
        ],
        fg: hex('4dd0c4'),
        accent: hex('d6fff9')
    },
    red: {
        bg: [
            hex('3a0f14'),
            hex('6b1a22')
        ],
        fg: hex('ff6b6b'),
        accent: hex('ffd0d0')
    },
    blue: {
        bg: [
            hex('0b1b3a'),
            hex('16336b')
        ],
        fg: hex('6ea8ff'),
        accent: hex('d6e4ff')
    },
    green: {
        bg: [
            hex('0b2b18'),
            hex('16522c')
        ],
        fg: hex('5ce08a'),
        accent: hex('d4ffe0')
    },
    slate: {
        bg: [
            hex('20222a'),
            hex('3a3f4b')
        ],
        fg: hex('c7cdd8'),
        accent: hex('ffffff')
    },
    pink: {
        bg: [
            hex('3a0f2a'),
            hex('6b1a4a')
        ],
        fg: hex('ff7ad9'),
        accent: hex('ffd6f2')
    },
    amber: {
        bg: [
            hex('3a220a'),
            hex('6b3f12')
        ],
        fg: hex('ffb14d'),
        accent: hex('ffe3bd')
    },
    card_black: {
        bg: [
            hex('20222a'),
            hex('3a3f4b')
        ],
        fg: hex('f7f4ea'),
        accent: hex('1b1d24')
    },
    card_red: {
        bg: [
            hex('3a0f14'),
            hex('6b1a22')
        ],
        fg: hex('f7f4ea'),
        accent: hex('b3182a')
    }
};
const ENTRIES = [
    {
        name: 'kcoin',
        shape: 'coin_face',
        palette: 'gold',
        unicode: '🪙',
        keywords: [
            'coin',
            'currency',
            'money'
        ],
        file: 'coin/heads.png'
    },
    {
        name: 'money_bag',
        shape: 'bag',
        palette: 'gold',
        unicode: '💰',
        keywords: [
            'bag',
            'money',
            'rich'
        ],
        file: 'emojis/fluent/money_bag.png'
    },
    {
        name: 'money_wings',
        shape: 'bag',
        palette: 'green',
        unicode: '💸',
        keywords: [
            'transfer',
            'pay',
            'fly'
        ],
        file: 'emojis/fluent/money_wings.png'
    },
    {
        name: 'slot_machine',
        shape: 'slot',
        palette: 'violet',
        unicode: '🎰',
        keywords: [
            'slot',
            'gamble',
            'spin'
        ]
    },
    {
        name: 'spin',
        shape: 'slot',
        palette: 'slate',
        unicode: '🌀',
        keywords: [
            'spin',
            'reel',
            'slot',
            'animated'
        ],
        file: 'slots/spin.gif'
    },
    {
        name: 'cherry',
        shape: 'cherry',
        palette: 'red',
        unicode: '🍒',
        keywords: [
            'cherry',
            'fruit',
            'slot'
        ],
        file: 'emojis/vendor/twemoji/1f352.png'
    },
    {
        name: 'lemon',
        shape: 'lemon',
        palette: 'amber',
        unicode: '🍋',
        keywords: [
            'lemon',
            'fruit',
            'slot'
        ],
        file: 'emojis/vendor/twemoji/1f34b.png'
    },
    {
        name: 'orange',
        shape: 'orange',
        palette: 'amber',
        unicode: '🍊',
        keywords: [
            'orange',
            'fruit',
            'slot'
        ],
        file: 'emojis/vendor/twemoji/1f34a.png'
    },
    {
        name: 'watermelon',
        shape: 'watermelon',
        palette: 'green',
        unicode: '🍉',
        keywords: [
            'watermelon',
            'fruit',
            'slot'
        ],
        file: 'emojis/vendor/twemoji/1f349.png'
    },
    {
        name: 'bell',
        shape: 'bell',
        palette: 'gold',
        unicode: '🔔',
        keywords: [
            'bell',
            'slot',
            'ring'
        ],
        file: 'emojis/vendor/twemoji/1f514.png'
    },
    {
        name: 'star',
        shape: 'star',
        palette: 'gold',
        unicode: '⭐',
        keywords: [
            'star',
            'favorite'
        ],
        file: 'emojis/vendor/twemoji/2b50.png'
    },
    {
        name: 'gem',
        shape: 'gem',
        palette: 'blue',
        unicode: '💎',
        keywords: [
            'gem',
            'diamond',
            'rare'
        ],
        file: 'emojis/vendor/twemoji/1f48e.png'
    },
    {
        name: 'seven',
        shape: 'seven',
        palette: 'red',
        unicode: '7️⃣',
        keywords: [
            'seven',
            'slot',
            'jackpot'
        ],
        file: 'emojis/vendor/twemoji/37-20e3.png'
    },
    {
        name: 'spade',
        shape: 'spade',
        palette: 'slate',
        unicode: '♠️',
        keywords: [
            'spade',
            'card',
            'blackjack'
        ]
    },
    {
        name: 'heart',
        shape: 'heart',
        palette: 'red',
        unicode: '♥️',
        keywords: [
            'heart',
            'card',
            'love'
        ]
    },
    {
        name: 'diamond',
        shape: 'gem',
        palette: 'pink',
        unicode: '♦️',
        keywords: [
            'diamond',
            'card',
            'suit'
        ]
    },
    {
        name: 'club',
        shape: 'club',
        palette: 'slate',
        unicode: '♣️',
        keywords: [
            'club',
            'card',
            'suit'
        ]
    },
    {
        name: 'card_back',
        shape: 'card_back',
        palette: 'blue',
        unicode: '🎴',
        keywords: [
            'card',
            'back',
            'hidden'
        ]
    },
    {
        name: 'joker',
        shape: 'joker',
        palette: 'violet',
        unicode: '🃏',
        keywords: [
            'joker',
            'card',
            'wild'
        ]
    },
    {
        name: 'trophy',
        shape: 'trophy',
        palette: 'gold',
        unicode: '🏆',
        keywords: [
            'trophy',
            'rank',
            'winner'
        ],
        file: 'emojis/fluent/trophy.png'
    },
    {
        name: 'medal_gold',
        shape: 'medal',
        palette: 'gold',
        unicode: '🥇',
        keywords: [
            'medal',
            'first',
            'gold'
        ],
        file: 'emojis/fluent/medal_gold.png'
    },
    {
        name: 'medal_silver',
        shape: 'medal',
        palette: 'slate',
        unicode: '🥈',
        keywords: [
            'medal',
            'second',
            'silver'
        ],
        file: 'emojis/fluent/medal_silver.png'
    },
    {
        name: 'medal_bronze',
        shape: 'medal',
        palette: 'amber',
        unicode: '🥉',
        keywords: [
            'medal',
            'third',
            'bronze'
        ],
        file: 'emojis/fluent/medal_bronze.png'
    },
    {
        name: 'hourglass',
        shape: 'hourglass',
        palette: 'amber',
        unicode: '⏳',
        keywords: [
            'time',
            'wait',
            'cooldown'
        ],
        file: 'emojis/fluent/hourglass.png'
    },
    {
        name: 'battery',
        shape: 'battery',
        palette: 'green',
        unicode: '🔋',
        keywords: [
            'ping',
            'latency',
            'power'
        ],
        file: 'emojis/fluent/battery.png'
    },
    {
        name: 'robot',
        shape: 'robot',
        palette: 'blue',
        unicode: '🤖',
        keywords: [
            'ai',
            'bot',
            'gemini'
        ],
        file: 'emojis/fluent/robot.png'
    },
    {
        name: 'hammer',
        shape: 'hammer',
        palette: 'slate',
        unicode: '🔨',
        keywords: [
            'mod',
            'ban',
            'hammer'
        ],
        file: 'emojis/fluent/hammer.png'
    },
    {
        name: 'lock',
        shape: 'lock',
        palette: 'slate',
        unicode: '🔒',
        keywords: [
            'lock',
            'close',
            'channel'
        ],
        file: 'emojis/fluent/lock.png'
    },
    {
        name: 'tada',
        shape: 'burst',
        palette: 'pink',
        unicode: '🎉',
        keywords: [
            'party',
            'drop',
            'celebrate'
        ],
        file: 'emojis/fluent/tada.png'
    },
    {
        name: 'gift',
        shape: 'gift',
        palette: 'pink',
        unicode: '🎁',
        keywords: [
            'giveaway',
            'prize',
            'present'
        ],
        file: 'emojis/fluent/gift.png'
    },
    {
        name: 'confetti',
        shape: 'burst',
        palette: 'pink',
        unicode: '🎊',
        keywords: [
            'giveaway',
            'confetti',
            'celebrate'
        ],
        file: 'emojis/fluent/confetti.png'
    },
    {
        name: 'party_face',
        shape: 'face',
        palette: 'pink',
        unicode: '🥳',
        keywords: [
            'giveaway',
            'party',
            'winner'
        ],
        file: 'emojis/fluent/party_face.png'
    },
    {
        name: 'clover',
        shape: 'clover',
        palette: 'green',
        unicode: '🍀',
        keywords: [
            'giveaway',
            'luck',
            'lucky'
        ],
        file: 'emojis/fluent/clover.png'
    },
    {
        name: 'balloon',
        shape: 'balloon',
        palette: 'red',
        unicode: '🎈',
        keywords: [
            'giveaway',
            'party',
            'celebrate'
        ],
        file: 'emojis/fluent/balloon.png'
    },
    {
        name: 'ticket',
        shape: 'ticket',
        palette: 'amber',
        unicode: '🎟️',
        keywords: [
            'giveaway',
            'entry',
            'raffle'
        ],
        file: 'emojis/fluent/ticket.png'
    },
    {
        name: 'sparkles',
        shape: 'sparkles',
        palette: 'violet',
        unicode: '✨',
        keywords: [
            'giveaway',
            'shine',
            'rare'
        ],
        file: 'emojis/fluent/sparkles.png'
    },
    {
        name: 'crown',
        shape: 'crown',
        palette: 'gold',
        unicode: '👑',
        keywords: [
            'giveaway',
            'winner',
            'king'
        ],
        file: 'emojis/fluent/crown.png'
    },
    {
        name: 'warning',
        shape: 'triangle',
        palette: 'amber',
        unicode: '⚠️',
        keywords: [
            'warn',
            'caution',
            'error'
        ],
        file: 'emojis/fluent/warning.png'
    },
    {
        name: 'wrench',
        shape: 'wrench',
        palette: 'slate',
        unicode: '🔧',
        keywords: [
            'config',
            'setup',
            'tools'
        ],
        file: 'emojis/fluent/wrench.png'
    },
    {
        name: 'scissors',
        shape: 'scissors',
        palette: 'slate',
        unicode: '✂️',
        keywords: [
            'purge',
            'cut',
            'delete'
        ],
        file: 'emojis/fluent/scissors.png'
    },
    {
        name: 'chart',
        shape: 'bars',
        palette: 'green',
        unicode: '📈',
        keywords: [
            'leaderboard',
            'stats',
            'chart'
        ],
        file: 'emojis/fluent/chart.png'
    },
    {
        name: 'check',
        shape: 'check',
        palette: 'green',
        unicode: '✅',
        keywords: [
            'ok',
            'success',
            'done'
        ],
        file: 'emojis/fluent/check.png'
    },
    {
        name: 'author',
        shape: 'face',
        palette: 'violet',
        unicode: '👤',
        keywords: [
            'avatar',
            'author',
            'github'
        ],
        file: 'emojis/author.png'
    },
    {
        name: 'cross',
        shape: 'cross',
        palette: 'red',
        unicode: '❌',
        keywords: [
            'no',
            'fail',
            'cancel'
        ],
        file: 'emojis/fluent/cross.png'
    },
    {
        name: 'dice',
        shape: 'dice',
        palette: 'violet',
        unicode: '🎲',
        keywords: [
            'dice',
            'random',
            'coinflip'
        ]
    },
    {
        name: 'coin_heads',
        shape: 'coin_face',
        palette: 'gold',
        unicode: '🪙',
        keywords: [
            'coinflip',
            'heads',
            'coin'
        ],
        file: 'coin/heads.png'
    },
    {
        name: 'coin_tails',
        shape: 'coin_star',
        palette: 'amber',
        unicode: '🟡',
        keywords: [
            'coinflip',
            'tails',
            'coin'
        ],
        file: 'coin/tails.png'
    },
    {
        name: 'cards',
        shape: 'cards',
        palette: 'blue',
        unicode: '🎴',
        keywords: [
            'cards',
            'hand',
            'blackjack'
        ]
    },
    ...CARD_SUITS.flatMap((suit)=>CARD_RANKS.map((rank)=>({
                name: cardEmojiName(suit, rank),
                shape: `card:${suit}:${rank.toUpperCase()}`,
                palette: suit === 'heart' || suit === 'diamond' ? 'card_red' : 'card_black',
                unicode: cardUnicode(suit, rank),
                keywords: [
                    'card',
                    suit,
                    rank,
                    'blackjack'
                ]
            })))
];
export const EMOJI_ASSETS = ENTRIES.map((entry)=>{
    const palette = PALETTES[entry.palette];
    return {
        name: entry.name,
        shape: entry.shape,
        bg: palette.bg,
        fg: palette.fg,
        accent: palette.accent,
        unicode: entry.unicode,
        keywords: entry.keywords,
        ...entry.file ? {
            file: entry.file
        } : {}
    };
});
export function assetByName(name) {
    return EMOJI_ASSETS.find((a)=>a.name === name);
}
