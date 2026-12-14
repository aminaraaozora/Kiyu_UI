# PLAN.md — build phases, deliverables, QA

Spec: `text.txt` (MASTER BUILD SPECIFICATION v2). Bot name: **Kiyu UI**. Currency: **kcoin**.

## Phase status

| Phase | Scope | Status |
|---|---|---|
| P0 | Repo scaffold, env schema, logging, Mongo connection, loader, locale files | ✅ done |
| P1 | Components V2 helpers, theme, emoji resolver, sanitizers, splitter, cards | ✅ done |
| P2 | Economy + gambling (atomic balances, slots, coinflip, blackjack, drops, give confirm) | ✅ done |
| P3 | Leveling (XP, rank card, rewards, multipliers, admin) | ✅ done |
| P4 | Moderation (cases, hierarchy, mod-log, all commands) | ✅ done |
| P5 | AI (Gemini wrapper, router guards, quotas, conversations, breaker, commands) | ✅ done |
| P6 | Emoji pipeline, command deploy, i18n polish, tests, docs | ✅ done |

## Deliverables

- [x] TypeScript source under `src/` with slash-command modules grouped by category
- [x] `locales/vi.json` + `locales/en.json` (227 keys each)
- [x] Mongo models/repositories (Member, GuildConfig, ModCase, PendingBet, Budget, Conversation, Drop, EmojiAsset)
- [x] Components V2 card system (`src/ui/cv2.ts`, `src/ui/cards.ts`)
- [x] Emoji pipeline (`scripts/sync-emojis.ts`, `scripts/emoji/*`, `assets/emojis/*`)
- [x] Command deploy script (`scripts/deploy-commands.ts`)
- [x] Unit + scope tests (`tests/**`)
- [x] `README.md`, `RESEARCH.md`, `PLAN.md`, `.env.example`

## Local verification (executed)

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | ✅ 0 errors |
| Build | `npx tsc -p tsconfig.json` | ✅ emits `dist/src/index.js` |
| Lint | `npx eslint .` | ✅ 0 problems |
| Tests | `npx vitest run` | ✅ 59 passing across 9 files |
| Emoji render | `npx tsx scripts/sync-emojis.ts --dry-run` | ✅ 90 PNGs + manifest |
| PNG validity | structural check (signature/CRC/IDAT size) | ✅ 90/90 valid |
| Startup guard | `node dist/src/index.js` without secrets | ✅ clear "Missing required environment variables" fatal, exit 1 |
| Plain-text sends | grep for string args to send/reply/edit | ✅ none |
| Classic embeds | scope test | ✅ none |
| Forbidden commands | scope test | ✅ none |
| Slash-only | scope test | ✅ all commands use `SlashCommandBuilder` |

## Manual QA script (spec §23.4)

These steps need a live Discord test guild, a bot token, Mongo, and a Gemini key, so they are **not
executed in this environment**. Run them after deployment and tick each box.

1. [ ] Boot with valid env → ready log; commands deploy to `DEV_GUILD_ID`.
2. [ ] `/balance` → CV2 card, custom kcoin emoji, 0 kcoin. `/daily` twice → second shows cooldown with relative time.
3. [ ] `/give` to a second account → tax shown, balances correct; give to self → clean error.
4. [ ] `/coinflip 10 heads` x5 → results vary, exact balance math, cooldown enforced.
5. [ ] `/slots all` with balance > maxBet → bet capped at maxBet; animation edits render.
6. [ ] `/blackjack 100` → hit/stand/double work; second account clicking gets "not your game"; idle 90s → auto-stand; restart mid-round → PendingBet refunded on boot.
7. [ ] Chat normally → XP accrues after cooldown; `/level` progress correct; level-up card appears; reward role granted.
8. [ ] `/warn` → case #1 in modlog; `/warnings` lists it; `/timeout 10m` enforced; hierarchy rejection is clean.
9. [ ] `/config ai channel #ai-chat` → chat there without ping → AI replies in Vietnamese; ping in #general → replies; reply to bot → continues conversation.
10. [ ] Send a 2000-char message → length guard, no API call (check logs).
11. [ ] Spam 5 messages fast → cooldown notices, at most one generation in flight.
12. [ ] Set `user_daily=3` → 4th request blocked; `/ai stats` shows 3/3.
13. [ ] Set `AI_GLOBAL_DAILY_TOKEN_BUDGET` tiny → global block works; alert posted at 80%.
14. [ ] Webhook posts in AI channel → bot stays silent.
15. [ ] `/ai reset` → next answer has no prior context.
16. [ ] Drop spawns → two users click → exactly one credited.
17. [ ] `/config locale en` → all cards switch to English.
18. [ ] Kill the Gemini key → friendly error card, breaker opens, no crash.
19. [ ] Fresh server with no custom emojis → cards show application emojis; delete one app emoji → unicode fallback; `emojis:sync --force` restores.
20. [ ] `/shop`, `/pet`, `/hunt` do not exist.

## Known limitations

- Emoji artwork is procedurally generated rather than fetched from Twemoji/OpenMoji (documented in README and RESEARCH.md).
- Manual QA requires external credentials and a live guild; all local gates are green.
- No web dashboard by design.
