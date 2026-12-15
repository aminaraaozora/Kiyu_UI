# AGENTS.md — repository memory

Kiyu UI: Discord bot (TypeScript, discord.js v14 Components V2, Mongoose, Gemini). Spec lives in
`text.txt`; `RESEARCH.md`, `PLAN.md`, `README.md` are deliverables.

## Commands

```bash
npm install
npx tsc --noEmit                 # typecheck (must stay at 0 errors)
npx eslint .                     # lint (must stay at 0 problems)
npx vitest run                   # 83 tests
npm run build                    # swc transpile → dist/index.js (no type check)
npx tsc --noEmit                 # type check (memory hungry; CI/local only)
node dist/sync-emojis.js --dry-run
node dist/sync-emojis.js --force   # uploads app emojis, needs token + Mongo
node dist/deploy-commands.js
```

Runtime needs `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `MONGODB_URI`; AI also needs `GEMINI_API_KEY`.
`assertRuntimeEnv()` fails fast with a readable message.

Local testing without Docker uses the mongodb-memory-server binary cache as a real server:

```bash
~/.cache/mongodb-binaries/mongod-x64-debian-8.3.16 --dbpath /tmp/kiyui-mongo --port 27017 &
```

`.env` is gitignored; keep `AI_ENABLED=false` there until `GEMINI_API_KEY` is filled. Without a token the
bot and `deploy-commands.ts` stop at `assertRuntimeEnv()`, so command loading can be checked with
`loadCommands('src/commands')` instead.

## Architecture notes

- `src/index.ts` → env guard → Mongo → load commands/events → login. Command/event modules are loaded
  by path from `dirname(import.meta.url)`, so compiled output must keep the same relative layout
  (`dist/commands`, `dist/events`).
- `src/client.ts` (`KiyuClient`) carries `commands`, `cooldowns`, `dedupe`.
- Every command module default-exports `{ data: SlashCommandBuilder, cooldownSeconds?, execute }` and
  ends with `satisfies Command`. The scope test parses `new SlashCommandBuilder().setName('…')`.
- All UI goes through `src/ui/cv2.ts`. `CardPayload.flags` is `MessageFlags.IsComponentsV2`;
  `ephemeralCard()` returns `EphemeralCardPayload` with `[IsComponentsV2, Ephemeral]`. Never send
  plain strings; `editReply` drops the ephemeral flag.
- Locales load from `process.cwd()/locales` first (so `dist/` runs work from the repo root), then from
  the module-relative path. Keep both `vi.json` and `en.json` in sync; missing keys fall back to `vi`.
- Config shape lives in `src/config/defaults.ts` (`GuildConfigShape`). Use exact field names:
  `leveling.cooldownSeconds`, `leveling.minMessageChars`, `leveling.roleMultipliers`,
  `leveling.ignoredChannelIds`, `leveling.ignoredRoleIds`.
- Emoji pipeline: artwork is generated procedurally (`scripts/emoji/render.ts`) except the eight slot
  symbols and the nine giveaway icons, which are vendored Twemoji PNGs (CC-BY 4.0,
  `assets/emojis/vendor/twemoji/`) referenced by
  `EmojiAssetSpec.file`; the sync script copies those bytes instead of rendering. Artwork is written to
  `assets/emojis/generated/*.png`, catalogued in `assets/emojis/manifest.json`, uploaded as
  application emojis, and persisted to Mongo + `assets/emojis/generated.json` (read at boot by
  `src/core/emojiBoot.ts`). `emo()` always falls back to unicode.
- Slot suspense: `/slots` resolves the outcome first, then shows a looping single-cell reel GIF
  (`assets/slots/spin.gif`, rebuilt with `npm run slots:gif`) and edits in the real result, so the
  animation never affects RNG. If the GIF is missing it falls back to three cosmetic frame edits
  (`spinFrames`/`symbolWindow`).
- Coinflip suspense: `/coinflip` shows the transparent `assets/coin/toss.gif` (built by
  `npm run coin:assets`) then edits in the result; the faces `coin_heads` (avatar face engraved from `assets/coin/avatar.png`) and `coin_tails`
  (blank) are vendored PNGs under `assets/coin/`, so re-upload them with
  `npm run emojis:sync -- --force` after a rebuild.
- Giveaways: `src/db/models/Giveaway.ts` (collection keyed by `giveawayId`, `messageId` nullable) plus
  `src/services/giveaway/giveawayService.ts` (create, toggle entry, end, reroll, list, resume). Timers
  are `setTimeout(...).unref()` per giveaway and are rebuilt in `src/events/ready.ts` via
  `resumeGiveaways(client)`; message edits are coalesced (1.2s) by `refreshMessage`. The entry button
  is `giveaway:enter:<giveawayId>` and is routed in `src/events/interactionCreate.ts`. Winner pings
  opt in through `CardOptions.mentions` (added to `src/ui/cv2.ts`); everything else stays `parse: []`.
  Commands defer ephemeral (`deferReply({ flags: MessageFlags.Ephemeral })`) and then `editReply` a
  `card()` payload, because the ephemeral flag cannot be re-sent on edit.
- Gemini models: `src/config/aiModels.ts` holds the free-tier catalog (`AI_MODELS`), `DEFAULT_AI_MODEL`
  (`gemini-3.8-flash`) and `resolveModel(guildModel, envModel)`. Retired `gemini-1.*`/`gemini-2.*` ids fall
  back to the default, so a stale `GEMINI_MODEL` never breaks replies. `ai.model` in the guild config is a
  nullable id set by `/ai model` (`default` clears it); the router resolves once and passes the id into
  `generate()` and the card footer.
- Permissions: commands gate themselves with `can(interaction, permission)` from `src/core/permissions.ts`,
  which always returns true for `BOT_OWNER_ID`. Never read `interaction.memberPermissions` directly in new
  commands — use `can()` so the owner override stays consistent.
- Metrics: `src/core/metrics.ts` counts commands/AI replies per UTC day for `/stats`.

## Conventions / gotchas

- ESM with `.js` import specifiers in `.ts` files (NodeNext).
- `noUncheckedIndexedAccess`, `noImplicitOverride`, strict mode. Override base members explicitly.
- Channel narrowing: threads have no `permissionOverwrites`; cast to `TextChannel` after
  `isTextBased() && !isDMBased() && !isThread()`.
- `interaction.member` may be an API payload; cast to `GuildMember` in helpers.
- Money paths must stay atomic (`$inc` + balance guard in `findOneAndUpdate`). Never read-modify-write
  a balance outside a transaction/repository helper.
- Card text goes through `plain()` (`src/ui/plainText.ts`): Discord markup is stripped, unicode emoji
  are kept and rendered by the Twemoji COLR font registered as `Kiyu Emoji`.
- Role names and bios use `verbatim()` instead: nothing is removed, and custom emoji markup inside
  them is drawn as an image by `src/ui/richText.ts`. Use `plain()` for free text, `verbatim()` for
  anything a member wrote and expects to see unchanged.
- Card emoji live in `GuildConfig.emojiSlots` (ten entries, `/emoji` command). A slot holds a custom
  emoji mention, a bundled artwork name, or a unicode glyph; `resolveSlots()` in
  `src/ui/emojiSlots.ts` turns them into `Badge`s. Empty config means the starter ten.
- Latency rules for card commands: never `await` avatar/background/emoji fetches one by one — put
  them in one `Promise.all`; emoji art is read from `assets/emojis/generated`, avatars are cached by
  `fetchAvatarBuffer`.
- Ten starter emojis are uploaded automatically on boot (`src/core/emojiStarter.ts`); `emo()` falls
  back to unicode only when an upload fails.
- Scope gate: no `EmbedBuilder`, no HTTP server/dashboard, no forbidden gameplay commands. Prefix
  commands are supported. Tests enforce the embed/dashboard gates.
- Command registration compares names **and** option signatures (`planSync` in `src/core/commandSync.ts`),
  so adding an option to an existing command re-registers it on boot; no manual deploy step.
- Build uses **swc** (`swc src scripts -d dist --strip-leading-paths`, config in `.swcrc`) so it stays
  under ~150 MB RSS — `tsc` needs ~600 MB and OOMs on hosting panels. `npm run typecheck` still runs
  `tsc --noEmit`; run it before committing. Emit is flat: `dist/index.js`, `dist/commands/...`.
- Commands and events load from `src/generated/registry.ts`, produced by `npm run gen:registry`
  (`build`, `bundle` and `dev` run it first). The registry is committed; `tests/core/registry.test.ts`
  fails if it drifts from the folders.
- **Every new command ships with at least two prefix aliases** (`aliases: [...]` in the same file):
  at most 4 characters, lowercase, unique across the registry, never equal to another command's name.
  `tests/core/aliases.test.ts` fails otherwise. Give the abbreviation and the readable word
  (`profile` -> `pr`, `pf`; `leaderboard` -> `lb`, `top`), so `k top` works right after the idea lands.
- `/level` and `/profile` always send the animated rainbow GIF; `renderRankAttachment` falls back to
  the static PNG only when the GIF exceeds Discord's upload ceiling.
- Prefix commands (`k balance`) reuse the slash handlers through `src/core/prefix.ts`:
  `parsePrefix` → `resolveOptions` → `PrefixInteraction` (a message-backed shim for
  deferReply/editReply/reply). New commands need no extra work to support the prefix.
- **`dist/bundle/`** is an esbuild bundle with all dependencies inlined (`npm run bundle`); it is what
  production runs, so a host needs no `node_modules`. `dist/src/` (swc) stays as the fallback build.
- **`dist/` is committed on purpose**: hosts with ~1 GB disks cannot afford devDependencies. After any
  `src/` or `scripts/` change run `npm run build` and include `dist/` in the commit; servers then only
  run `npm ci --omit=dev`. `npm start` no longer builds (no `prestart`). Keep the root `index.js` shim
  (imports `./dist/index.js`) and `"main": "index.js"` so panels that hunt for a root entry file find one.
