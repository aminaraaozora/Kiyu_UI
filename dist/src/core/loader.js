import { logger } from './logger.js';
/** Commands come from the generated registry so a bundled build contains them all. */ export function registerCommands(target, commands) {
    for (const command of commands){
        if (!command?.data || typeof command.execute !== 'function') {
            logger.warn({
                name: command?.data?.name
            }, 'skipping invalid command module');
            continue;
        }
        target.commands.set(command.data.name, command);
        for (const alias of command.aliases ?? []){
            if (target.commands.has(alias)) {
                logger.warn({
                    alias,
                    command: command.data.name
                }, 'skipping duplicate alias');
                continue;
            }
            target.commands.set(alias, command);
        }
    }
}
export function registerEvents(client, events) {
    const emitter = client;
    for (const event of events){
        if (!event?.name || typeof event.execute !== 'function') {
            logger.warn({
                name: event?.name
            }, 'skipping invalid event module');
            continue;
        }
        const listener = (...args)=>{
            void event.execute(...args).catch((err)=>{
                logger.error({
                    err,
                    event: event.name
                }, 'event handler failed');
            });
        };
        if (event.once) emitter.once(event.name, listener);
        else emitter.on(event.name, listener);
    }
}
