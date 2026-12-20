# Private Reddit playtest

Date: 2026-12-18
App: minedecipher
Signed-in owner: Ok_Agency_488
Private subreddit: r/minedecipher_dev5 (UI confirmed Private)
Installed prerelease: 0.0.3.1
Playtest URL: https://www.reddit.com/r/minedecipher_dev5/?playtest=minedecipher

## Passed in the hosted Reddit runtime

- CLI authenticated as app owner; private playtest uploaded and installed successfully.
- Existing launch card opened the full game. Menus rendered in Reddit's Mobile preview.
- Connected Reddit identity; profile created successfully with HTTP 200.
- Initial cloud-save writes succeeded with revision timestamps.
- Practice leaderboard read showed the connected profile; daily leaderboard read returned an empty result successfully.
- Username search found the connected player.
- Daily market loaded four curator offers and an empty player-listing feed.
- Free daily claim succeeded; cloud save contained one BASIC western-solitude card; market response marked the day claimed.
- Listed that card for 10 in-game coins; active listing appeared and the card moved out of the saved collection.
- Cancelled the listing; card returned to saved collection and active listing feed became empty.
- Practice level 1 board rendered; clicking one tile revealed a number and changed closeness from 0% to 2%.
- Full page reload and relaunch restored the stored profile/save: 12 coins and one western-solitude card. Cloud read and follow-up write returned HTTP 200.

The observed API operations above used the app's /api/online endpoint on the 0.0.3.1 Devvit host. No Supabase domain-denial response appeared in these checks. No public publish/review submission was made. The CLI watcher was stopped after checks; the installed private version remains.

## Limits

This was a single-account hosted smoke test, not complete QA. No won-round score submission, actual two-account purchase/payout, physical mobile device, second-device restore, timezone rollover, or production-load test was completed. Two-buyer races and other transaction behavior passed local mocks but are not verified here with two live accounts. The test profile/save and free daily card remain in the private installation. The temporary listing was cancelled.

## Public submission (user to run)

From the patched project folder containing devvit.json:

npm run publish -- --public --version 0.0.4

This submits a new public-review version; approval remains Reddit's decision. Update the hosted privacy/terms pages to match Redis storage first. Local drafts still need a real developer contact before publication. Existing Supabase remote data was not migrated or altered.
