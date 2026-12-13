import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';

export type CommandBuilder =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | SlashCommandSubcommandsOnlyBuilder;

export interface Command {
  data: CommandBuilder;
  /** Short names for the message prefix path, e.g. `bj` for blackjack. */
  aliases?: readonly string[];
  cooldownSeconds?: number;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}

export interface BotEvent {
  name: string;
  once?: boolean;
  execute(...args: never[]): Promise<void>;
}
