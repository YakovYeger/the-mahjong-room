# The Mahjong Room

Learn American Mahjong by playing a guided first game against three deterministic bots.

## Source and deployment

[GitHub](https://github.com/YakovYeger/the-mahjong-room) is the application source of truth. Use `origin/main` for integration and release history. Sites hosts deployment artifacts; its internal repository is a publishing transport, not the canonical development repository. Push reviewed, tested source to GitHub before publishing the matching build to Sites. Keep the existing Site project identity in `.openai/hosting.json`.

## Development

```bash
npm install
npm run dev
npm run test
npm run simulate-games -- --count=100
npm run build
```

## Mobile play and practice

Start a prepared, three-choice Training Card journey at `/play`, or choose **Play a full hand** on the home screen. New solo hands default to Practice, where bots do not declare Mahjong; Table play retains competitive opponents. Saved hands can be resumed separately from quick challenges. Game preferences include optional tile sounds, presentation speed, large text and reduced motion.

The five-mission skill journey at `/journey` connects quick play to full-hand decisions: choose a direction, protect natural pairs, switch plans, redeem a Joker and read public clues. Progress saves separately on this device; see `docs/SKILL_JOURNEY.md`.

The home routine connects daily discard puzzles, table reading and Charleston Shuffle. Completed full hands can replay the last manual discard in a separate practice copy. See `docs/MOBILE_GAMEPLAY.md` for persistence, validation and release checks.

```bash
npm run simulate-games -- --count 100 --practice
```

## Accounts and private multiplayer

Guest play works without configuration. To enable accounts, authoritative cloud saves, and private multiplayer:

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project Connect dialog.
3. Apply every migration in `supabase/migrations` in timestamp order.
4. Add the server-only `SUPABASE_SECRET_KEY` and a random `TURN_TIMEOUT_SECRET` to the host. Never prefix either with `NEXT_PUBLIC_`.
5. Configure Google OAuth credentials and the redirect URLs from `supabase/config.toml`.
6. Store the deployed timeout endpoint and matching secret in Supabase Vault as `mahjong_turn_timeout_url` and `mahjong_turn_timeout_secret`. The installed Cron job checks every ten seconds.
7. Optionally configure `RESEND_API_KEY` and `TURN_EMAIL_FROM` for throttled async-turn email reminders.

The production backend is the dedicated Supabase project in `eu-central-1` (`hwdjpoqkesviohnytclt`). Its migrations, generated types, RLS policies, Sites variables, Google provider, Vault worker credentials, and ten-second timeout Cron job are active. Production SMTP and the optional verified Resend sender remain separate launch-hardening tasks.

Never expose a Supabase secret or service-role key to the browser. Browser Realtime messages only signal that a version changed; every reconnect fetches a fresh participant-specific snapshot.

The project contains only original training-hand definitions. It does not reproduce or distribute a proprietary annual Mahjong card.

See `docs/IMPLEMENTATION_STATUS.md` for milestone progress and `docs/ARCHITECTURE.md` for the technical design.
