# Mine_Decipher

Mine_Decipher is a browser based codebreaking Minesweeper arcade built with Phaser 3, TypeScript, Vite, and optional Supabase services. Its pixel board, card album and seasonal weather use a crisp limited-pixel style. The local collection and practice rewards are saved in the browser.

## Run locally

Requirements: Node.js 24.18.0 or newer and npm (the current Reddit Devvit requirement).

```bash
npm install
npm run dev
```

Vite prints the local URL. To make a production build:

```bash
npm run build
npm run preview
```

The build runs the strict TypeScript check before Vite writes `dist/`.

The local Vite server uses the root `index.html` and `.env.local`; the Devvit plugin is enabled for production builds only because it generates Reddit's paired client/server bundles and does not support Vite's development server.

## Reddit developer app

This project includes a Reddit Devvit Web wrapper while keeping the original standalone Vite game available. Reddit shows a compact pixel-art launch card in the feed; **ENTER THE FIELD** opens the full game. A subreddit moderator can create a game post from the subreddit menu after installing the app.

1. Create or select an app at [Reddit Developer Apps](https://developers.reddit.com/new) and sign in with the Reddit account that will own the submission.
2. Install dependencies with `npm install` and verify the package using `npm run build`.
3. Authenticate the Devvit CLI with `npx devvit login`.
4. Use `npm run playtest` to launch a Devvit playtest in a test subreddit. Verify the launch card, expanded game, keyboard/touch controls, and portrait/landscape layout on Reddit desktop and mobile.
5. When the playtest is ready, run `npm run publish` to submit it to Reddit for review. Publishing defaults to an unlisted submission; public directory listing is a separate choice.

The Reddit client calls its same-origin `/api/online` endpoint. The server uses the signed-in Reddit identity and Devvit Redis for profiles, saves, rankings and card-market data. No external HTTP domain or Supabase settings are requested by the Reddit app. The standalone local Vite version retains optional Supabase email sign-in.

**Storage change:** existing Supabase accounts, scores, listings and remote saves are not automatically migrated. An unlinked local save can be imported when a Reddit profile first connects; a save linked to a different cloud identity is not automatically imported. The client attempts a one-time local backup under `codefire-pre-redis-backup-v1` before synchronization (browser storage permitting), for developer-assisted recovery. Clearing browser storage removes this backup. Old remote data remains untouched. Reddit storage is scoped to the app installation/subreddit, so a profile in one subreddit is separate from a profile in another.

For the Devvit build, `src/client/splash.html` is the regular-feed entry point and `src/client/game.html` launches the existing Phaser game in expanded mode. Card artwork is mirrored into `src/client/public/cards` so it is included in Reddit’s client bundle.

## Play

- **Daily:** receive up to three shared daily code boards. The set is the same for every player and changes at 00:00 UTC. Daily decode prompts use two ASCII bytes. The daily hub shows a compact seven day streak strip and fire visual.
- **Practice:** choose levels 1–999 or continue from the next suggested level. Boards grow from 6×6 to 8×8 and add mines as levels rise. First click is safe, zero cells flood reveal, and every successful clear awards 5 local coins.
- **Decoding:** every fourth safe reveal opens a multiple choice challenge. Practice alternates one-byte and two-byte ASCII decoding; Daily uses two-byte prompts. A zero tile reveals only its immediate neighbors, so one tap cannot clear a huge section of the board. The answer code stays hidden during play; the finish panel shows the full code after a win, or reveals one more symbol for each 12.5% of the final score on a loss.
- **Save and restore:** progress is saved locally after every game action. When you sign in, Mine_Decipher syncs coins, cards, codes, streak, and practice progress to your private account save (Devvit Redis on Reddit, Supabase in standalone development) and restores it on your next login or another device. If the network is unavailable, local progress stays playable and sync retries on the next change or login. There is no in-game reset control.
- **Card album:** open **CARD ALBUM** from the main menu to browse 15 rarity-tiered pixel-art scenes made from the images supplied for this collection. Non-pixel references are converted into a limited-color, dithered pixel style; portrait scenes keep their full composition in a tall art window. Locked designs remain visible until discovered. Sort by rarity high-to-low, low-to-high, or random. Discoveries stay unlocked even after a card is sold.
- **Card trading market:** from Daily Mode, list an owned card at a chosen price, cancel your own listing, or buy another player's card. Purchases transfer the card and coins together; the seller receives the listed price. Reddit listings refresh periodically; standalone Supabase listings also use Realtime. The curator rotates four Basic, Common, or Uncommon offers each UTC day; Rare cards may be player-listed, while Legendary cards are excluded from player listings and purchases. The free daily card remains available and always comes from the Basic/Common/Uncommon pool. In standalone development without Supabase settings, a local single-device market and the daily free card remain available; player-to-player trades require an account.
- **Seasonal themes and streak torch:** the palette follows the local calendar with winter snow, spring showers, summer sun, monsoon rain and autumn leaves. Matching pixel weather drifts across the game and each season gets its own solve animation. The upright torch burns down against a real-time 24-hour countdown and places a fresh stick when the next UTC day starts.

## Reddit storage and resubmission

1. Use the patched `devvit.json`: only Redis permission remains. Do not add the rejected Supabase hostname back.
2. Run `npm ci` and `npm run build` using the Node version required by `package.json`.
3. Authenticate with `npx devvit login`, then run `npm run playtest` in a private test subreddit.
4. Connect a Reddit profile; verify reload/second-device restore, unique display names, rankings, daily claims and a two-player card trade. See `TEST-REPORT.md` for checks completed locally and remaining live checks.
5. Update the public privacy policy to describe Reddit storage rather than Supabase for the Reddit app. The included policy files remain drafts until the developer contact is filled in and they are hosted. Update the app's existing policy links as appropriate.
6. After playtesting, submit a new version using `npm run publish`. This package has not been uploaded or approved by Reddit.

A prior domain rejection cannot be reversed by editing a local hostname allowlist. This revision instead removes the external dependency that required that permission. Reddit still reviews the app.

### Data and security limits

Profiles and game state are stored within Devvit Redis. Public profile names, rankings and active listings are readable through the game; private saves are accessible only for the current Reddit identity. Market transfers and daily claim handling are implemented server-side. Saves are limited to 200,000 bytes and 500 cards, with at most 20 active player listings per account. Player search reads an installation-wide profile directory and is not optimized for very large populations.

Gameplay and cloud-save input are still client-supplied. Validation is not proof of a legitimate game outcome; this is not suitable for cash-value items or prize-based competitions without server-authoritative gameplay. Reddit save uploads use revision checks to reject stale writes after another device or market transaction changes a save. Reconnecting restores the existing remote save rather than uploading a locally newer timestamp; unsynced offline progress may therefore be replaced. Older clients that omit revision checks remain a limitation; the economy is not cheat-proof. Back up data before any future migration. Removing an installation or its Redis data can lose progress. No self-service account-deletion UI is included.

## Optional standalone Supabase development

The root Vite development server keeps the original Supabase implementation. It is separate from the Reddit production build. To use it, run `supabase/schema.sql`, then `supabase/marketplace.sql` in your own project, and copy `.env.example` to `.env.local` with the public project URL and publishable key. Never put a service-role key in browser configuration. Restart Vite after changing environment settings. Supabase SQL and Auth settings were not changed by this patch.

## Fetch domains

The Reddit runtime requests no external fetch domains. Its client uses the app's same-origin API only.
