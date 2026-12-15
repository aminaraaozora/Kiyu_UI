import { readFileSync } from 'node:fs';
import { renderRankAnimation, renderRankCard } from './src/ui/rankImage.js';
import { resolveSlots } from './src/ui/emojiSlots.js';

const avatar = readFileSync('assets/emojis/author.png');
const badges = await resolveSlots(undefined);
const input = {
  displayName: 'Tích cực 5k/1 ngày', handle: 'aminaraaozora', avatar, serverIcon: avatar, serverName: 'Aozorians',
  background: null, level: 2, rank: 1, intoLevel: 65, needed: 220, pill: '16 tin nhắn', barLabel: 'Chat Activity',
  caption: 'Còn 155 XP', accent: '#2f6df6', variant: 'level' as const, badges,
  roles: ['👑 | Quản Trị Viên', '🎮 Gamer'], rolesLabel: 'Vai trò',
  rows: [
    { icon: 'xp' as const, label: 'Global XP', value: '320' },
    { icon: 'chat' as const, label: 'Chat Activity', value: '16' },
    { icon: 'clock' as const, label: 'Tham gia', value: 'năm ngoái' },
  ],
};
let t = Date.now();
const png = await renderRankCard(input);
console.log('static', Date.now() - t + 'ms', (png.length / 1024).toFixed(0) + 'KB');
t = Date.now();
const gif = await renderRankAnimation(input);
console.log('gif', Date.now() - t + 'ms', (gif.length / 1024).toFixed(0) + 'KB');
