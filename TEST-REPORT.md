> Update: a private hosted smoke test was subsequently completed on 2026-12-18, version 0.0.3.1. See PRIVATE-PLAYTEST-REPORT.md. The deployment limits below describe the earlier local-build stage. No public submission was made.

# Reddit-storage patch verification

Date: 2026-12-18

## Why this patch exists

Reddit rejected HTTP requests to the Supabase project domain. The original config already requested that hostname; local configuration cannot grant Reddit approval. This revision removes the Reddit runtime's external HTTP/Supabase dependency instead.

## Implemented

- Redis-native server profiles, owner saves, player search, summaries, practice and daily ranks, daily card market and player trades.
- Same-origin client route: /api/online.
- No HTTP permission, external domain request, Supabase app settings or Supabase SDK import in the Reddit server.
- Atomic WATCH/EXEC transactions for card transfers, username reservation and daily claims; bounded retry on conflicts.
- Client save read/write serialization and server revision checks. Reconnect restores existing Reddit remote state rather than overwriting it based only on a local timestamp.
- Best-effort pre-Redis local backup before initialization, without importing another cloud identity's data automatically.
- Updated policy drafts and README. Original supplied report is preserved under docs as historical, not reverified evidence.

## Checks performed on this working copy

- npm ci --ignore-scripts --no-audit --no-fund: passed, 436 packages installed.
- node --test tests/online.test.mjs: 12 passed, 0 failed.
- npm run build: passed all three TypeScript checks and Devvit/Vite production build.
- node tests/check-reddit-package.mjs: passed. Redis-only config and API route verified; generated dist files contain neither the rejected project hostname nor a Supabase publishable key.
- Final build is included in dist. Old dist was removed before rebuilding, so the original Supabase server bundle is not retained.

Tests cover unsigned public reads, private/subreddit-scoped saves, unique names and concurrent collision, sequential ranked progression, best daily score, concurrent free claims, daily shop charges, two-buyer race, cancellation ownership, failed purchase rollback, transaction conflict retries/exhaustion, save validation, stale writes after a trade, and the real transpiled client save bridge against the mocked Redis service.

## Environment and warnings

The available Node runtime was 24.15.0; package.json asks for >=24.18.0, so npm emitted an engine warning. Installation, tests and build nevertheless passed here. Use the declared version when reproducing/releasing. Vite emitted its large-chunk size advisory; this was not a build failure. Dependencies were installed from the existing lockfile; this patch is not a dependency vulnerability audit.

## Not verified / deployment boundary

No Reddit upload, publish, app-setting change, live Redis write, Supabase database change, data migration or Reddit approval was performed. Hosted Devvit transactions, launch card, full game, controls/layout, two real players, second-device restore and live subreddit isolation still need private playtesting. Unit mocks are not proof of hosted runtime behavior.

The economy and reported scores remain client-trusted, not anti-cheat protected. The shipped client uses revision checks, but a modified/old client can omit them. Search reads the profile directory in memory. Limits: 200,000-byte saves, 500 collection cards, 20 active listings per player. No automatic migration/deletion of historical Supabase records. Offline unsynced progress may be replaced by existing Reddit remote progress when reconnecting.

Policy drafts still contain [DEVELOPER CONTACT]; replace it and update the public policy pages before resubmission. Policies now describe Redis for the Reddit version; standalone Supabase behavior is separate.

## Reproduce and submit

1. Extract the ZIP into a new folder; keep a copy of your old project.
2. Use Node >=24.18.0, then run npm ci, npm test, npm run build, npm run check:reddit.
3. Run npx devvit login and npm run playtest; complete the hosted checks above.
4. Update the existing public policy pages and submit a new version using npm run publish after playtesting. Approval remains Reddit's decision.
