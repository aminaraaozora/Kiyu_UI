import type { Client } from 'discord.js';
import type { BotEvent, Command } from '../types/index.js';
import { logger } from './logger.js';

interface Emitter {
  on(event: string, listener: (...args: never[]) => void): unknown;
  once(event: string, listener: (...args: never[]) => void): unknown;
}

/** Commands come from the generated registry so a bundled build contains them all. */
export function registerCommands(
  target: { commands: Map<string, Command> },
  commands: readonly Command[],
): void {
  for (const command of commands) {
    if (!command?.data || typeof command.execute !== 'function') {
      logger.warn({ name: command?.data?.name }, 'skipping invalid command module');
      continue;
    }
    target.commands.set(command.data.name, command);
    for (const alias of command.aliases ?? []) {
      if (target.commands.has(alias)) {
        logger.warn({ alias, command: command.data.name }, 'skipping duplicate alias');
        continue;
      }
      target.commands.set(alias, command);
    }
  }
}

export function registerEvents(client: Client, events: readonly BotEvent[]): void {
  const emitter = client as unknown as Emitter;
  for (const event of events) {
    if (!event?.name || typeof event.execute !== 'function') {
      logger.warn({ name: event?.name }, 'skipping invalid event module');
      continue;
    }
    const listener = (...args: never[]): void => {
      void event.execute(...args).catch((err: unknown) => {
        logger.error({ err, event: event.name }, 'event handler failed');
      });
    };
    if (event.once) emitter.once(event.name, listener);
    else emitter.on(event.name, listener);
  }
}
