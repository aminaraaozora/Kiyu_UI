# Kiyu UI

A Discord bot built from **KORCHIBOT — MASTER BUILD SPECIFICATION v2** (see `text.txt`), renamed to
**Kiyu UI** by the product owner. Currency stays **kcoin**.

Kiyu UI combines three product shapes:

- **Noctaly-style leveling and moderation** — rank cards, role rewards, multipliers, numbered cases, mod-log.
- **OwO-style gambling-only economy** — kcoin earned from `/daily` and drops, spent on slots, coinflip, blackjack. No shop, pets, or lootboxes.
- **BoltBot-style AI** — Gemini conversations by mention, AI channel, or replying to the bot.

Command replies are **Components V2** cards; the AI chat answers in plain text like a normal member.
There is **no web dashboard**, and every command runs from slash or from the guild prefix (`k` by default).

---

## Feature overview

| Area | What ships |
|---|---|
| Leveling | XP per message with cooldown/ignore lists, quadratic curve, role rewards, per-role multipliers (capped 3x), `/level` progress card (merged `/rank`), `/levels leaderboard`, `/levels admin add/remove/set/reset` |
| Moderation | `/warn`, `/warnings`, `/delwarn`, `/kick`, `/ban`, `/unban`, `/timeout`, `/untimeout`, `/purge`, `/lock`, `/unlock`, `/slowmode`, `/case`, mod-log cards, DM notices, hierarchy checks |
| Economy | `/balance`, `/daily` (streak), `/give` (tax + confirmation), `/leaderboard`, `/profile`, kcoin drops in active chat |
| Gambling | `/slots` (3 reels, animated GIF), `/coinflip` (spinning-coin GIF), `/blackjack` (buttons, 3:2 naturals, 90s idle timeout, restart refunds) |
| AI | Gemini 3.8 Flash by default (free tier), per-server model switch via `/ai model` (3.8 / 3.6 / 3.5 Flash-Lite / 3.1 Flash-Lite / Gemini 4 Hydrogen, plus any custom id), per-user/per-guild/global quotas, cooldown, inflight guard, conversation memory with TTL, circuit breaker, `/ai enable`, `/ai channel`, `/ai persona`, `/ai budget`, `/ai reset`, `/ai stats` |
| Config | `/config view`, `/config locale`, `/config ai …`, `/config leveling …`, `/config economy …`, `/config logs modlog`, `/setup` |
| Utility | `/help` (module select menu), `/info` (uptime, stats, system, changelog), `/background` (16:9 card art), `/ping`, `/stats`, `/uptime`, `/serverinfo`, `/userinfo`, `/avatar` |
| Giveaways | `/giveaway create` (prize, duration, winners, channel), entry button with join/leave toggle, live entry count, `/giveaway end`, `/giveaway reroll`, `/giveaway list`; timers resume after a restart |
| i18n | Vietnamese + English, per-guild locale, all copy in `locales/*.json` |
| Emoji | 99 application emojis (52-card deck + Fluent 3D UI icons + Twemoji slot symbols + avatar-engraved coin face), unicode fallback |

---

## Tech stack

- Node.js **20+**, TypeScript (ESM, `NodeNext`)
- **discord.js v14** (Components V2 builders)
- **MongoDB + Mongoose**
- **Zod** environment validation, **dotenv**
- **@google/genai** (Gemini)
- **pino** logging, **vitest** tests

---

## Repository layout

```
src/
  index.ts              boot: env → Mongo → load commands/events → login
  client.ts             KiyuClient (commands, cooldowns, dedupe)
  config/               env schema, defaults, limits
  core/                 loader, i18n, logger, cooldowns, dedupe, metrics, emoji boot
  db/                   connection, models, repositories
  events/               ready, messageCreate, interactionCreate, guildCreate, error
  services/             economy, gambling, leveling, moderation, drops, ai, emoji
  ui/                   Components V2 cards, theme, emoji resolver, sanitizers, splitter
  commands/             economy | leveling | moderation | utility | ai | config
locales/                vi.json, en.json
scripts/
  deploy-commands.ts    register slash commands
  sync-emojis.ts        render + upload application emojis
  emoji/                renderer and asset manifest
  slots/                builds the animated spin reel GIF
  coinflip/             builds the cracked coin faces and toss GIF
assets/emojis/          generated PNGs + manifest.json + generated.json
assets/slots/           spin.gif used by /slots
assets/coin/            avatar.png, heads.png, tails.png, toss.gif
tests/                  unit + scope-gate tests
```

---

## Setup

### 1. Requirements

- Node.js 20 or newer
- A MongoDB database (local or Atlas)
- A Discord application with a bot user
- A Gemini API key (Google AI Studio) if AI is enabled

### 2. Install

```bash
npm install
cp .env.example .env
```

### 3. Discord application

1. Create an application at <https://discord.com/developers/applications>.
2. **Bot** → copy the token into `DISCORD_TOKEN`.
3. **General Information** → copy the Application ID into `DISCORD_CLIENT_ID`.
4. Enable **Privileged Gateway Intents**: `SERVER MEMBERS` and `MESSAGE CONTENT`.
5. Invite the bot with scopes `bot` and `applications.commands`. Required permissions:
   Manage Channels, Manage Roles, Kick Members, Ban Members, Moderate Members, Manage Messages,
   Send Messages, Embed Links (for media galleries), Read Message History.

Intents used by the code: `Guilds`, `GuildMembers`, `GuildMessages`, `MessageContent`.

### Deploying without node_modules

`dist/bundle/` is a self-contained esbuild bundle (bot + scripts + every dependency, ~5 MB) and is
committed. A server therefore needs **no install step at all** — useful on 1 GB panels where
`node_modules` (78 MB) plus snapshots do not fit:

```bash
git pull origin main
node index.js         # root shim: uses dist/bundle/index.mjs, else dist/src/index.js
```

Hosting panels (Pterodactyl / Wispbyte) need exactly these settings:

| Field | Value |
| --- | --- |
| Repository | `https://github.com/aminaraaozora/Kiyu_UI.git` |
| Branch | `main` |
| Startup command | `node index.js` |
| Deploy steps | `git pull origin main` and nothing else |

Delete the panel's default `npm ci` / `npm install` / `npm run build` steps: the compiled bundle is
committed, so a deploy is a checkout plus a restart.

When the container has no `.git` yet (fresh server, or the folder was cleaned) the pull fails with
`fatal: not a git repository`. Repair it once, then keep using `git pull origin main`:

```bash
git init -q && git remote add origin https://github.com/aminaraaozora/Kiyu_UI.git 2>/dev/null; \
  git fetch --depth 1 origin main && git reset --hard FETCH_HEAD && git branch -M main
```

The scripts are bundled too: `node dist/bundle/deploy-commands.mjs`, `node dist/bundle/sync-emojis.mjs`.

Fallback when a bundle ever misbehaves: `npm ci --omit=dev` and run `node dist/src/index.js`
(the plain swc build, also committed). Rebuild after changing `src/` with `npm run bundle`
(bundle) and `npm run build` (swc), then commit `dist/`.

### 4. Environment

```dotenv
DISCORD_TOKEN=
DISCORD_CLIENT_ID=
DEV_GUILD_ID=            # optional: instant guild-scoped command deploy
BOT_OWNER_ID=            # optional: this user always passes permission checks

MONGODB_URI=mongodb://127.0.0.1:27017/kiyui

GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash   # free-tier default; /ai model overrides per server
AI_ENABLED=true
AI_GLOBAL_DAILY_TOKEN_BUDGET=1000000

NODE_ENV=development
LOG_LEVEL=info
DEFAULT_LOCALE=vi
LOG_AI_CONTENT=false
```

`src/config/env.ts` validates everything with Zod and fails fast with a readable message. On OpenHands
Cloud, add `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `MONGODB_URI`, and `GEMINI_API_KEY` as secrets; they
are injected as environment variables at runtime.

### 5. Register commands

```bash
npm run deploy:commands                    # honours DEV_GUILD_ID
npm run deploy:commands -- --force         # re-push every command, ignore the diff
npm run deploy:commands -- --clear         # wipe the scope, then push everything
node dist/bundle/deploy-commands.mjs --global   # force global
node dist/bundle/deploy-commands.mjs --clear    # wipe the scope first
```

The bot also re-registers commands on boot whenever Discord is missing one or still has a
removed one, so a new slash command shows up after a restart without a manual deploy
(`commandsSynced: true` in the ready log).

`BOT_OWNER_ID` is a Discord user id that bypasses every runtime permission check (`src/core/permissions.ts`),
so the bot owner can run admin/mod commands without Discord permissions. It does not change which commands
Discord shows in the picker — that still follows each command's `default_member_permissions`, so grant the
owner a role with the needed permission or enable the command under Server Settings → Integrations.

With `DEV_GUILD_ID` set, commands deploy to that guild instantly. Without it they deploy globally
(propagation can take up to an hour).

### 6. Emoji pipeline

Every emoji is grown to touch its 128×128 canvas before upload (`scripts/emoji/fit.ts`), because
Discord draws inline emoji at a fixed size: transparent padding is lost space.

UI icons use Microsoft **Fluent Emoji (3D)** artwork vendored under `assets/emojis/fluent/`
(MIT, see the LICENSE next to it) instead of Twemoji, which reads as plain Unicode at chat size.
Gambling art stays procedural or Twemoji: the slot symbols, the 52-card deck and the engraved
coin face.

Artwork changes ship automatically: the bot compares `EMOJI_ART_VERSION` (`src/ui/theme.ts`) with
the version stored per emoji and re-runs the sync script at boot when they differ. Set
`EMOJI_AUTOSYNC=0` to disable that and refresh by hand.

The slot reel animation uses an animated `spin` emoji (128×128, 16 frames) rasterised from the
vendored Twemoji SVGs:

```bash
npm run slots:assets               # writes assets/slots/spin.gif
```

```bash
node dist/bundle/sync-emojis.mjs --check   # list emojis that drift from assets/
node dist/bundle/sync-emojis.mjs           # upload missing ones and re-upload changed art
npm run emojis:sync -- --dry-run           # render PNGs + manifest, no upload
npm run emojis:list                # print the manifest (and registered app emojis if a token is set)
npm run emojis:sync                # upload missing emojis, persist IDs, write generated.json
npm run emojis:sync -- --force     # delete + re-upload every emoji
npm run slots:gif                  # rebuild assets/slots/spin.gif from the slot emojis
npm run coin:assets                # rebuild coin faces + toss.gif from assets/coin/avatar.png
```

Artwork is generated procedurally (`scripts/emoji/render.ts`) as 128×128 PNGs, except the eight slot
symbols and nine giveaway icons (`gift`, `confetti`, `party_face`, `clover`, `balloon`, `ticket`,
`fingers_crossed`, `sparkles`, `crown` — vendored Twemoji, CC-BY 4.0,
`assets/emojis/vendor/twemoji/CREDIT.md`) and the two coin faces (`assets/coin/heads.png` engraved from
`assets/coin/avatar.png`, `tails.png` blank).
No network fetch is required at build or boot time. The script uploads them as **application emojis**, so the bot needs
zero server emoji slots. If an emoji is missing or deleted, `emo()` degrades to its unicode fallback
without throwing. `assets/emojis/generated.json` is read at boot; `assets/emojis/manifest.json` is the
human-readable catalogue.

Commit the generated PNGs and manifests so deployments are reproducible.

### 7. Run

```bash
npm run dev      # tsx watch
npm run build    # swc → dist/ (~150 MB RAM); dist/ is committed
npm start        # node dist/index.js
```

---

## Commands

Economy and gambling:

- `/balance [user]`, `/daily`, `/give user amount`, `/leaderboard [page]`, `/profile [user]`
- `/slots bet`, `/coinflip bet side`, `/blackjack bet`

Leveling:

- `/level [user]`, `/levels leaderboard [page]`, `/levels admin add|remove|set|reset user amount`

Moderation:

- `/warn`, `/warnings [page]`, `/delwarn case_id`
- `/kick`, `/ban`, `/unban`, `/timeout`, `/untimeout`, `/purge`
- `/lock`, `/unlock`, `/slowmode`, `/case case_id`, `/modlog channel`

AI:

- `/ai enable`, `/ai channel`, `/ai persona`, `/ai model`, `/ai budget`, `/ai reset`, `/ai stats`

Bot admin (the owner list lives in Mongo per guild):

- `/add-admin user`, `/remove-admin user` — only `BOT_OWNER_ID` can run these
- `/list-admins` — server managers and appointed admins
- Appointed admins pass the same runtime gate as staff, so they can use `/ban`, `/config`,
  `/giveaway`, `/add-kcoin`, … without a Discord role.

Configuration and utility:

- `/say text [channel]` — staff post through the bot
- `/stick text|remove` — sticky message that follows the channel bottom
- `/setprefix prefix` — message prefix, default `k`
- `/config view|locale|ai|leveling|economy|logs`, `/setup`
- `/help`, `/info`, `/ping`, `/stats`, `/uptime`, `/serverinfo`, `/userinfo`, `/avatar`

Giveaways:

- `/giveaway create prize duration [winners] [channel]`, `/giveaway end id`, `/giveaway reroll id`, `/giveaway list`
- The entry button toggles: click to join, click again to leave. Winners are drawn with the crypto RNG
  and ping only the winners (`allowedMentions.users`). Running giveaways are stored in Mongo and their
  timers are rebuilt at boot.

### Prefix commands

Every slash command also runs from a message with the guild prefix (default `k`):

```
k balance
k slots 100
k give @user 50
k config view
k help
```


#### Canvas cards for `/level` and `/profile`

Each command answers with a single image and nothing else: no embed, no text card, no cards stacked
behind it. The two cards are different shapes on purpose: `/level` is a wide 1024x512 card,
`/profile` is a square 600x600 card.

Both share the same arrangement: `Level N` top-left, `#rank` top-right, a rounded-square avatar with a
white frame, the display name and `@handle`, a rainbow XP bar with the `xp` chip and the numbers inside
it, a label and next-role hint under the bar, icon rows with values in a right column, and a row of
custom emoji. Both cards park the count pill (`💬 1.284.509`) in the bottom-left corner, clear of every
other element and truncated at a fixed width so a long count can never run into text. `/level` titles the
card with the member's **server nickname** (`guildMember.displayName`, so "Tích cực 5k/1 ngày" shows
as-is); `/profile` uses the **account** name and stacks its emoji 3x3. The server icon sits in a
free corner of the card with its name, rather than as a small badge squeezed in front of the name.

Cards are built for latency: the emoji row is read from `assets/emojis/generated` instead of the
Discord CDN, avatars and guild icons are cached for ten minutes with in-flight de-duplication, the
independent fetches in `/level` and `/profile` run through one `Promise.all`, and the renderer warms
its fonts at boot.

Feedback comes before pixels: `k rank` / `k profile` post their header line (`> **Đang xem thẻ cấp độ • [**
name **]** **•** `LV 12``) as soon as the stats are in, then edit that same message to attach the card,
so the drawing and the upload happen behind an answer the member already sees.

`/level` and `/profile` always return a looping GIF whose rainbow bar travels (`renderRankAnimation`,
24 frames, 80 ms each — a 1.9 second sweep, 15 degrees of hue per step so the colours glide instead of
stepping). The gradient is a full saturated spectrum with 48 stops. Half of the 256 colour GIF palette is a fixed
hue ramp (`rainbowRamp`), so the bar cannot be starved of colours by the background, and the bar pixels
are ordered-dithered with a 4x4 Bayer matrix before the palette is applied. Those two together are what
stop the rainbow from breaking into blocks; the remaining 128 colours keep photo backgrounds smooth. The card body is painted once, and every frame after the first carries only the bar's own rectangle
(`src/ui/gifWriter.ts`), so the encoder touches a 790x48 strip instead of a 524k-pixel canvas. That keeps
a 24 frame card at about 200 ms and 360 KB, which also makes the upload quick. It falls back to a PNG
when the animation misses a four second budget or would exceed 7.5 MB, which Discord refuses to upload.

`/bio text:<...>` (aliases `ab`, `abt`, `me`) stores one line per member and `/profile` prints it under
a `Tiểu sử` heading, wrapped to two lines.

Without member art the card draws a faceted low-poly wash (`src/ui/lowPoly.ts`) in the command accent,
so it still looks like the reference instead of a flat gradient.

The cards use **Silkscreen** (OFL, vendored in `assets/fonts/`) for the Minecraft look, with Be Vietnam
Pro behind it in the font stack so Vietnamese diacritics still render.

Art comes from `/background file:<attachment>` (or `url:`), which crops the image to the target card
ratio and stores it per user **per card** in Mongo (`CardBackground`): `level` and `profile` keep
separate images because their ratios differ. `card:` picks the slot (default both) and `reset:true`
clears it. When the source ratio is more than 12% away from the card ratio the reply adds a warning,
since the crop will cut part of the image.

Emoji on the card are **images**, not glyphs: `src/ui/emojiImages.ts` pulls each application emoji as
a PNG from the Discord CDN and caches it, so the badge row renders on hosts whose Skia build has no
emoji font.

Text is passed through `plain()` (`src/ui/plainText.ts`) first: Discord markup such as
`<:crown:123>` and `@everyone` would otherwise be drawn literally on the canvas. **Unicode emoji are
kept** and painted in colour — the font stack ends in the vendored Twemoji COLR face
(`assets/fonts/Twemoji.Mozilla.ttf`, CC-BY 4.0), so `Tích cực 5k/1 ngày 🎉` and emoji in a bio or role
name render as artwork instead of tofu.

Role names are drawn **verbatim** (`verbatim()` in `src/ui/plainText.ts`): separators, Vietnamese
diacritics and unicode emoji survive untouched, and a custom emoji inside a role name is downloaded
and painted inline (`src/ui/richText.ts`), exactly as Discord shows it.

The ten card emoji are configurable per guild with `/emoji` (aliases `em`, `ej`, `slt`):

```
/emoji                                  list the ten slots
/emoji slot:3 value:☃️                  any unicode emoji
/emoji slot:1 value:<:kcoin:123456>     any custom emoji
/emoji reset                            back to the default set
```

On boot the bot sets up **ten custom emojis** itself (`src/core/emojiStarter.ts`): `kcoin`, `star`,
`gem`, `crown`, `cherry`, `seven`, `spade`, `heart`, `diamond`, `club` are uploaded as application
emojis when missing, recorded in Mongo and cached, so the card row and `emo()` work on a fresh
install with no manual upload. `/level` shows all ten, `/profile` shows them 3x3.

Level-ups announce with a banner image (`renderLevelUpBanner`): the old level, an arrow, the new level
in hexagons, `Level up!` and the member avatar, next to the mention text.

The module is imported lazily, so a host without it still boots: `renderRankAttachment()` logs a
warning and the command falls back to the Components V2 text card. `index.js` installs the missing
module on boot (`npm install @napi-rs/canvas --no-save`) and never blocks the start if that fails.

Commands are re-registered on boot whenever the local definition differs from Discord's copy —
including a new option on an existing command — see `planSync` in `src/core/commandSync.ts`.

#### `/info` and the changelog

`/info` is a plain embed (the only command that does not use a Components V2 card) so the footer can
carry the GitHub avatar as a small icon. Times use Discord timestamps (`<t:…:R>`), so every reader
sees them in their own language and they keep counting up.

The footer avatar is the `author` emoji, rendered small inline: `assets/emojis/author.png` is a
snapshot of the GitHub avatar. Refresh it after changing the avatar:

```bash
npm run avatar:refresh                                   # re-downloads and converts to PNG
npm run emojis:sync -- --force author                    # re-uploads just that emoji
```

The "Cập nhật gần nhất" list comes from the checkout itself, not from the bundle: `/info` runs
`git log` through `src/services/changelogService.ts` and caches the result for a minute, so a push
shows up on the next restart or within 60s — no rebuild needed. When git is unavailable (a host that
shipped only the bundle) it falls back to the generated snapshot:

```bash
npm run gen:changelog     # reads the last 15 commits into src/generated/changelog.ts
```

`build`, `bundle` and `dev` still run it, which keeps the fallback fresh. The Vietnamese note comes
from `scripts/changelog-notes.json` (keyed by short hash) or, failing that, a `VI: …` line in the
commit body; otherwise the cleaned commit subject is used.

#### Aliases

Every command ships at least two short aliases so a message can stay short (`kbj 100` instead of
`kblackjack 100`). Aliases are registered next to the command name, so `/help` prints them too.

| Command | Aliases |
|---|---|
| `add-admin` | `aa` `ada` |
| `list-admins` | `la` `lad` |
| `remove-admin` | `ra` `rma` |
| `ai` | `a` `ask` |
| `config` | `cfg` `conf` |
| `setprefix` | `sp` `pre` |
| `setup` | `su` `stp` |
| `add-kcoin` | `ak` `add` |
| `balance` | `b` `bal` `kc2` |
| `blackjack` | `bj` `blk` |
| `coinflip` | `cf` `flip` |
| `daily` | `d` `day` |
| `economy` | `eco` `econ` |
| `give` | `g` `pay` |
| `leaderboard` | `lb` `top` |
| `profile` | `pr` `pf` |
| `slots` | `s` `slot` |
| `level` | `r` `rank` `lvl` |
| `levels` | `lv` `lvs` |
| `ban` | `bn` `bam` |
| `case` | `cs` `cse` |
| `delwarn` | `dw` `rmw` |
| `kick` | `kc` `kk` |
| `lock` | `lk` `lc` |
| `modlog` | `ml` `log` |
| `purge` | `pg` `clr` |
| `slowmode` | `sm` `slow` |
| `timeout` | `to` `tm` |
| `unban` | `ub` `unb` |
| `unlock` | `ul` `unl` |
| `untimeout` | `ut` `unt` |
| `warn` | `w` `wr` |
| `warnings` | `ws` `wn` |
| `avatar` | `av` `pfp` |
| `background` | `bg` `wall` |
| `bio` | `ab` `abt` `me` |
| `emoji` | `em` `ej` `slt` |
| `giveaway` | `gw` `gv` |
| `help` | `h` `cmd` |
| `info` | `i` `inf` |
| `ping` | `p` `pong` |
| `say` | `sy` `echo` |
| `serverinfo` | `si` `sv` |
| `stats` | `st` `sts` |
| `stick` | `sk` `pin` |
| `uptime` | `up` `upt` |
| `userinfo` | `ui` `who` |

A test keeps aliases short (≤4 chars), lowercase, unique, and free of collisions with command
names, and fails any command that ships fewer than two, so adding one cannot silently shadow another
command.

The prefix is stored per guild (`GuildConfig.prefix`) and changed with `/setprefix`; `/config view`
shows it. Matching ignores case and leading spaces, so `K balance` works. A message that uses another
prefix (`!balance`) gets a one-line hint with the real prefix instead of silence, and so does a bare
`k`. Those hints and every prefix error (bad arguments, cooldowns, failed commands) delete themselves
after 10 seconds so a channel does not fill up with red cards.

Message content requires the **MESSAGE CONTENT** privileged intent in the Discord developer portal;
without it the bot stays online but sees empty messages, and the first such message logs a warning.
Positional arguments map onto the command options, `@user`/`#channel`/`@role` mentions
are resolved, quoted text stays together (`k say "xin chào"`), and the same permission
gate (`can()`) and cooldowns apply.

Out-of-scope gameplay (`/shop`, `/pet`, `/hunt`, `/buy`, `/inventory`, …) does not exist and is blocked
by the scope-gate test.

### Common configuration

```
/config ai channel #ai-chat
/config ai limits user_daily:30 guild_daily:200 cooldown:8
/config ai persona You are the friendly helper of this server.
/config leveling xp min:15 max:25
/config leveling reward add level:5 role:@Active
/config leveling multiplier add role:@Booster multiplier:1.5
/config economy limits min:10 max:100000
/config economy drops state:on chance:2 min_amount:50 max_amount:200
/config logs modlog #mod-log
/config locale en
```

---

## AI cost guidance

- `AI_GLOBAL_DAILY_TOKEN_BUDGET` is a hard process-wide ceiling. The AI stops calling Gemini when the
  budget is exhausted and shows a friendly quota card.
- Guild admins can lower per-user and per-guild request caps; environment ceilings always win.
- `maxInputChars` (1500), `maxOutputTokens` (1024), `historyTurns` (20), and a per-user cooldown bound
  worst-case spend.
- An output circuit breaker opens after repeated failures so a broken key cannot cause a request storm.
- Set `AI_ENABLED=false` to disable AI without removing the key. `LOG_AI_CONTENT=false` keeps prompts
  and completions out of logs.

---

## Safety model

- **No DMs, no bot loops**: `messageCreate` ignores bots, webhooks, and non-guild messages, and uses a
  bounded dedupe cache for gateway replays.
- **Mentions are defused**: every card sets `allowedMentions: { parse: [] }`; user text is sanitized
  before being echoed; mass mentions are stripped from model output.
- **Moderation defense in depth**: Discord default permissions hide commands, and every action also
  checks actor/bot role hierarchy and permissions server-side.
- **Money paths are atomic**: balances use Mongo `findOneAndUpdate` with `$inc` and balance guards;
  pending bets and give confirmations are stored, swept on boot, and refunded exactly once.
- **No classic embeds**: all UI is Components V2 (`IsComponentsV2` flag on every send/reply/edit).
- **Secrets never logged**: pino redacts tokens and API keys.

---

## Testing

```bash
npm run typecheck
npm run lint
npm test
```

The suite covers the XP curve, bet parsing, duration parsing, coinflip/slots/blackjack math and RTP
bands, card/sanitizer/splitter behavior, emoji rendering, AI prompt construction, metrics, and a scope
gate that enumerates registered command names and fails on forbidden gameplay commands.

Manual QA against a live guild is described in `PLAN.md`.

---

## Adaptations from the spec

- Bot name is **Kiyu UI** instead of KorchiBOT (owner request); kcoin is unchanged.
- Emoji artwork is generated locally instead of fetched from Twemoji/OpenMoji. This removes a network
  dependency and licensing ambiguity while keeping the same application-emoji pipeline and fallbacks.
- Extra utility commands (`/profile`, `/stats`, `/uptime`, `/serverinfo`, `/userinfo`, `/avatar`,
  `/setup`) are additive; no forbidden gameplay module exists.

See `RESEARCH.md` for the Phase R audit trail and `PLAN.md` for build phases and QA status.
