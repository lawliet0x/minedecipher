# Historical report supplied in the original ZIP

These are prior claims from the supplied archive, not verification of this Reddit-storage revision. Supabase approval/setup instructions below no longer apply to the Reddit backend.

# Mine_Decipher verification report

## Supplied card artwork

- Used the 15 images supplied by the user as the current card art set. Non-pixel scenes were converted to 96×144 pixel-art PNGs with a limited 3-3-2 palette and ordered dithering; the cowboy image was cropped above its overlaid quote.
- Rarity catalog: 3 Legendary, 5 Rare, 4 Uncommon, 2 Common, and 1 Basic design. Locked and unlocked album cards use the supplied artwork and preserve portrait framing.
- Compact leaderboard refresh button retained.

## Checks

- `npm run build` — passed TypeScript and Vite production build after the rename, code trace, smaller reveal, balanced decoding difficulty, and seasonal effects. The JavaScript bundle is 1.81 MB raw / 429.73 KB gzip; Vite reports its size advisory.
- Local Vite runtime — fixed `vite.config.ts` so the Devvit build-only plugin loads only for production builds. `npm run dev -- --host 127.0.0.1` now starts; the game page and transformed Supabase module both returned HTTP 200, and the module contained the configured project host.
- Catalog check passed: 15 unique designs, all titles and image paths resolve. All processed images are 96×144; production build contains all 15 files.
- The free daily card remains available from the Basic/Common/Uncommon pool in the local market. Rare designs may be player-listed; Legendary designs are excluded from the player market.
- Supabase SQL has been updated to withdraw existing Legendary listings, return those cards to their sellers, and block new Legendary listings/purchases. This SQL change was not applied to the live project in this session; rerun the updated file in Supabase SQL Editor to enforce the restriction online.
- Before this request, the live marketplace and base trade functions had been verified with rollback-only transactions and the live market/leaderboard were viewed in the browser. Those checks do not verify the new curator rarity restriction or the latest code reveal/weather effects.
- The latest gameplay flow, real account signup/sign-in, live shop restriction, and Realtime trade were not manually tested after these edits. `.env.local` is excluded from the submission archive.

## Added features

- Live player-to-player card trading with atomic card/coin transfers, cancellation, seller payout, public active listings and periodic refresh. The standalone browser build also uses Supabase Realtime. Rare cards can be listed; Legendary cards cannot be listed or purchased, and previously listed ones are returned to collections by the SQL migration.
- Four-card UTC daily curator restock restricted to Basic/Common/Uncommon, plus a free card from the same pool; local fallback follows the same rarity limit.
- Five local-calendar seasonal palettes with matching pixel weather and distinct solve animations.
- End-of-round percentage and a full or score-scaled code trace; practice alternates one-byte and two-byte decoding, while Daily stays at two bytes. Mine count and zero-cell reveal size are also capped for a gentler game flow.
- Vertical pixel torch with an hourly countdown updated every second, daily rollover, and a new stick after the streak check.
- Compact rankings refresh button retained.

## Supabase notes

- The prior live database audit reported the expected `SECURITY DEFINER` endpoint warnings and that leaked-password protection was disabled. The updated curator SQL must be applied separately as noted above.

## Credentials

The public Supabase publishable key and project URL are configured as Devvit app settings; the publishable key is safe for client-facing use and RLS still applies. No service-role key is used. The local `.env.local` remains excluded from source archives.
# Reddit / Devvit submission checks

- `npm run build`: passed. This runs the existing project TypeScript check, separate Devvit client/server type checks, then creates Devvit client and server bundles.
- Devvit CLI: `0.15.7`; authenticated CLI session confirmed without displaying credentials.
- `npm run playtest`: uploaded version `0.0.1.12` to the existing private `minedecipher_dev5` test subreddit.
- Reddit launch card: visually confirmed in the Reddit post, including the pixel-art intro and **ENTER THE FIELD** control.
- Full game entry: user confirmed the game screen opened successfully from the private Reddit post.
- Reviewer issue in public version `0.0.2`: the Reddit web client shipped without Supabase settings and tried to make unsupported direct external requests. The client now calls a Devvit `/api/` endpoint; the server uses Reddit identity, stores the Supabase anonymous session in Redis, and makes allow-listed Supabase requests. The Reddit UI no longer asks for a separate email/password account. The standalone web build retains its email sign-in.
- `npm run build`: passed after the server-side Supabase bridge, Reddit identity flow, global app settings and HTTP/Redis permission configuration were added.
- Production client bundle scan: confirmed it calls `/api/supabase`, contains no Supabase project URL or publishable key, contains no email/password form markup, and contains no old “Supabase is not connected” setup notice.
- Live Vite-configured Supabase read check: Auth health HTTP 200; practice leaderboard HTTP 200; daily leaderboard HTTP 200; daily market RPC HTTP 200 with 4 offers.
- Anonymous auth integration: found anonymous sign-ins disabled, enabled and saved the project setting with user authorization, then verified the Auth settings report it enabled. Anonymous account creation and the signup-triggered profile read passed.
- Cloud-save integration: an authenticated save write/read round trip passed under RLS. Two no-PII anonymous verification profiles remain in the project; one has a small `cloud-save-roundtrip` probe save. Neither has submitted scores.
- Score submission, player trading and the Devvit Reddit server route were not exercised end to end. Supabase auth, public reads, profile creation/read and cloud-save persistence pass; Reddit still requires a private playtest after fetch-domain approval.
- Reddit review status: version `0.0.2` remains changes requested. Public version `0.0.3` is prepared but the latest `npm run publish -- --public --version 0.0.3` stopped before upload because Reddit requires public Terms & Conditions and Privacy Policy URLs in the app's Developer Settings. Drafts are included in `TERMS-AND-CONDITIONS.md` and `PRIVACY-POLICY.md`; replace the contact placeholder, host them publicly, enter the URLs in Developer Settings, then rerun the command. Supabase fetch-domain approval is still pending.

## Required manual setup and verification

- Enable Supabase **Anonymous Sign-Ins**. The Reddit server uses these for Reddit-linked profiles with no email/password. The app setting defaults and publishable key are present in `devvit.json`; no service-role key is included.
- Reddit must approve the Supabase hostname in the `permissions.http.domains` request before server calls work in the deployed app.
- After those are ready, run a private Devvit playtest and test Reddit profile connection, cloud save restoration, live ranking reads and writes, and card trades. These flows have not been verified end to end in the Reddit runtime.
- To submit version `0.0.3`, run `npm run publish -- --public --version 0.0.3` from `outputs/reddit-upload-review` in a normal Windows terminal where the Devvit CLI can write its token under `%USERPROFILE%\.devvit`.

