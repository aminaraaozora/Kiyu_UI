import { ActivityType, Events } from 'discord.js';
import { logger } from '../core/logger.js';
import { syncCommands } from '../core/commandSync.js';
import { warmEmojiCache } from '../core/emojiBoot.js';
import { startEmojiArtSync } from '../core/emojiArt.js';
import { ensureStarterEmojis } from '../core/emojiStarter.js';
import { warmRankRenderer } from '../ui/rankImage.js';
import { resumeGiveaways } from '../services/giveaway/giveawayService.js';
export default {
    name: Events.ClientReady,
    once: true,
    async execute (client) {
        const count = await warmEmojiCache();
        void warmRankRenderer().catch((err)=>{
            logger.warn({
                err
            }, 'rank renderer warmup failed');
        });
        void ensureStarterEmojis(client).catch((err)=>{
            logger.warn({
                err
            }, 'starter emoji setup failed');
        });
        void startEmojiArtSync();
        const sync = await syncCommands(client).catch((err)=>{
            logger.warn({
                err
            }, 'command sync failed');
            return null;
        });
        const giveaways = await resumeGiveaways(client).catch((err)=>{
            logger.warn({
                err
            }, 'failed to resume giveaways');
            return 0;
        });
        client.user.setPresence({
            status: 'online',
            activities: [
                {
                    name: '/help',
                    type: ActivityType.Watching
                }
            ]
        });
        logger.info({
            tag: client.user.tag,
            guilds: client.guilds.cache.size,
            emojis: count,
            giveaways,
            commands: sync?.registered,
            commandsSynced: sync?.deploy ?? false,
            missingCommands: sync?.missing
        }, 'Kiyu UI online');
    }
};
