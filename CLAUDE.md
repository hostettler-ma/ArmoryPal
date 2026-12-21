# ArmoryPal

Mobile-first companion PWA for the Flesh and Blood TCG. Players coordinate card loans around their store's weekly Armory event: attendees list cards they need, other attendees pledge to bring them, and everyone viewing the event sees changes in real time.

## Environment
- The developer is on Windows using PowerShell in Zed. **Give PowerShell commands, not bash** (use `;` / `if ($?) { }`, not `&&`).
- Node 20+, Docker Desktop (needed for local Supabase).

## Stack (agreed)
- **Next.js 15 (App Router) + TypeScript**, Tailwind CSS, deployed on **Vercel** (free tier).
- **Supabase**: Postgres, Auth, Realtime, RLS (free tier). Local dev via `npx supabase` CLI.
- **Auth:** **Discord** OAuth, plus an email magic link. Each user has a display name and an optional GEM ID.
  - **Production is Discord-only for now:** the email form shows only when `NEXT_PUBLIC_ENABLE_EMAIL_LOGIN=true` (set in `.env.local`, unset on Vercel), until a custom SMTP provider is configured.
  - **Google** ("Continue with Google") shows only when `NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN=true`, so it stays hidden until the provider is configured (setup in `DEPLOY.md`; locally `[auth.external.google]` in `config.toml`, off by default). Identities with the same verified email are linked to one account automatically. All sign-in methods share the PKCE verifier cookie, so each one calls `discordLink.leaving()` before starting (it stops the background Discord-link preparation from overwriting it).
  - **Stray login codes:** the middleware forwards any `?code=` on a non-callback page to `/auth/callback` (a safety net for Supabase's Site URL fallback).
  - **Discord via the phone app:** the login page prepares a direct `discord.com/oauth2/authorize` link on load: the browser client's `signInWithOAuth({ skipBrowserRedirect })` stores the PKCE verifier, and the `resolveDiscordAuthorizeUrl` server action follows Supabase's redirect one hop (URL checks in `src/lib/discord-auth.ts`). A tap on a direct link lets phones open the Discord app; a redirect wouldn't. It falls back to the normal redirect when the link isn't ready or is older than 4 minutes, and always in the installed PWA (where the handoff would return to the browser instead).
  - **`prompt=none`** is sent on every Discord sign-in, so returning players skip Discord's Authorize screen.
  - **Came back in another browser:** the Discord app returns to the phone's default browser. If that browser lacks the code verifier, `/auth/callback` sends `/login?error=other_browser`, which asks the player to sign in once more there.
  - **Live site:** https://armorypal.com, without `www` (`SITE_URL` in `src/lib/site.ts`, also the `metadataBase`; Supabase project `hlfjqfwiotpvbjrslrnn`). `armorypal.vercel.app` redirects to it.
- **PWA:** Serwist (`@serwist/next`) + web manifest.
- **Dates:** `@date-fns/tz`. Schedules are store-local (IANA timezone on the store).
- **Tests:** Vitest. Unit tests for pure rules, plus integration tests for RPCs/RLS against local Supabase.
  - **End-to-end and security:** Playwright in `e2e/` (see `e2e/README.md`). It runs nightly, on PRs and weekly with AI exploration through `.github/workflows/`. New UI flows get a test in `e2e/functional/`, and new attack surfaces get one in `e2e/security/`.

## Key decisions
- **Card model = name + pitch.** Requests reference a single card (one row per unique name+pitch). Printing, foil, and set preferences go in the free-text note.
- **Card data** comes from [the-fab-cube/flesh-and-blood-cards](https://github.com/the-fab-cube/flesh-and-blood-cards) `json/english/card.json`.
  - **Pinned release:** `DATASET_TAG` in `scripts/import-cards.mts` (currently a commit on the upstream `usurp-the-shadow-throne` branch, draft PR #553, past v8.2.0). After a new set releases, bump it and re-run. Move it to a release tag once upstream publishes one.
  - **Import behavior:** the upsert is idempotent and keyed on `unique_id`. That ID is a nanoid-style string, not a UUID, so `cards.id` is `text`.
  - **Everything is imported, including tokens** (players borrow those often). Cards are never deleted because requests reference them.
  - **What's stored:** name, pitch (1–4 or null; 4 is Purple, e.g. Soul of Existence), color, types and image_url. `(name, pitch)` is unique (`nulls not distinct`).
  - **`set_ids`:** the set codes the card was printed in, ordered by `cardSetIds()` in `src/lib/cards.ts`:
    1. Regular sets, newest release first (dates from `set.json`).
    2. Undated regular sets (promos).
    3. **Armory Deck** and **Silver Age** decks at the back (`setInfo().isDeck`, matched by name prefix), newest first, undated last. Request rows show the 5 newest via `formatSetIds()`, and the pledge sheet shows all of them.
  - **License:** the dataset's README says "feel free to … use it for whatever projects you like". There's no formal license, so we credit it in the UI.
  - **After `db reset`:** the cards table is empty. Run the import again.
  - **Latest set:** the import also reads `set.json` and writes the one-row `catalog_meta` table: the dataset tag plus the **latest expansion**. That's the most recently released set with ≥ 160 distinct cards (`EXPANSION_MIN_CARDS`); the threshold keeps Armory decks, demo decks, Silver Age decks and mastery packs from counting. The UI shows "Includes cards up to <set>".
  - **Offline import:** `--dir <folder>` imports from local `card.json` and `set.json` files instead of downloading.
- **Card search** goes through the `search_cards(q, max_results)` RPC, using pg_trgm.
  - **Ranking:** card names are ranked exact match, then prefix, then substring, then typo matches (word_similarity ≥ 0.45, tie-broken by strict_word_similarity). LIKE wildcards are escaped.
  - **Limits:** `max_results` counts **distinct names**. Every pitch variant of each top name is returned together, in pitch order.
- **Card picker UX** (`src/components/card-autocomplete.tsx`): results show **one entry per name**, with dots for the colours it comes in. Picking a name with several colours then shows **toggle buttons** plus "All colors", so you can pick one or more colours (e.g. red + yellow + blue). `onSelect` receives `CardRow[]` in pitch order. Single-version cards (heroes, equipment, tokens, one-colour cards) are selected immediately. `groupCards()` in `src/lib/cards.ts` does the grouping.
  - In Phase 4, each selected colour becomes **its own request line**, with its own quantity and its own pledges and status. A request always references exactly one card.
- **Paste-list import** (the add-request sheet's "Paste list" tab):
  - **Parsing:** `parseCardList()` in `src/lib/card-import.ts` accepts `3 Name`, `3x Name`, `Name x3` or a bare name (= 1), with optional `(Blue)`, `[b]`, `- blue` or a bare trailing colour word (`Name blue`; if the full text is itself an exact card name, that card wins via `applyFullNameMatches()`). It ignores blanks, `#`/`//` comments and bullets.
  - **Lookup:** the `resolve_card_names(names[])` RPC matches on `card_name_key()` (lowercase, no punctuation) first, then a trigram typo match (≥ 0.5, indexed). It handles up to 200 names per call.
  - **Colour:** `chooseVariant()` defaults multi-colour cards to **Red**, or the lowest pitch if there's no red.
  - **Preview:** `buildImportPreview()` sums duplicates (capped at 20) and lists skipped lines with a reason.
  - **Writing:** the server action `previewCardImport()` writes nothing. Confirming sends **one** `add_requests` call, so there's one notification.
- **Stores can have multiple weekly schedules** (`store_schedules`). Each schedule produces one `events` row per week, created lazily. Admins (`profiles.is_admin`) create stores and schedules.
- **Events become read-only after `ends_at`** (end of the event day in the store's timezone). Every write RPC rejects them via `assert_event_open`, and the UI hides actions and live updates.
- **History** (`/stores/[id]/history`) lists past events newest first, 20 per page, with went and covered counts. Ended event pages link back to it.
- **Copying requests forward:** `copy_open_requests(from_event, to_event)` copies the caller's still-needed requests into this week's event.
  - **From where:** last week's ended event of the **same weekly slot**, only. The caller must be attending this week's event.
  - **What:** only the **remaining** quantity (requested minus pledged). Copies merge with existing requests for the same card.
  - **Idempotent:** each copy records `copied_from_id`, so running it twice doesn't copy twice. It sends one `new_requests` notification.
  - **Banner:** the TS mirror `copySummary()` in `src/lib/rollover.ts` and `getCopyCandidate()` in `src/lib/event-data.ts` drive it. "Not now" is remembered per device in localStorage.
- **Which event is current** is decided by SQL `public.event_occurrence(weekday, start_time, tz, now)`: the next `weekday` in store-local time, counting today until local midnight. Its TS mirror is `currentEventFor()` in `src/lib/events.ts`. **Change both together.** `tests/db/events.test.ts` checks that they agree across DST changes, offsets and year boundaries.
- **Events are created lazily** by the `current_events_for_stores(store_ids)` RPC, which is idempotent and called on page views. Users can't insert events. Server code uses `getCurrentEvents()` in `src/lib/event-data.ts`.
  - **`slot_date` is the weekly slot's identity** (migration `*_event_management.sql`). Lazy creation dedupes on `(schedule_id, slot_date)`, never `event_date`, so a moved event (different `event_date`/`starts_at`) can't get a duplicate. A slot's current event is the earliest not-ended one within ±7 days of `event_occurrence`; if this week's was moved earlier and is over, next week's is created.
  - **One-off events** have `schedule_id` and `slot_date` null (check constraint). They're listed by `current_events_for_stores` when they start within 14 days. The copy banner and `copy_open_requests` skip them.
  - **`events.label`** is stored on the event (filled from the schedule by the `events_fill_defaults` trigger). Display `event.label`, not the schedule's.
  - **`moved_from`** is the start time before the first move ("Moved from …"); moving back clears it.
- **Attendance** goes only through the `attend_event` / `leave_event` RPCs (and ArmoryBot's `bot_attend` / `bot_leave`), which reject ended events via the internal `assert_event_open`. The table has no write policies. Attendee lists are visible to all signed-in users.
  - **Discord guests** (`discord_attendees`, `*_discord_guests.sql`): ArmoryBot's Going button works without an ArmoryPal account. Guests show in the post and on the Going tab ("via Discord", merged by `created_at` in `buildPeopleList()`), and going counts include them, but they can't request or pledge. Signing in with that Discord account claims their spots as attendances (`claim_my_discord_spots()` in `/auth/callback`). Details in `docs/armorybot.md`. **Count both tables** anywhere you show how many are going.
- **FKs to schedules and stores from events are `on delete restrict`.** Schedules get deactivated, never deleted.
- **Requests and pledges** (migration `*_requests_pledges.sql`) are written only through RPCs:
  - **RPCs:** `add_requests(event, items jsonb, note)`, `update_request`, `cancel_request`, `pledge(request, qty)` and `unpledge`.
  - **Error codes:** the RPCs raise short codes as the message (`not_attending`, `own_request`, `exceeds_remaining`, `below_pledged`, `event_ended`, …). `ruleMessage()` in `src/lib/rules.ts` maps them to UI text, so add new codes in both places.
  - **Quantities:** 1–20 (`MAX_QUANTITY`). Notes are at most 200 chars.
  - **One active request per user, card and event.** `add_requests` adds to an existing request (capped at 20) and is all-or-nothing.
  - **Pledges:** one row per pledger per request. `pledge()` *replaces* the caller's quantity, and locks the request row (`FOR UPDATE`) so concurrent pledges can't exceed the quantity.
  - **Cancelling a request** deletes its pledges. Requests are cancelled (`status`), never deleted.
  - **Leaving an event** (`leave_event`) deletes all of the leaver's pledges for that event, so those cards are needed again. See the Leaving and Notifications notes above for what else it does.
  - **Coverage** (open / partial / covered) is computed in TS (`coverage()`, `buildRequestViews()` in `src/lib/request-view.ts`), not stored.
- **Event page** (`/events/[id]?tab=going|requests|checklist`). Tabs appear in that order, and **Going is the default**. Going lists attendees in join order with their request counts (`buildPeopleList()`), followed by people who left but kept requests ("Not going"). The Requests tab orders others' unfilled requests, then mine unfilled, then others' filled, then mine filled (`listGroup()` in `request-view.ts`). "My checklist" shows cards I'm bringing above cards I need. The page is server-rendered, with client "sheets" in `src/components/event/*`. Server actions in `src/app/actions/requests.ts` are thin RPC wrappers that revalidate the page.
- **Home** (`/`) opens with `<NextArmoryCard>`: the soonest not-ended event I'm attending at **any** store (`getNextAttendingEvent()` in `src/lib/event-data.ts`), its going count, and the cards I pledged to bring (`summarizeBringing()` in `request-view.ts`). It live-refreshes on that event's topic. "My stores" follows below.
- **ArmoryBot** is a Discord bot. Design and phase status are in `docs/armorybot.md`; migrations are `*_user_id_variants.sql` and `*_armorybot.sql`.
  - **No always-on process.** Two Supabase Edge Functions (Phases 2–3):
    - `discord-interactions` is Discord's interactions endpoint, Ed25519-verified.
    - `discord-worker` drains the outbox, and posts, edits, deletes and DMs through Discord REST.
    - Pure shared code goes in `supabase/functions/_shared/`.
    - Secrets (`DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, the worker secret) live in Supabase function secrets / Vault, **never** in Vercel or the Next.js app.
    - Every message is sent with `allowed_mentions: { parse: [] }`.
  - **Interactions endpoint** (`supabase/functions/discord-interactions/index.ts`, `verify_jwt = false` in `config.toml`):
    - **Request flow:**
      1. Verify the signature (`_shared/verify.ts`, WebCrypto Ed25519, 5-minute replay window), else 401.
      2. `handleInteraction()` (`_shared/interactions.ts`) runs, pure apart from an injected `rpc`.
      3. If it isn't done within 2.2 s, the endpoint answers with a deferred response (`deferredResponseFor()`) and finishes via `EdgeRuntime.waitUntil`, PATCHing `@original`.
    - **Commands:** `/armory link-store | settings | unlink | status` (`_shared/commands.ts`; Manage Server by default, servers only). Register them with `scripts/register-discord-commands.mts`.
    - **Buttons:** custom_id `ap:<action>:<event uuid>` (`_shared/custom-id.ts`, strictly parsed). Actions are `going`, `leave` (shows the keep/cancel prompt), `leave-cancel`, `leave-keep` and `requests`. The post shows only Going (green) and Not going (red), with Open in ArmoryPal on a second row; `requests` is still handled for older posts.
    - **Replies:** every reply is ephemeral. `discord_not_linked` becomes the "Connect Discord" reply with a link to `/me#connected-accounts`.
    - **Player text in messages** goes through `escapeMarkdown()` (`_shared/text.ts`).
    - **Database access:** the functions call PostgREST through `_shared/db.ts` (plain fetch, secret key from `SUPABASE_SECRET_KEYS`, falling back to `SUPABASE_SERVICE_ROLE_KEY`). `_shared` has **no imports outside itself** and uses `.ts` extensions in relative imports (Deno needs them).
    - **Tooling:** Vitest runs `supabase/functions/_shared/**/*.test.ts`. The root tsconfig (ES2020, `allowImportingTsExtensions`) and ESLint check `_shared` but exclude the Deno entrypoints `supabase/functions/discord-*`.
  - **Worker** (`supabase/functions/discord-worker/index.ts`, `verify_jwt = false`; auth is `Authorization: Bearer <DISCORD_WORKER_SECRET>`, compared in constant time and failing closed). `runWorker()` (`_shared/worker.ts`) loops for up to 45 s:
    1. Posts what `bot_due_posts` claims (post time = `discord_post_at(event_date − days_before, post_time, store tz)`).
    2. Applies the rows from `bot_claim_outbox`: re-render each target from `bot_post_targets` and PATCH it, skipping it if `render_hash` is unchanged; `delete_posts` DELETEs the messages.
    3. Waits for debounced rows due within 5 s, or stops.
    - **Bookkeeping RPCs** (service_role only, `*_discord_worker.sql`): `bot_record_post`, `bot_release_post`, `bot_record_render(…, finalize)`, `bot_post_gone`, `bot_mark_broken`, `bot_next_outbox_in`, `queue_discord_reconcile`.
    - **Waking it:** `kick_discord_worker(throttle)` posts to the Vault secrets `discord_worker_url` / `discord_worker_secret` via pg_net. pg_cron jobs `discord-worker` (every minute) and `discord-reconcile` (every 10 minutes). The `discord_outbox_kick` trigger kicks it after inserts, throttled via `discord_worker_state`. **No Vault secrets, no calls**, so CI and fresh local stacks never contact Discord.
    - **The kick is fail-safe:** it strips whitespace from the Vault values and catches every pg_net error (logged as a warning). It runs inside players' writes, so a bad bot setting must never break attending or requesting. Keep it that way.
    - **Pause:** `update public.discord_worker_state set paused_until = 'infinity'` (null resumes). While paused, `kick_discord_worker`, `bot_claim_outbox` and an unscoped `bot_due_posts` do nothing.
    - **Tests and the live worker:** DB tests call `pauseDiscordWorker()` / `resumeDiscordWorker()` (`tests/db/helpers.ts`; the pause expires after 5 minutes on its own) and `bot_due_posts(…, p_guild_id)` / `bot_claim_outbox(…, p_ignore_pause)`, so a developer's running local worker never touches test rows and tests never claim real posts. Vault tests set real secrets aside with `vault.update_secret(id, null, new_name)` inside a rolled-back transaction.
    - **Discord REST:** `_shared/discord-rest.ts` handles buckets from `X-RateLimit-*`, 429 `retry_after` and the global limit, and `classify()` maps errors to ok / gone / broken / rate / retry / fail.
    - **DMs** (`*_discord_dms.sql`):
      - **Batching:** `bot_claim_dm_batches` hands out one batch per player once their oldest queued DM is 2 minutes old. The batch includes all of that player's pending DMs, so one DM covers them.
      - **Checks at send time:** it first drops rows that must not go out: Discord disconnected or changed (`discord_disconnected`), DMs turned off (`turned_off`), banned, `undeliverable` (24 h pause), `event_over` (deleted, cancelled or ended), or `gave_up` after `dm_max_attempts()` = 5.
      - **Sending:** the worker opens the DM channel (`POST /users/@me/channels`) and sends `batchDms()` (`_shared/dm.ts`): grouped by event, same actor and kind merged into one line, link buttons to each Requests tab plus Notification settings, at most 2000 characters.
      - **Outcomes:** `bot_complete_dm_batch` (sent; clears `discord_dm_status`), `bot_dm_undeliverable` (50007 / 50278: dropped, never retried, `discord_dm_status` set), `bot_retry_dm_batch` (429, 40003 "opening DMs too fast" and outages retry later; anything else is dropped with `discord_<code>`).
      - **No kick for DMs:** the per-minute cron run is enough, since they wait 2 minutes anyway.
    - **The post:** `renderEventPost()` (`_shared/render-event.ts`, snapshot-tested) is pure, `fitLines()` / `fitEmbed()` keep it within Discord's limits, and the buttons are disabled when the event is cancelled, ended or unlinked.
    - **Format labels** live in `_shared/formats.ts` (re-exported by `src/lib/formats.ts`). `src/lib` may import pure `_shared` modules; `_shared` never imports from `src`.
    - **Secrets:** local function secrets are in `supabase/functions/.env` (template `.env.example`), production ones in `supabase/functions/.env.production`. Both are git-ignored. Setup is in `DEPLOY.md` §11 and `docs/armorybot.md` §10.
  - **Identity:** a player's Discord ID is `auth.identities.provider_id` (provider `discord`; `(provider_id, provider)` is unique).
    - `user_for_discord(id)` / `discord_id_for_user(user)` are the only lookups. There's no linking table.
    - Every player-facing bot RPC starts with `bot_resolve(discord_id)`, which raises `discord_not_linked`, `banned` or `profile_incomplete`.
  - **User-ID variants:** bot RPCs run as `service_role`, where `auth.uid()` is null, so the shared logic takes the user explicitly:
    - `is_user_banned`, `display_name_of`, `can_user_manage_store`, `assert_event_open_for`, `release_pledges`, `cancel_request_internal(request, reason, actor)`, `attend_event_as`, `leave_event_as(event, user, cancel_requests, reason, notify_owners)`, and `ensure_current_events(store_ids)` (lazy creation without the sign-in check).
    - All of them are internal (service_role only).
    - The public RPCs (`is_banned`, `assert_event_open`, `attend_event`, `leave_event`, `remove_from_event`, `current_events_for_stores`, …) are thin wrappers, with behaviour unchanged.
    - **Put new rules in the `_as` / `_for` variant**, so the app and the bot can't drift.
  - **Tables** (RLS on, service_role only; players can read only their own `discord_dm_status` row):
    - `discord_guild_stores`: guild, store, channel, `days_before` (0–6), store-local `post_time`, `broken_at`. Many-to-many; a server links each store once.
    - `discord_event_posts`: guild, event, channel, message, `render_hash`, `finalized_at`, `gone_at`. **No FK to events**, so message IDs outlive a deleted one-off.
    - `discord_outbox`: kinds `refresh`, `cancelled`, `moved`, `delete_posts` (domain `public.discord_outbox_kind`).
      - **Filled by:** statement-level triggers on `attendances`, `requests`, `pledges`, `format_polls` and `format_votes`, plus row triggers on `events` and `stores`. They queue rows via `queue_discord_sync()`, **only for events with a live post**.
      - **Coalescing:** pending rows are coalesced per (kind, event) by a partial unique index.
      - **Deleting an event** queues `delete_posts`, carrying the message list (`queue_discord_delete()`).
    - `discord_dm_queue`: per-player DM rows, written by **`notify()`** (its in-app insert is unchanged) when the kind is a DM kind and the player has Discord linked, opted in and isn't paused. `send_after` is +2 minutes, for batching.
    - `discord_dm_status`: Discord refused a DM (50007 privacy or blocked, 50278 no shared server). DMs pause for 24 h. Shown on `/settings/notifications`.
    - **Pruning:** the `prune-discord-queues` pg_cron job deletes processed rows older than 7 days, daily.
  - **`bot_*` RPCs** are security definer, with `execute` for service_role only:
    - `bot_search_stores`.
    - `bot_link_store(…, has_manage_guild)`: anyone with Manage Server (no ArmoryPal account needed), else a store manager with Discord linked, else `not_store_owner` (`bot_assert_can_configure`, `*_bot_server_managers.sql`; a suspended account is always refused). Server managers often aren't the store's owner on ArmoryPal.
    - `bot_update_settings(…, has_manage_guild)`: same check; raises `invalid_days_before`, `store_required`, `store_not_linked`.
    - `bot_unlink_store(…, has_manage_guild)`: manager **or** Manage Server (taken from the signed interaction).
    - `bot_status`, `bot_attend` (returns `member` or `guest`), `bot_leave`, `bot_guest_leave`, `bot_event_requests`, `bot_render_event`.
    - `bot_claim_outbox` (`for update skip locked`, 2-minute claim), `bot_complete_outbox`, `bot_fail_outbox` (retries stay claimed until `next_attempt_at`; gives up after 8 attempts).
    - **New bot error codes** go in `ruleMessage()` **and** the bot's message map (`_shared/messages.ts`, Phase 2).
  - **Connected accounts** (`/me`): `<ConnectedAccounts>` lists sign-in methods (`connectedAccounts()` in `src/lib/connected-accounts.ts`), with Connect / Disconnect for Discord via `linkIdentity` / `unlinkIdentity`.
    - **Manual linking** must be on: `enable_manual_linking` in `config.toml`, dashboard setting in `DEPLOY.md`.
    - **Connect** sends `prompt=none` and returns through `/auth/callback?next=/me`.
    - **Disconnect** is offered only when another identity remains.
    - **Link errors** (`identity_already_exists`, `manual_linking_disabled`, `single_identity_not_deletable`) come back as `?error_code=` on the callback, which forwards known ones (`LINK_ERRORS`) to `next` as `?link_error=`.
  - **Setup guide** (`src/app/(public)/discord-bot/page.tsx`, public via `PUBLIC_PATHS`): starts with what ArmoryPal, an Armory and ArmoryBot are, and an example post rendered by the bot's own `renderEventPost()` (`EXAMPLE_POST` and `discordInline()` in `src/lib/discord-preview.ts`, drawn by `<DiscordPostPreview>`), so the picture never drifts from the real post. Then step-by-step setup for server admins and store owners, linked from the menu ("ArmoryBot for Discord"), the Manage my store → Store info tab and the bot's empty `/armory status` reply. The invite button comes from `armoryBotInviteUrl(NEXT_PUBLIC_DISCORD_CLIENT_ID)` (`src/lib/armorybot.ts`, with the permissions and the link defaults); without the env var the page offers the contact email. Update the page when commands or defaults change.
  - **Tests:** `tests/db/discord.test.ts`, `e2e/security/discord-bot.spec.ts` and `e2e/functional/connected-accounts.spec.ts`.
    - They seed Discord identities straight into `auth.identities` with the `postgres` client (`linkDiscord()` in `tests/db/helpers.ts`, `linkDiscordIdentity()` in `e2e/support/identities.ts`; local DB only).
- **Rules are enforced in the database**: writes with rules go through `security definer` RPCs that lock the request row (`FOR UPDATE`), and RLS blocks direct writes. The same rules are mirrored as pure functions in `src/lib/rules.ts` for UI feedback, and **both are tested**.
  - Only attendees of a non-past event can add requests or pledges.
  - You can't pledge on your own request.
  - 1 ≤ pledge quantity ≤ remaining (plus your existing pledge). One pledge row per user per request, and its quantity is editable.
  - A request's quantity can't be lowered below what's already pledged.
  - Leaving an event asks whether to cancel your requests and pledges. Affected users get in-app `notifications`.
- **Realtime** uses **Broadcast from the database**, not `postgres_changes`. `postgres_changes` can't filter DELETE events by `event_id`, and un-pledging, leaving and cancelling all delete rows.
  - **Event topic:** statement-level triggers on `attendances`, `requests` and `pledges` call `realtime.send(…, 'change', 'event:<id>', private)`. That's one message per event per SQL statement, carrying just `{table, op}`.
  - **User topic:** a trigger on `notifications` sends `'notification'` to `user:<id>`.
  - **Who can listen:** RLS on `realtime.messages` lets any signed-in user receive `event:*`, but only the owner receives `user:<id>`.
  - **Client:** `<RealtimeRefresh topic event>` (`src/components/realtime-refresh.tsx`) calls `router.refresh()`, debounced. Broadcast is at-most-once, so it also refreshes after a reconnect and on `visibilitychange`.
- **Notifications** (`notifications` table) are in-app. `new_requests` / `card_needed_again` can also go out as ArmoryBot Discord DMs (see ArmoryBot below).
  - **Writing:** only SQL functions write them, via the internal `notify()`. Payloads are rendered by `formatNotification()` in `src/lib/notifications.ts`. Kinds:
    - `pledge_released`: someone un-pledged or left.
    - `request_cancelled`: the requester cancelled, or left with "cancel my requests".
    - `new_requests`: **one** per `add_requests` (or `copy_open_requests`) call, sent to the event's **audience** (`event_audience(event, exclude[])`: everyone attending it **or** with its store in My stores, minus banned players), except the requester. Payload is `{actor, card, items, copies}`. The inbox links it to the Requests tab.
    - `card_needed_again`: **one** per release (`unpledge`, leaving, admin removal or ban), sent to the event's audience except the releaser and the requesters (who get `pledge_released`). Built by `announce_needed_again()`. Payload is `{actor, reason, card, items, copies}`. The inbox links it to the Requests tab.
    - `requests_filled`: sent when a pledge covers the requester's *last* unfilled request on the event. It fires on that transition only. `pledge()` locks all of the requester's requests on the event in id order so concurrent pledges can't miss or duplicate it, and `leave_event` uses the same lock order.
    - `event_cancelled`: a store cancelled an event, sent to its audience. Payload is `{store, label, when, note?}`.
    - `removed_from_event`: an admin took you off an event (`admin_remove_attendee`). Payload is `{note?}` (the admin's reason).
  - **Adding a kind:** in a new migration, drop and re-add the check on the `public.notification_kind` domain (`*_schema_cleanup.sql`; both tables use it), and add it to `NOTIFICATION_KINDS` in `src/lib/notifications.ts`. Admin log actions work the same way via the `public.admin_action` domain.
  - **Pruning:** the `prune-notifications` pg_cron job runs `prune_notifications()` daily at 04:00 UTC. It deletes read notifications after 90 days and any notification after a year.
  - **Preferences** live in `notification_preferences` (user, kind, **channel**, enabled), with primary key `(user_id, kind, channel)`. The channel domain `public.notification_channel` is `app` | `discord`.
    - **`app`:** a missing row means on. `notify()` skips disabled kinds, so they're never stored.
    - **`discord`:** a missing row means **off** (DMs are opt-in). Only `new_requests` / `card_needed_again` allow it (check constraint, `DISCORD_DM_KINDS`).
    - `isNotificationEnabled(kind, channel, rows)` in `src/lib/notifications.ts` mirrors the defaults. Upserts use `onConflict: 'user_id,kind,channel'`.
    - The settings page is `/settings/notifications`, linked from the inbox and `/me`.
  - **Reading:** users read only their own. `/notifications` marks them read (`mark_notifications_read()`), and the bell (`NotificationBell`) shows the unread count live.
- **Leaving an event:** `leave_event(event, cancel_requests)` always releases your pledges and notifies the requesters. Cancelling your requests is optional (the UI checkbox is on by default) and notifies their pledgers. Kept requests show a "Not going" badge.
- **Store owners** (migrations `*_store_owners.sql`, `*_event_management.sql`, `*_attendee_left.sql`, `*_format_polls.sql`; UI under `/manage`):
  - **Becoming one:** a player taps "I run this store" (`request_store_ownership`), and an admin approves or rejects it at `/admin/owners` (`admin_decide_ownership_request`, logged, `ownership_decided` notification). Admins remove owners on the admin store page. A ban deletes the player's ownerships (trigger on `bans`).
  - **Checks:** `can_manage_store(store)` = admin or owner. Every owner RPC calls the internal `assert_can_manage` (`not_store_owner`); owners never write tables directly. Pages use `requireStoreManager(storeId)` (404) and `getOwnedStoreIds()` from `src/lib/auth.ts`.
  - **Owner RPCs:** `owner_update_event_links` (GEM link on fabtcg.com **or** GEM code, ticket link; https only), `owner_move_event` (within ±6 days of the slot, not in the past; one-offs ≤ 90 days ahead), `owner_create_event` (one-off), `owner_rename_event` (one event's label; a slot rename only relabels events still carrying the slot's old name), `owner_add_schedule` / `owner_update_schedule` / `owner_set_schedule_active`, `owner_upcoming_events(store, weeks ≤ 8)` (pre-creates future weeks), `owner_update_store_info` (notes + the store's default `ticket_url`). Link and move rules are mirrored in `src/lib/event-manage.ts`.
  - **Moving the weekly slot** (`owner_update_schedule`): every open event's `slot_date` shifts by the same number of days (to the new weekday's occurrence), and events not moved by hand also take the new date and time. Moves keep attendance, requests and pledges and send `event_moved` to the audience.
  - **Cancelling** (`owner_cancel_event(event, note?)`, migration `*_cancel_delete_events.sql`): sets `events.cancelled_at` and an optional `cancel_note` (≤ 140 chars, `MAX_CANCEL_NOTE`, `parseCancelNote()`). The event stays listed, marked cancelled (`<CancelledNotice>` / `<CancelledBadge>`), and is read-only: `assert_event_open` raises `event_cancelled`. Sends `event_cancelled` to the audience. There's no un-cancel.
  - **Deleting** (`owner_delete_event`): open events only (past ones stay in history), cancelled or not, and **silent**. One-offs are deleted outright. A weekly event is emptied (attendance, requests, pledges, poll, notifications) and kept as a hidden marker (`events.deleted_at`) so lazy creation doesn't recreate the slot; `current_events_for_stores` hands the slot to next week's event instead. Markers are hidden by the events RLS policy, `assert_event_open` (`event_not_found`) and `owner_upcoming_events`; filter `deleted_at is null` in any new security-definer query on `events`.
  - **`attendee_left`** goes to the store's owners when a player leaves (`leave_event`, not admin removal). It's in settings only for owners (`ownersOnly` in `NOTIFICATION_KINDS`).
- **Format polls** (`format_polls`, `format_votes`; codes `draft`, `cc`, `silver_age`, `csp` in `FORMATS`, `src/lib/formats.ts`, mirroring `is_format()`):
  - One poll per event, 2–4 options. One-time polls come from `owner_open_poll` (notifies the audience with `format_poll_opened`). Weekly polls come from `store_schedules.weekly_format_poll`: the `events_weekly_poll` trigger adds one to every new event of the slot, **silently** (players see "Vote on the format" on the event card instead). Those polls have `format_polls.weekly = true`; turning weekly polls off deletes the slot's open weekly polls that have no votes yet (one-time polls and voted ones stay).
  - `vote_format` / `clear_format_vote`: one vote per player, changeable. The voter must be in `event_audience` (`not_in_audience`). Voting closes when `closed_at` is set or the event starts (`poll_closed`).
  - `owner_confirm_format` sets `events.format`, closes the poll and sends `format_confirmed` (only when the format changes). It works without a poll too. `owner_delete_poll` only works while nobody has voted.
  - Results: `pollResults()`; loader `getEventPoll()` in `src/lib/event-data.ts`. Polls and votes broadcast on the event topic.
- **Moderation** (migration `*_admin_moderation.sql`, admin UI under `/admin`): every action goes through an admin RPC that checks `is_admin()` (`not_admin`) and writes a row to `admin_actions` (shown at `/admin/log`).
  - **Remove from event:** `admin_remove_attendee(event, user, reason?)` (Going tab "Remove"). It uses the internal `remove_from_event(event, user)`, which does what `leave_event` does for any user: release their pledges, cancel their requests (notifications carry `reason: 'removed'`) and drop the attendance. The player gets a `removed_from_event` notification. They can re-join.
  - **Bans:** `admin_ban(user, reason)` / `admin_unban`, stored in `bans`, a separate table so reasons aren't world-readable (admins read all, users read their own). A ban removes the player from every open event and cancels their open kept requests. You can't ban yourself (`cannot_ban_self`) or an admin (`cannot_ban_admin`; revoke admin first).
  - **Ban enforcement:** `assert_event_open` raises `banned` (so every event write RPC is covered), and the `profiles`, `user_stores` and `notification_preferences` write policies add `not public.is_banned()`. `requireProfile()` sends banned players to `/suspended`. Keep both in place when adding writes.
  - **Deleting stores:** `admin_delete_store` **archives** a store with any event (`stores.archived_at`, schedules deactivated, hidden from `search_stores` and Home, history kept, `admin_restore_store` undoes it) and hard-deletes a store that never had an event. It returns `'archived'` or `'deleted'`.
  - **Players list:** `admin_list_players(q)` returns email and provider from `auth.users`, for admins only.
  - **Error codes** live in `ruleMessage()`. `parseReason()` / `deleteStoreOutcome()` in `src/lib/moderation.ts` mirror the SQL checks.

- **PWA:** the service worker `src/app/sw.ts` is built by `@serwist/next` into `public/sw.js`. That file is git-ignored, and the worker is disabled in dev.
  - **Caching:** **only static assets** (`/_next/static`, images, fonts) are cached. Pages, RSC payloads, server actions and Supabase calls are **NetworkOnly**, because they're per-user and live. Offline navigations show `/~offline`. Don't add page caching.
  - **Manifest and icons:** `src/app/manifest.ts`. Icons are generated with `next/og` from `src/lib/app-icon.tsx` (`/icons/*.png`, `/icon`, `/apple-icon`). They, the link-preview images (`/opengraph-image`, `/twitter-image`) and `/~offline` are public (middleware matcher and `PUBLIC_PATHS`).
  - **Install hint:** `<InstallHint>` on Home, using `beforeinstallprompt` on Android and Share instructions on iOS.
- **Landing page** (`/about`, `src/app/(landing)/about/page.tsx`): explains ArmoryPal and ArmoryBot to newcomers. Approved design: `docs/landing-mockup.html`; its copy is used word for word.
  - **At `/` for signed-out visitors:** `src/lib/supabase/middleware.ts` rewrites a signed-out GET/HEAD of exactly `/` that isn't a server action (`showsLanding()` in `src/lib/landing.ts`) to `/about`, copying the session cookies onto the rewrite. The `?code=` forward runs first. Signed in, `/` is Home. `/about` still works for everyone (menu: "About ArmoryPal"), with `/` as its canonical URL.
  - **Sections:** hero, the sync demo, How to borrow cards (pictures drawn with `PitchDot`, `CoverageChip` and `.card`), the dark ArmoryBot band (`.band`), For stores, Questions (native `<details>`), a final button and `<FanNotice />`. The example store, players and events are made up. The ArmoryBot intro deliberately names no default posting day. "Sign in with Discord or Google" follows `NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN`; "Add ArmoryBot to Discord" opens `armoryBotInviteUrl()` in a new tab, or `/discord-bot` without the env var.
  - **Sync demo** (`<SyncDemo>`, `src/components/landing/sync-demo.tsx`): one example event as the ArmoryBot post (`demoPost()` → `renderEventPost()`, drawn by `<DiscordPostPreview onButton>`) and as the app's event page, driven by one state. The data, a fixed `now` and the pure `demoReduce` / `demoPeople` / `demoPost` / `demoCaption` sit next to `EXAMPLE_DATA` in `src/lib/discord-preview.ts`, unit-tested. No network calls. Without `onButton`, `DiscordPostPreview`'s buttons are pictures (`/discord-bot`).
  - **Link previews:** Open Graph and Twitter metadata in the root layout; the 1200×630 image (`src/app/opengraph-image.tsx`, `twitter-image.tsx`, drawn by `src/lib/og-image.tsx` from the app icon) is skipped by the middleware matcher so Discord can fetch it signed out.
  - **Signed-out store search doesn't exist:** "Find your store" goes through login. `anon` has no database access on purpose.
- **Getting-started guide:** the steps live in `GUIDE_STEPS` (`src/lib/guide.ts`), the single source for both the pop-up carousel (`<GettingStartedGuide>`) and the `/guide` page ("Getting started" in the menu). Home shows `<FirstRunGuide>` while `profiles.guide_seen_at` is null. Skipping or finishing calls `markGuideSeen()`. The column was backfilled for existing accounts, so only accounts created after that see the pop-up.
- **Deploying:** see `DEPLOY.md`. The scripts accept `--env .env.production.local` and print their `Target:` URL. Vercel needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus the optional public `NEXT_PUBLIC_DISCORD_CLIENT_ID` (ArmoryBot's invite button); the secret key never goes to Vercel.
- **Grants are explicit** (`*_explicit_api_grants.sql`). Production doesn't auto-grant API roles access to new tables or functions, so **every new table or RPC needs its own `grant` in its migration**: `select` (plus the exact writes) for `authenticated`, `execute` for RPCs, and `all` for `service_role`. `anon` gets nothing. To reproduce production locally, revoke all from `anon`/`authenticated`/`service_role`/`public` on `public` tables and functions, re-run that migration, then run `npm run test:db`.
- **Security baseline:** every public table has RLS. `next.config.ts` sets X-Frame-Options, nosniff, Referrer-Policy and Permissions-Policy on every response (no CSP yet). No security-definer function is executable by `anon`; check this after adding functions. Internal helpers revoke `execute` from `authenticated` too.

## Data model (summary)
`profiles`, `stores`, `store_schedules`, `user_stores`, `store_owners`, `store_owner_requests`, `events`, `cards`, `attendances`, `requests`, `pledges`, `format_polls`, `format_votes`, `notifications`, `notification_preferences`, `bans`, `admin_actions`, plus ArmoryBot's `discord_attendees`, `discord_guild_stores`, `discord_event_posts`, `discord_outbox`, `discord_dm_queue` and `discord_dm_status`. Coverage (pledged / remaining / open|partial|covered) is computed in TypeScript, not stored. Migrations live in `supabase/migrations/`, seed data in `supabase/seed.sql`.
- **Composite FKs keep denormalized columns honest:** `pledges (request_id, event_id)` → `requests (id, event_id)`, and `events (schedule_id, store_id)` → `store_schedules (id, store_id)` (one-offs have a null `schedule_id`, so they aren't checked).

## Out of scope (for now)
Trading/pricing, deck building, payments, chat. (ArmoryBot's Discord DMs are the push channel; web push isn't planned.)

## Build phases
0. Skeleton: Next.js, Tailwind, Vitest, local Supabase, magic link + Discord login, onboarding
1. Stores: search, store page, admin CRUD, seed
2. Cards: import script, `search_cards` RPC (pg_trgm), autocomplete
3. Events & attendance: `currentEventFor()` (tested for timezones and DST), attend/leave
4. Requests & pledges: RPCs, RLS, `rules.ts`, tests, UI sheets
5. Realtime, leave flow, notifications inbox
6. Rollover & history: read-only past events, copy open requests
7. PWA + deploy (Supabase cloud, Discord OAuth app, Vercel)
8. ArmoryBot (Discord bot; phases in `docs/armorybot.md`):
   1. Groundwork + connected accounts ✅
   2. Interactions endpoint ✅
   3. Posts and sync ✅
   4. DMs ✅

## Commands (PowerShell)
```powershell
npm install
npx supabase start          # local Postgres/Auth/Realtime; Studio http://127.0.0.1:54323, Mailpit (magic-link emails) http://127.0.0.1:54324
npx supabase status         # shows local URL + publishable/secret keys for .env.local (see .env.example)
npx supabase migration up --local   # apply new migrations, keeping local users/data
npx supabase db reset       # wipe and re-apply migrations + seed (deletes local accounts!)
npm run db:types            # regenerate src/lib/supabase/database.types.ts after a migration
npm run dev                 # http://localhost:3000
npm test                    # unit tests (Vitest, src/**/*.test.ts)
npm run typecheck; npm run lint
npm run test:db             # RLS/RPC integration tests against local Supabase (tests/db/**)
npm run test:e2e            # Playwright: builds + starts the app, phone/desktop/security (local Supabase only)
npm run audit:check         # dependency audit with the accepted-advisory allowlist
npm run db:seed-dev         # local test players Alice/Bob/Carol + a current event with requests and pledges (after import-cards); Carol owns Uncommons
npx tsx scripts/make-admin.mts you@example.com [--revoke] [--env .env.production.local]
npx tsx scripts/import-cards.mts [--env .env.production.local]
npx tsx scripts/register-discord-commands.mts [--env supabase/functions/.env.production] [--guild <server id>]   # ArmoryBot slash commands
npx supabase functions serve --env-file supabase/functions/.env   # ArmoryBot locally: both functions (plus a tunnel and local Vault secrets; docs/armorybot.md §10)
npm run build; npm start    # production build incl. service worker (stop `npm run dev` first: both use .next)
```

- Node scripts in `scripts/` use the `.mts` extension (the package isn't `"type": "module"`, and the scripts use top-level await). They read `.env.local` through dotenv.
- `supabase/seed.sql` holds the **real New York area stores** running a weekly FaB Armory, with their slots (America/New_York). Addresses are left empty until verified.
- **Local testing as several players:** `npm run db:seed-dev` creates Alice, Bob and Carol (`src/lib/dev-users.ts`). In `next dev` against a local Supabase only (`devLoginEnabled()`), the login page shows a **Dev sign-in** box to sign in as each one in one tap (`devSignIn` in `src/app/actions/dev.ts`, which 404s anywhere else). Use a second browser or a private window for a second player. Local Discord login also works while `npx supabase start` is running.
- DB tests: `tests/db/helpers.ts` provides `createTestUser({ isAdmin })`, which returns a client signed in as that user, and `deleteTestUsers()` for cleanup. Add a DB test for every new RLS policy or RPC rule.

Gotcha: in Windows PowerShell 5.1, `Out-File -Encoding utf8` writes a BOM. Don't use it to write `.env*` files. Use `[IO.File]::WriteAllText` or the Write tool instead.

## Code layout
- `src/lib/supabase/{client,server,middleware,env}.ts`: Supabase clients (`@supabase/ssr`). Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus the server-only `SUPABASE_SECRET_KEY`.
- `src/middleware.ts`: refreshes the session and redirects signed-out users to `/login`.
- `src/lib/auth.ts`: `requireProfile()` for pages (redirects to `/login` or `/welcome`) and `safeNext()` to guard `?next=`.
- `src/lib/auth.ts` also has `requireAdmin()` (returns a 404 for non-admins) and `isUuid()`. Check route params with `isUuid()` before querying.
- `src/app/actions/*`: server actions. `src/components/*`: shared components (`admin/` holds admin-only forms).
- **Signed-in pages live in the `src/app/(app)/` route group**, whose layout calls `requireProfile()` (cached per request with React `cache()`) and renders the app bar. URLs are unchanged. **Public pages for newcomers:** `/discord-bot` lives in `src/app/(public)/`, whose layout shows the full `<AppBar>` when signed in (`getOptionalProfile()`, which returns null instead of redirecting) and `<PublicAppBar>` otherwise (same bar: a signed-out menu with About, ArmoryBot and Sign in, plus a Sign in chip). They don't render their own wordmark. The landing page (`/about`) has its own `src/app/(landing)/` group (see Landing page).
- **Page widths:** the root layout has no wrapper. `<PageColumn>` (`src/components/page-column.tsx`: `max-w-lg`, safe-area padding) is used by the `(app)` and `(public)` layouts and by the `(column)` group (`login`, `welcome`, `~offline`, `privacy`, `terms`, `suspended`; no cookies, so `/~offline` stays static). The `(landing)` layout has no column: its sections use `max-w-landing` (1120px) and the bar is `<AppBar wide>` / `<PublicAppBar wide>` (edge to edge; signed out from `md` up, section links instead of the burger). `<AppBar>` cancels the column's padding with negative margins, so it needs `wide` outside one. New signed-in pages go in `(app)`.
- **Fonts:** the `next/font` variables are on `<html>`, because `--font-sans` is resolved on `:root`. On `<body>` they were undefined there and every page fell back to the system font.
- Pure validation and formatting helpers go in `src/lib/*.ts`, with matching `*.test.ts`. Example: `src/lib/stores.ts` has `parseStoreInput`, `parseScheduleInput` and `formatSchedule`, and its checks mirror the DB constraints.
- Admin authorization lives in RLS via `public.is_admin()`. Server actions call `requireAdmin()` only to fail fast.
- Store schedules are deactivated, never deleted, so past events keep their history.
- **Store search** goes through the `search_stores(q)` RPC (latest version in `*_search_stores_order.sql`).
  - **Match tiers:** 0 exact name/city, 1 name/city or a word in them starts with the query, 2 contains it, 3 typo match.
  - **Within a tier:** the store's **earliest active slot, Monday first**, then start time, then name. Stores without a slot go last.
  - **Empty query:** lists all stores Monday → Sunday.
  - **Wildcards:** LIKE wildcards are escaped. The function returns `s.*`, so new store columns flow through.
- **Store notes:** `stores.notes` holds free text up to 500 chars (`MAX_STORE_NOTES`), e.g. "Pre-register at …". Admins edit it in the store form. `<StoreNotes>` shows it on the store page and on open event pages.
- Discord login is configured in `supabase/config.toml` (`[auth.external.discord]`, disabled until a Discord app exists). The secret goes in `supabase/.env`.

## Conventions
- Mobile-first UI: design for ~375px wide first, with large tap targets and bottom sheets for forms.
- **Navigation:** every signed-in page shows `<AppBar>` (`src/components/app-bar.tsx`): the burger `<NavMenu>` (a left drawer; add new sections to `SECTIONS` there), the **ArmoryPal wordmark in Cinzel** (`font-logo`) linking Home, the bell and the profile chip. Below it, `<PageHeader title trail>` renders a **breadcrumb trail** from Home (`trail` = the ancestors between Home and this page), which replaces back arrows. Home has no PageHeader.
- **Colours come from the Expo 2025 Osaka design system palette** (Inochi, Umi, Noyama and Hikari), defined as tokens in `src/app/globals.css` with light and dark values.
  - **Everything interactive uses the Noyama scheme:**
    - `accent` (green `#99C41E`, with dark `accent-foreground`; white on it fails AA) for primary buttons, the active tab and switches.
    - `accent-soft` (pale green) for secondary-button outlines.
    - `accent-text` (deepened green) for **link text**. Never use `text-accent` for text: the fill green is only 2:1.
    - `highlight` / `highlight-foreground` (lime) for selected states and the "You're going" badge.
    - `store*` (teal `#00A59E`) for stores.
    - Input focus uses `accent-text`, since `accent` is too faint to read as an outline.
  - **Other tokens:** `danger`, `live`, `pitch-red/yellow/blue`, `chip-{open,partial,covered}-{bg,fg}`, and `band-{bg,panel,fg,muted,link}` for the landing page's dark ArmoryBot band (deep green in dark mode, so it stays distinct from the page).
  - **Colour meanings:** green means actions, lime means selected, teal means stores, red/yellow/blue mean pitch, and warm-to-green means request status.
  - **Store links:** anywhere a store name links somewhere, render it with `<StoreLink>` (`src/components/store-link.tsx`), never plain text. `StoreCard` wraps it for search results. Pass a store's events as `children`, so they render inside the store's tile as `EventCard` rows instead of below it.
  - **Use the tokens** (`bg-accent`, `text-danger`, `bg-chip-open-bg` …), never raw Tailwind colours like `bg-red-600`.
  - **Text colours must meet WCAG AA (4.5:1).** Text shades may be deepened from the palette hue to get there; dots and borders use the exact palette values.
- **Design tokens** (the *discipline* of IBM Carbon, not Carbon itself; all in `src/app/globals.css`). Components use only these, never raw values. `src/lib/design-tokens.test.ts` fails on off-scale spacing and raw type, radius, shadow, duration and control-height classes.
  - **Spacing:** Carbon steps only: `0.5 1 2 3 4 6 8 10 12 16 20 24` (2–96px). Arbitrary spacing is allowed only for `env(safe-area-inset-*)`, combined with on-scale lengths.
  - **Type:** one utility sets size, line height and weight. `text-helper` 12/16 (hints, meta), `text-tag` 12/16 semibold (chips, badges), `text-label` 14/18 medium (form labels, tabs, breadcrumbs), `text-body-compact` 14/20 (secondary text), `text-body` 16/24 (default, inputs), `text-heading-01` 14/18 semibold (compact buttons), `text-heading-02` 16/22 semibold (buttons, card and list titles), `text-heading-03` 20/28 semibold (sections, sheet titles), `text-heading-04` 24/32 bold (page titles), `text-heading-05` 32/40 bold (login hero, landing sections), `text-display-01` 40/44 bold and `text-display-02` 64/64 bold (the landing headline only: phones, then `md` up), `text-glyph` (decorative ›, ✕). `font-semibold` / `font-normal` only as inline emphasis inside a styled run. Cinzel only via `wordmark`.
  - **Sizes:** `control-sm` 32, `control-md` 40, `control-lg` 48 (`h-`, `min-h-`, `size-`); icons `size-icon-sm/md/lg` (16/20/24). Buttons, inputs, tabs, list rows and icon buttons default to 48. `.btn-compact` (40, auto width) is for inline row actions (Edit, Pause, Copy).
  - **States:** the `interactive` utility gives every tappable thing the same hover (8% `currentColor` layer, pointer devices only) and press (12%). `.btn`, `.tab` and `.list-row` include it. Text links use `link` (accent-text, underline on hover). Focus is global: `:focus-visible` draws a 2px `accent-text` ring with a 2px offset (`focus-ring`). Disabled is 50% opacity with a not-allowed cursor, from the base layer.
  - **Radii and elevation:** `rounded-control` (12px: buttons, inputs, tabs, nav rows, nested tiles) and `rounded-container` (16px: cards, sheets, drawer, callouts, popovers); `rounded-full` only for circles and pills. `shadow-raised` (switch knob), `shadow-overlay` (sheets, drawer, dropdowns).
  - **Motion:** `duration-fast-01` 70, `fast-02` 110 (hover, press, toggles; also the default for `transition`), `moderate-01` 150, `moderate-02` 240 (sheets, drawer), `slow-01` 400ms; `ease-productive` (default) and `ease-expressive`, each with `-entrance`/`-exit`. `.sheet` and `.drawer` slide their `<dialog>` in with `@starting-style`. `prefers-reduced-motion` turns movement off globally.
  - **Building blocks:** `.btn` + `.btn-primary/-secondary/-danger` (+ `.btn-compact`), `.input`, `.label`, `.field-error`, `.card`, `.card-list` (divided rows) with `.list-row` for tappable rows, `.tab-bar` + `.tab` (active via `aria-current="page"` or `aria-selected="true"`).
  - **Content:** sentence case for buttons, labels and headings ("Add to Home Screen" quotes iOS, and "Armory" is a proper name).
- Keep business rules out of components. Put them in `src/lib/rules.ts` and the matching SQL RPC, and change both together.
- Every schema change is a new migration file. Never edit an applied migration.
