import { REST, Routes } from 'discord.js';
import { env } from '../config/env.js';
import { commands } from '../generated/registry.js';
import { logger } from './logger.js';
function optionSignature(option) {
    const choices = (option.choices ?? []).map((choice)=>choice.name).join('|');
    const nested = (option.options ?? []).map(optionSignature).join(',');
    return `${option.name}#${option.type}#${option.required ? 1 : 0}#${option.description ?? ''}#${choices}#${nested}`;
}
function commandSignature(command) {
    const options = (command.options ?? []).map(optionSignature).join(',');
    return `${command.name}#${command.description ?? ''}#${options}`;
}
/**
 * Compare the local commands with what Discord has registered. Options matter as much as
 * names: adding an option to an existing command (for example a `file` upload) is invisible
 * in Discord until the command is re-registered.
 */ export function planSync(local, remote) {
    const remoteByName = new Map(remote.map((command)=>[
            command.name,
            command
        ]));
    const localNames = new Set(local.map((command)=>command.name));
    const missing = local.filter((command)=>!remoteByName.has(command.name)).map((command)=>command.name);
    const stale = remote.filter((command)=>!localNames.has(command.name)).map((command)=>command.name);
    const changed = local.filter((command)=>{
        const match = remoteByName.get(command.name);
        return match ? commandSignature(match) !== commandSignature(command) : false;
    }).map((command)=>command.name);
    return {
        deploy: missing.length > 0 || stale.length > 0 || changed.length > 0,
        missing,
        stale,
        changed
    };
}
/**
 * Keep Discord's command picker in step with the code. Without this a new command such as
 * `/say` stays invisible until someone runs `deploy-commands` by hand.
 */ export async function syncCommands(_client) {
    const body = commands.map((command)=>command.data.toJSON());
    const route = env.DEV_GUILD_ID ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID) : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
    const scope = env.DEV_GUILD_ID ? 'guild' : 'global';
    const rest = new REST().setToken(env.DISCORD_TOKEN);
    const remote = await rest.get(route);
    const plan = planSync(body, remote);
    const forced = env.FORCE_COMMAND_SYNC;
    if (plan.deploy || forced) {
        await rest.put(route, {
            body
        });
        logger.info({
            scope,
            count: body.length,
            forced,
            ...plan
        }, 'slash commands re-registered');
    }
    return {
        ...plan,
        scope,
        registered: body.length
    };
}
