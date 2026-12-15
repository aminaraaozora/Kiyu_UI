import dotenv from 'dotenv';
import { z } from 'zod';
import { DEFAULT_AI_MODEL } from './aiModels.js';

dotenv.config();

const boolFromString = z
  .string()
  .optional()
  .transform((v) => (v ?? '').toLowerCase() === 'true' || v === '1');

const LogLevelSchema = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
  z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
);

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: LogLevelSchema,
  LOG_AI_CONTENT: boolFromString,

  DISCORD_TOKEN: z.string().default(''),
  DISCORD_CLIENT_ID: z.string().default(''),
  DEV_GUILD_ID: z.string().optional(),
  /** Push the full command list on every boot instead of only when something changed. */
  FORCE_COMMAND_SYNC: boolFromString,
  BOT_OWNER_ID: z.string().optional(),

  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/kiyui'),

  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default(DEFAULT_AI_MODEL),
  AI_ENABLED: boolFromString,
  AI_GLOBAL_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(1_000_000),

  GITHUB_REPO: z.string().optional(),
  DEFAULT_LOCALE: z.enum(['vi', 'en']).default('vi'),
});

export type Env = z.infer<typeof EnvSchema>;

function parseEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}\nSee .env.example.`);
  }
  return parsed.data;
}

export const env: Env = parseEnv();

/** Fails fast with a human-readable message when a secret required for runtime is missing. */
export function assertRuntimeEnv(): void {
  const missing: string[] = [];
  if (!env.DISCORD_TOKEN) missing.push('DISCORD_TOKEN');
  if (!env.DISCORD_CLIENT_ID) missing.push('DISCORD_CLIENT_ID');
  if (env.AI_ENABLED && !env.GEMINI_API_KEY) missing.push('GEMINI_API_KEY (AI_ENABLED=true)');
  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}.\n` +
        'Set them as OpenHands Cloud secrets or in a local .env file (see .env.example).',
    );
  }
}
