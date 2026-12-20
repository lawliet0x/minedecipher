import { BoardCode, formatCode, newBoardCode } from '../game/codes';
import { CARD_CATALOG, CARD_IMAGE_PATH, ArtId, cardArtTitle, drawArt, drawPixels } from '../game/art';
import { hashString, mulberry32, shuffle } from '../game/rng';
import { getDailyTheme } from '../game/dailyThemes';
import { CARD_RESALE, RARITY_COLOR, RARITY_ORDER, Rarity, RoundResult } from '../game/scoring';
import {
  isDevvitRuntime, isOnlineConfigured, signUp, signIn, signOut, getProfile, getCurrentUserId, getCloudSave, putCloudSave, changeUsername, findPlayers, getPlayerSummary, getPracticeRanks, getDailyRanks, submitPracticeClear, submitDailyScore,
  getCardMarketListings, getDailyCardMarket, listMarketCard, cancelMarketCard, buyMarketCard, claimFreeDailyCard, buyDailyMarketCard, subscribeToCardMarket, CardMarketListing, DailyCardMarket
} from '../online/supabase';
import {
  buyListing, CODE_SELL_PRICE, DAILY_CODES, DAY_MS, dateKey, loadSave, makeCard, MAX_CODES,
  Card, PlayerCardListing, persist, playCode, refreshDaily, resetSave, Save, sellCard, sellCode
} from '../game/save';

type HubCallbacks = { onPlay: (code: BoardCode, mode: 'daily' | 'practice', level?: number) => void };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; size: number };

const MAX_LOGS = 7;
const BUY_MSG: Record<'ok' | 'poor' | 'full' | 'missing', string> = {
  ok: 'Code bought. It is in your bag now.',
  poor: 'Not enough coins.',
  full: 'Your code bag is full.',
  missing: 'That listing is gone.'
};

export class Hub {
  private save: Save;
  private root: HTMLDivElement;
  private fire: HTMLCanvasElement;
  private raf = 0;
  private frame = 0;
  private sparks: Spark[] = [];
  private toastTimer = 0;
  private activeCloudUserId: string | null = null;
  private accountSyncing = false;
  private cloudSaveTimer = 0;
  private cloudSaveWarningShown = false;
  private activeRankMode: 'practice' | 'daily' = 'practice';
  private rankRefreshTimer = 0;
  private rankRequestId = 0;
  private playerSearchTimer = 0;
  private playerSearchRequestId = 0;
  private albumSortMode: 'high-to-low' | 'low-to-high' | 'random' = 'high-to-low';
  private albumRandomOrder: ArtId[] = [];
  private marketRequestId = 0;
  private stopMarketSubscription?: () => void;
  private marketRefreshTimer = 0;

  constructor(private readonly cb: HubCallbacks) {
    // Preserve the pre-migration local state; never silently assign another
    // cloud account's save to the current Reddit identity.
    if (isDevvitRuntime) {
      try {
        const backupKey = 'codefire-pre-redis-backup-v1';
        const save = localStorage.getItem('codefire-save-v1');
        if (save && !localStorage.getItem(backupKey)) {
          localStorage.setItem(backupKey, JSON.stringify({
            save: JSON.parse(save),
            owner: localStorage.getItem('codefire-cloud-owner-v1'),
            backedUpAt: new Date().toISOString()
          }));
        }
      } catch {
        // A full or unavailable browser store must not block local play.
      }
    }
    this.save = loadSave();
    // Legendary cards can no longer be traded. Return any legacy local listings
    // to their collection before removing those offers from the market.
    this.save.playerCardListings ??= [];
    const oldLegendaryListings = this.save.playerCardListings.filter(listing => listing.card?.rarity === 'LEGENDARY');
    for (const listing of oldLegendaryListings) {
      if (!this.save.cards.some(card => card.id === listing.card.id)) this.save.cards.push(listing.card);
    }
    if (oldLegendaryListings.length) {
      this.save.playerCardListings = this.save.playerCardListings.filter(listing => listing.card?.rarity !== 'LEGENDARY');
    }
    refreshDaily(this.save);
    persist(this.save);

    this.root = document.createElement('div');
    this.root.className = 'hub';
    this.root.dataset.dayTheme = getDailyTheme().id;
    this.root.innerHTML = `
      <section class="menu-screen" id="menu-screen">
        <div class="menu-content">
          <div class="menu-mark">✦</div>
          <p class="eyebrow">A PIXEL CODEBREAKING GAME</p>
          <h1 class="menu-title">Mine_Decipher</h1>
          <p class="menu-copy">SCAN THE GRID. BREAK THE CIPHER. CLAIM YOUR SIGNAL.</p>
          <div class="menu-actions">
            <button class="menu-button primary" data-action="menu-daily">DAILY MODE <span>3 fresh codes · earn rewards</span></button>
            <button class="menu-button" data-action="menu-practice">PRACTICE MODE <span>Unlimited levels · no daily limit</span></button>
            <button class="menu-button" data-action="album">CARD ALBUM <span id="album-menu-summary">Collect, inspect and trade your pixel cards</span></button>
          <button class="menu-button" data-action="account">PLAYER ACCOUNT <span>${isDevvitRuntime ? 'Reddit identity · username · cloud save' : 'Sign in · username · cloud save'}</span></button>
            <button class="menu-button" data-action="leaderboards">LEADERBOARDS & PLAYERS <span>Live rankings · search usernames</span></button>
            <button class="menu-button exit-button" data-action="exit">EXIT GAME <span>Leave the arcade</span></button>
          </div>
          <p class="menu-foot">YOUR SIGNAL IS WAITING.</p>
        </div>
      </section>
      <section class="album-screen screen-hidden" id="album-screen">
        <div class="album-panel">
          <header class="album-head"><div><p class="eyebrow">YOUR SIGNAL COLLECTION</p><h1>CARD ALBUM</h1></div><button class="ghost" data-action="back-menu">← MENU</button></header>
          <div class="album-summary"><span id="album-count">0 CARDS</span><span id="album-rarities"></span></div>
          <div class="album-toolbar"><label for="album-sort">SORT CARDS</label><select id="album-sort"><option value="high-to-low">RARITY · HIGH TO LOW</option><option value="low-to-high">RARITY · LOW TO HIGH</option><option value="random">RANDOM ORDER</option></select><span id="album-discovery-count"></span></div>
          <div class="grid album-grid" id="album"></div>
        </div>
      </section>
      <section class="mode-screen screen-hidden" id="practice-screen">
        <div class="mode-panel">
          <button class="ghost back-button" data-action="back-menu">← MENU</button>
          <p class="eyebrow">TRAINING SIMULATION</p>
          <h1 class="menu-title">PRACTICE MODE</h1>
          <p class="mode-description">Choose a stage. Every clear pays 5 coins. No daily cap, no card farming.</p>
          <div class="practice-meta"><span>CONTINUE AT <b id="practice-best">LEVEL 1</b></span><span>REWARD <b>5 COINS / CLEAR</b></span></div>
          <label class="level-label" for="practice-level">SELECT LEVEL</label>
          <div class="level-picker">
            <button class="level-step" data-action="level-down" aria-label="Previous level">−</button>
            <input id="practice-level" type="number" min="1" max="999" value="1" inputmode="numeric" />
            <button class="level-step" data-action="level-up" aria-label="Next level">+</button>
          </div>
          <div class="level-presets" aria-label="Quick level selection">
            <button data-action="level-preset" data-level="1">01</button>
            <button data-action="level-preset" data-level="5">05</button>
            <button data-action="level-preset" data-level="10">10</button>
            <button data-action="level-preset" data-level="20">20</button>
            <button data-action="level-preset" data-level="50">50</button>
          </div>
          <button class="menu-button primary start-practice" data-action="start-practice">START LEVEL</button>
          <p class="menu-foot">LEVELS ARE SELECTABLE. DIFFICULTY SCALES WITH THE STAGE.</p>
        </div>
      </section>
      <div class="hub-inner" id="daily-screen">
        <header class="hub-head">
          <div class="daily-heading"><button class="ghost back-button" data-action="back-menu">← MENU</button><h1>DAILY MODE</h1><span class="day-theme-badge" id="daily-theme-badge"></span></div>
          <div class="hub-stats" id="stats"></div>
        </header>

        <section class="card-box fire-box">
          <canvas id="fire" width="72" height="180" aria-label="Vertical streak torch, burning down over 24 hours"></canvas>
          <div class="fire-info" id="fire-info"></div>
        </section>

        <section class="card-box">
          <h2>CODES</h2>
          <p class="note" id="codes-note"></p>
          <div id="codes"></div>
        </section>

        <section class="card-box">
          <h2>COLLECTION</h2>
          <p class="note" id="collection-note"></p>
          <div class="grid" id="collection"></div>
        </section>

        <section class="card-box">
          <h2>MARKET</h2>
          <p class="note">Market codes are unsolved. Their quality stays hidden until you solve them.</p>
          <div id="market"></div>
        </section>

        <section class="card-box card-market-box">
          <h2>CARD TRADING MARKET</h2>
          <p class="note">Trade cards with other players. The curator restocks Basic, Common and Uncommon cards; Rare cards may be player-listed. Legendary cards are excluded from player listings and purchases. One free lower-rarity card is always available each day.</p>
          <div id="market-free-card"></div>
          <h3>ARCADE CURATOR · DAILY STOCK</h3><div id="market-curator-stock"></div>
          <h3>PLAYER LISTINGS</h3><div id="market-player-listings"></div>
        </section>

        <footer class="hub-foot"><button class="ghost" data-action="back-menu">MAIN MENU</button></footer>
      </div>
      <section class="online-panel screen-hidden" id="account-panel" aria-label="Player account">
        <div class="online-card">
          <div class="online-head"><div><p class="eyebrow">ACCOUNT & CLOUD SAVE</p><h2>PLAYER ACCOUNT</h2></div><button class="ghost" data-action="account-close">CLOSE</button></div>
          <p class="online-status" id="account-status">Checking online connection…</p>
          <div class="online-auth-grid">
            <label>${isDevvitRuntime ? 'DISPLAY NAME' : 'USERNAME'}<input id="online-username" maxlength="18" placeholder="${isDevvitRuntime ? 'Leave blank to use your Reddit name' : '3–18 letters, numbers or _'}" autocomplete="username"></label>
            ${isDevvitRuntime ? '<p class="note reddit-identity-note">Your Reddit sign-in connects your player profile. No separate email or password is needed.</p>' : `
            <label>EMAIL<input id="online-email" type="email" placeholder="you@example.com" autocomplete="email"></label>
            <label>PASSWORD<input id="online-password" type="password" minlength="8" placeholder="At least 8 characters" autocomplete="current-password"></label>`}
          </div>
          <div class="online-actions"><button data-action="online-signup">${isDevvitRuntime ? 'CONNECT REDDIT PROFILE' : 'CREATE ACCOUNT'}</button>${isDevvitRuntime ? '' : '<button data-action="online-signin">SIGN IN</button><button class="ghost" data-action="online-signout">SIGN OUT</button>'}</div>
          <div class="online-actions"><button class="ghost" data-action="online-profile">REFRESH PROFILE</button><button class="ghost" data-action="online-rename">SAVE DISPLAY NAME</button></div>
        </div>
      </section>
      <section class="online-panel screen-hidden" id="leaderboard-panel" aria-label="Leaderboards and player search">
        <div class="online-card leaderboard-card">
          <div class="online-head"><div><p class="eyebrow">LIVE ARCADE NETWORK</p><h2>RANKINGS & PLAYERS</h2></div><button class="ghost" data-action="leaderboard-close">CLOSE</button></div>
          <section class="player-search-section">
            <label for="player-search">FIND A PLAYER</label>
            <input id="player-search" type="search" maxlength="18" placeholder="Type a username (2+ characters)" autocomplete="off" />
            <div id="player-search-results" class="player-search-results" aria-live="polite">Search usernames to view player profiles.</div>
            <div id="player-profile-result" class="player-profile-result screen-hidden" aria-live="polite"></div>
          </section>
          <div class="online-board-head"><h3>GLOBAL RANKINGS</h3><div><button data-action="rank-practice">PRACTICE</button><button data-action="rank-daily">DAILY</button></div></div>
          <p class="online-updated" id="rank-updated">LIVE RANKINGS</p>
          <button id="refresh-ranks" class="leaderboard-refresh" data-action="refresh-ranks">↻ &nbsp; REFRESH RANKINGS</button>
          <div id="leaderboard-results" class="leaderboard-results"><div id="online-ranks" class="online-ranks"><p class="note">Loading global rankings…</p></div></div>
        </div>
      </section>
      <div class="toast" id="toast"></div>`;
    document.body.appendChild(this.root);

    this.fire = this.el<HTMLCanvasElement>('#fire');
    this.root.addEventListener('click', e => this.onClick(e));
    this.root.addEventListener('input', e => this.onInput(e));
    this.root.addEventListener('change', e => this.onChange(e));
    this.show();
    if (isOnlineConfigured) void this.syncAccountProgress();
  }

  show(): void { this.showMenu(); }

  showMenu(): void {
    if (!this.el('#menu-screen').querySelector('.menu-actions')) {
      this.el('#menu-screen').innerHTML = `
        <div class="menu-content">
          <div class="menu-mark">✦</div><p class="eyebrow">A PIXEL CODEBREAKING GAME</p>
          <h1 class="menu-title">Mine_Decipher</h1>
          <p class="menu-copy">SCAN THE GRID. BREAK THE CIPHER. CLAIM YOUR SIGNAL.</p>
          <div class="menu-actions">
            <button class="menu-button primary" data-action="menu-daily">DAILY MODE <span>3 fresh codes · earn rewards</span></button>
            <button class="menu-button" data-action="menu-practice">PRACTICE MODE <span>Unlimited levels · no daily limit</span></button>
            <button class="menu-button" data-action="album">CARD ALBUM <span id="album-menu-summary">Collect, inspect and trade your pixel cards</span></button>
            <button class="menu-button" data-action="account">PLAYER ACCOUNT <span>${isDevvitRuntime ? 'Reddit identity · username · cloud save' : 'Sign in · username · cloud save'}</span></button>
            <button class="menu-button" data-action="leaderboards">LEADERBOARDS & PLAYERS <span>Live rankings · search usernames</span></button>
            <button class="menu-button exit-button" data-action="exit">EXIT GAME <span>Leave the arcade</span></button>
          </div><p class="menu-foot">YOUR SIGNAL IS WAITING.</p>
        </div>`;
    }
    this.root.classList.remove('hidden');
    this.el('#menu-screen').classList.remove('screen-hidden');
    this.el('#daily-screen').classList.add('screen-hidden');
    this.el('#practice-screen').classList.add('screen-hidden');
    this.el('#album-screen').classList.add('screen-hidden');
    this.el('#account-panel').classList.add('screen-hidden');
    this.el('#leaderboard-panel').classList.add('screen-hidden');
    window.clearInterval(this.rankRefreshTimer);
    this.stopCardMarketLive();
    cancelAnimationFrame(this.raf);
  }

  showDaily(): void {
    this.root.classList.remove('hidden');
    this.el('#menu-screen').classList.add('screen-hidden');
    this.el('#practice-screen').classList.add('screen-hidden');
    this.el('#album-screen').classList.add('screen-hidden');
    this.el('#daily-screen').classList.remove('screen-hidden');
    this.render();
    void this.refreshCardMarket();
    this.startCardMarketLive();
    cancelAnimationFrame(this.raf);
    const loop = () => {
      this.drawFire();
      if (this.frame++ % 60 === 0) {
        if (this.save.lastLoginDate !== dateKey(new Date())) {
          refreshDaily(this.save);
          this.sparks = [];
          this.commit(); // UTC midnight adds the next vertical stick and persists the streak.
          void this.refreshCardMarket();
        }
        this.updateFireLabel();
      }
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  showPractice(): void {
    this.stopCardMarketLive();
    this.root.classList.remove('hidden');
    this.el('#menu-screen').classList.add('screen-hidden');
    this.el('#daily-screen').classList.add('screen-hidden');
    this.el('#album-screen').classList.add('screen-hidden');
    this.el('#practice-screen').classList.remove('screen-hidden');
    this.el<HTMLInputElement>('#practice-level').value = String(this.save.bestPracticeLevel ?? 1);
    this.el('#practice-best').textContent = `LEVEL ${this.save.bestPracticeLevel}`;
    cancelAnimationFrame(this.raf);
  }

  hide(): void {
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.raf);
    this.stopCardMarketLive();
  }

  onPracticeReward(amount: number, level: number, score = 100): void {
    this.save.coins += amount;
    this.save.bestPracticeLevel = Math.max(this.save.bestPracticeLevel ?? 1, level + 1);
    this.commit();
    this.toast(`LEVEL ${level} CLEARED · +${amount} PRACTICE COINS`);
    if (isOnlineConfigured) void getProfile().then(profile => profile ? submitPracticeClear(level, score) : null).then(result => { if (result) { this.toast('PRACTICE RESULT SYNCED'); if (!this.el('#leaderboard-panel').classList.contains('screen-hidden')) void this.renderRanks(this.activeRankMode); } }).catch(err => this.toast(err.message || 'ONLINE SCORE NOT SYNCED'));
  }

  onRoundFinished(r: RoundResult): void {
    const card = makeCard(r);
    this.save.cards.push(card);
    if (!this.save.unlockedArtIds.includes(card.art)) this.save.unlockedArtIds.push(card.art);
    if (isOnlineConfigured) void getProfile().then(profile => profile ? submitDailyScore(r.closeness + r.pattern) : null).then(result => { if (result) { this.toast('DAILY SCORE SYNCED'); if (!this.el('#leaderboard-panel').classList.contains('screen-hidden')) void this.renderRanks(this.activeRankMode); } }).catch(err => this.toast(err.message || 'ONLINE SCORE NOT SYNCED'));
    this.save.coins += r.coins;
    this.commit();
    this.toast(`+${r.coins} COINS · ${r.rarity} CARD ${r.won ? 'CLAIMED' : 'SALVAGED'}`);
    this.showDaily();
  }

  private showOnline(): void {
    this.el('#account-panel').classList.remove('screen-hidden');
    void this.refreshOnlineProfile();
  }

  private showLeaderboards(): void {
    this.el('#leaderboard-panel').classList.remove('screen-hidden');
    void this.renderRanks(this.activeRankMode);
    window.clearInterval(this.rankRefreshTimer);
    if (isOnlineConfigured) this.rankRefreshTimer = window.setInterval(() => {
      if (!this.el('#leaderboard-panel').classList.contains('screen-hidden')) void this.renderRanks(this.activeRankMode);
    }, 10000);
  }

  private onlineValue(id: string): string { return this.el<HTMLInputElement>(`#${id}`).value.trim(); }
  private onlineMessage(message: string): void { this.el('#account-status').textContent = message; }

  private async onlineSignUp(): Promise<void> {
    try {
      const username = this.onlineValue('online-username');
      if (username && !/^[A-Za-z0-9_]{3,18}$/.test(username)) throw new Error('Username must be 3–18 letters, numbers or underscores.');
      const data = isDevvitRuntime
        ? await signUp('', '', username)
        : await signUp(this.onlineValue('online-email'), this.onlineValue('online-password'), username);
      const connectedName = 'username' in data ? data.username : username;
      this.onlineMessage(data.session ? `Reddit profile connected. Welcome, ${connectedName || 'player'}.` : 'Check your email to confirm your account, then sign in.');
      if (data.session) await this.syncAccountProgress();
      await this.refreshOnlineProfile();
      this.refreshVisibleCardMarket();
    } catch (e) { this.onlineMessage(e instanceof Error ? e.message : 'Sign-up failed.'); }
  }

  private async onlineSignIn(): Promise<void> {
    if (isDevvitRuntime) { await this.onlineSignUp(); return; }
    try {
      await signIn(this.onlineValue('online-email'), this.onlineValue('online-password'));
      await this.syncAccountProgress();
      await this.refreshOnlineProfile();
      this.onlineMessage('Signed in. Your account is connected.');
      this.refreshVisibleCardMarket();
    } catch (e) { this.onlineMessage(e instanceof Error ? e.message : 'Sign-in failed.'); }
  }

  private async onlineSignOut(): Promise<void> {
    try { await signOut(); this.activeCloudUserId = null; this.onlineMessage('Signed out. Progress remains saved on this device.'); this.refreshVisibleCardMarket(); }
    catch (e) { this.onlineMessage(e instanceof Error ? e.message : 'Sign-out failed.'); }
  }

  private async onlineRename(): Promise<void> {
    try {
      const username = this.onlineValue('online-username');
      if (!/^[A-Za-z0-9_]{3,18}$/.test(username)) throw new Error('Username must be 3–18 letters, numbers or underscores.');
      await changeUsername(username); this.onlineMessage(`Username updated to ${username}.`);
    } catch (e) { this.onlineMessage(e instanceof Error ? e.message : 'Username update failed.'); }
  }

  private async refreshOnlineProfile(): Promise<void> {
    if (!isOnlineConfigured) { this.onlineMessage('Supabase is not connected. Add the URL and publishable key to .env.local, then restart Vite.'); return; }
    try {
      const profile = await getProfile();
      this.onlineMessage(profile ? `SIGNED IN AS ${profile.username}` : isDevvitRuntime ? 'Connect your Reddit profile to sync progress and submit scores.' : 'Not signed in. Create an account or sign in.');
      if (profile) this.el<HTMLInputElement>('#online-username').value = profile.username;
    } catch (e) { this.onlineMessage(e instanceof Error ? e.message : 'Could not load profile.'); }
  }

  private refreshVisibleCardMarket(): void {
    if (!this.el('#daily-screen').classList.contains('screen-hidden')) void this.refreshCardMarket();
  }

  private onInput(e: Event): void {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.id !== 'player-search') return;
    window.clearTimeout(this.playerSearchTimer);
    this.playerSearchTimer = window.setTimeout(() => void this.searchPlayers(input.value), 250);
  }

  private onChange(e: Event): void {
    const target = e.target;
    if (!(target instanceof HTMLSelectElement) || target.id !== 'album-sort') return;
    const value = target.value;
    if (value === 'high-to-low' || value === 'low-to-high' || value === 'random') {
      this.albumSortMode = value;
      this.albumRandomOrder = value === 'random'
        ? shuffle(mulberry32(Date.now()), CARD_CATALOG.map(card => card.art))
        : [];
      this.render();
    }
  }

  private async searchPlayers(query: string): Promise<void> {
    const target = this.el<HTMLDivElement>('#player-search-results');
    const requestId = ++this.playerSearchRequestId;
    const sanitized = query.trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 18);
    this.el('#player-profile-result').classList.add('screen-hidden');
    if (sanitized.length < 2) { target.textContent = 'Enter at least 2 username characters to search.'; return; }
    if (!isOnlineConfigured) { target.textContent = 'Player search needs a Supabase connection. Restart Vite after checking .env.local.'; return; }
    target.textContent = 'Searching public player profiles…';
    try {
      const players = await findPlayers(sanitized);
      if (requestId !== this.playerSearchRequestId) return;
      target.replaceChildren();
      if (!players.length) { target.textContent = `No players found for “${sanitized}”.`; return; }
      for (const player of players) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'player-search-result';
        button.dataset.action = 'player-select'; button.dataset.userId = player.id;
        const name = document.createElement('strong'); name.textContent = player.username;
        const hint = document.createElement('span'); hint.textContent = 'VIEW PLAYER PROFILE →';
        button.append(name, hint); target.append(button);
      }
    } catch (error) {
      if (requestId === this.playerSearchRequestId) target.textContent = error instanceof Error ? error.message : 'Player search failed.';
    }
  }

  private async showPlayerProfile(userId: string): Promise<void> {
    const target = this.el<HTMLDivElement>('#player-profile-result');
    target.classList.remove('screen-hidden');
    target.textContent = 'Loading player profile…';
    try {
      const player = await getPlayerSummary(userId);
      if (!player) { target.textContent = 'This player profile is no longer available.'; return; }
      target.replaceChildren();
      const title = document.createElement('h4'); title.textContent = player.username;
      const stats = document.createElement('div'); stats.className = 'player-profile-stats';
      const practice = document.createElement('span'); practice.textContent = `PRACTICE · LEVEL ${player.level} · ${player.total_score} PTS · ${player.levels_cleared} CLEARS`;
      const daily = document.createElement('span'); daily.textContent = player.daily_score === null ? 'DAILY · NO SCORE TODAY' : `DAILY · ${player.daily_score} PTS TODAY`;
      stats.append(practice, daily); target.append(title, stats);
    } catch (error) { target.textContent = error instanceof Error ? error.message : 'Could not load player profile.'; }
  }

  private async syncAccountProgress(): Promise<void> {
    this.accountSyncing = true;
    try {
      const userId = await getCurrentUserId();
      if (!userId) { this.activeCloudUserId = null; return; }
      const remote = await getCloudSave();
      const linkedUser = localStorage.getItem('codefire-cloud-owner-v1');
      this.activeCloudUserId = userId;
      if (remote?.save_json) {
        const localUpdatedAt = Date.parse(localStorage.getItem('codefire-save-updated-v1') ?? '');
        const remoteUpdatedAt = Date.parse(remote.updated_at);
        if (!isDevvitRuntime && linkedUser === userId && Number.isFinite(localUpdatedAt) && localUpdatedAt > remoteUpdatedAt) {
          await putCloudSave(this.save as unknown as Record<string, unknown>);
        } else {
          this.save = { ...loadSave(), ...remote.save_json } as Save;
        }
        this.save.unlockedArtIds = [...new Set([...(this.save.unlockedArtIds ?? []), ...this.save.cards.map(card => card.art)])];
        localStorage.setItem('codefire-cloud-owner-v1', userId);
      } else if (linkedUser && linkedUser !== userId) {
        resetSave();
        this.save = loadSave();
        refreshDaily(this.save);
        localStorage.setItem('codefire-cloud-owner-v1', userId);
        await putCloudSave(this.save as unknown as Record<string, unknown>);
      } else {
        localStorage.setItem('codefire-cloud-owner-v1', userId);
        await putCloudSave(this.save as unknown as Record<string, unknown>);
      }
      refreshDaily(this.save);
      persist(this.save);
      await putCloudSave(this.save as unknown as Record<string, unknown>);
      this.render();
      this.onlineMessage('Progress synced to your account.');
    } catch (e) {
      this.onlineMessage(`Cloud sync unavailable; this device still has your local save. ${e instanceof Error ? e.message : ''}`.trim());
    } finally {
      this.accountSyncing = false;
    }
  }

  private queueCloudSave(): void {
    if (!this.activeCloudUserId || !isOnlineConfigured) return;
    window.clearTimeout(this.cloudSaveTimer);
    this.cloudSaveTimer = window.setTimeout(() => {
      void putCloudSave(this.save as unknown as Record<string, unknown>).then(() => {
        this.cloudSaveWarningShown = false;
      }).catch(() => {
        if (!this.cloudSaveWarningShown) this.toast('Cloud save paused · local progress is safe');
        this.cloudSaveWarningShown = true;
      });
    }, 50);
  }

  private showAlbum(): void {
    this.stopCardMarketLive();
    this.root.classList.remove('hidden');
    this.el('#menu-screen').classList.add('screen-hidden');
    this.el('#daily-screen').classList.add('screen-hidden');
    this.el('#practice-screen').classList.add('screen-hidden');
    this.el('#album-screen').classList.remove('screen-hidden');
    this.render();
    cancelAnimationFrame(this.raf);
  }

  private async renderRanks(mode: 'practice' | 'daily'): Promise<void> {
    this.activeRankMode = mode;
    const requestId = ++this.rankRequestId;
    const target = this.el('#online-ranks');
    target.textContent = 'Loading global rankings…';
    if (!isOnlineConfigured) { target.textContent = 'Supabase is not configured. Restart Vite after adding the project URL and publishable key.'; return; }
    try {
      const rows = mode === 'practice' ? await getPracticeRanks() : await getDailyRanks();
      if (requestId !== this.rankRequestId) return;
      this.el('#rank-updated').textContent = `LIVE · updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      target.replaceChildren();
      if (!rows.length) { target.textContent = 'No ranked scores yet. Be the first to post a result.'; return; }
      rows.forEach((row, index) => {
        const line = document.createElement('div'); line.className = 'online-rank-row';
        const rank = document.createElement('b'); rank.textContent = String(index + 1).padStart(2, '0');
        const name = document.createElement('span'); name.textContent = row.username;
        const score = document.createElement('strong');
        score.textContent = 'level' in row ? `LV ${row.level} · ${row.total_score} PTS` : `${row.score} PTS`;
        line.append(rank, name, score); target.append(line);
      });
    } catch (e) { if (requestId === this.rankRequestId) target.textContent = e instanceof Error ? e.message : 'Could not load rankings.'; }
  }

  private el<T extends HTMLElement = HTMLElement>(sel: string): T {
    return this.root.querySelector(sel) as T;
  }

  private commit(): void {
    persist(this.save);
    this.queueCloudSave();
    this.render();
  }

  private onClick(e: Event): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const { action, index, id } = btn.dataset;
    if (this.accountSyncing && ['menu-daily', 'menu-practice', 'album', 'start-practice', 'play', 'sellcode', 'sellcard', 'buy', 'market-list-card', 'market-cancel-card', 'market-buy-card', 'market-buy-daily', 'market-claim-free'].includes(action ?? '')) {
      this.toast('Restoring your saved progress…');
      return;
    }
    switch (action) {
      case 'menu-daily':
        this.showDaily();
        break;
      case 'menu-practice':
        this.showPractice();
        break;
      case 'album':
        this.showAlbum();
        break;
      case 'online':
      case 'account':
        this.showOnline();
        break;
      case 'leaderboards':
        this.showLeaderboards();
        break;
      case 'online-close':
      case 'account-close':
        this.el('#account-panel').classList.add('screen-hidden');
        break;
      case 'leaderboard-close':
        this.el('#leaderboard-panel').classList.add('screen-hidden');
        window.clearInterval(this.rankRefreshTimer);
        break;
      case 'player-select':
        if (btn.dataset.userId) void this.showPlayerProfile(btn.dataset.userId);
        break;
      case 'online-signup':
        void this.onlineSignUp();
        break;
      case 'online-signin':
        void this.onlineSignIn();
        break;
      case 'online-signout':
        void this.onlineSignOut();
        break;
      case 'online-profile':
        void this.refreshOnlineProfile();
        break;
      case 'online-rename':
        void this.onlineRename();
        break;
      case 'rank-practice':
        void this.renderRanks('practice');
        break;
      case 'rank-daily':
        void this.renderRanks('daily');
        break;
      case 'refresh-ranks': {
        const refreshButton = this.el<HTMLButtonElement>('#refresh-ranks');
        refreshButton.disabled = true;
        refreshButton.textContent = '↻  REFRESHING RANKINGS…';
        void this.renderRanks(this.activeRankMode).finally(() => {
          refreshButton.disabled = false;
          refreshButton.textContent = '↻  REFRESH RANKINGS';
        });
        break;
      }
      case 'level-down': {
        const input = this.el<HTMLInputElement>('#practice-level');
        input.value = String(Math.max(1, (Number(input.value) || 1) - 1));
        break;
      }
      case 'level-up': {
        const input = this.el<HTMLInputElement>('#practice-level');
        input.value = String(Math.min(999, (Number(input.value) || 1) + 1));
        break;
      }
      case 'level-preset':
        this.el<HTMLInputElement>('#practice-level').value = String(Math.max(1, Math.min(999, Number(btn.dataset.level) || 1)));
        break;
      case 'start-practice': {
        const input = this.el<HTMLInputElement>('#practice-level');
        const level = Math.max(1, Math.min(999, Math.floor(Number(input.value) || 1)));
        input.value = String(level);
        const code = newBoardCode(mulberry32(hashString(`${this.save.playerId}|practice|${level}|${Date.now()}`)));
        this.hide();
        this.cb.onPlay(code, 'practice', level);
        break;
      }
      case 'back-menu':
        this.showMenu();
        break;
      case 'exit':
        this.el('#menu-screen').innerHTML = `
          <div class="menu-content exit-content">
            <div class="menu-mark">✦</div>
            <h1 class="menu-title">SIGNAL PAUSED</h1>
            <p class="menu-copy">Thanks for playing Mine_Decipher. You can safely close this browser tab.</p>
            <button class="menu-button primary" data-action="back-menu">RETURN TO MENU</button>
          </div>`;
        try { window.close(); } catch { /* Browsers may block closing tabs they did not open. */ }
        break;
      case 'play': {
        const code = playCode(this.save, Number(index));
        if (!code) return;
        this.commit();
        this.hide();
        this.cb.onPlay(code, 'daily');
        break;
      }
      case 'sellcode':
        sellCode(this.save, Number(index));
        this.toast(`+${CODE_SELL_PRICE} COINS`);
        this.commit();
        break;
      case 'sellcard': {
        const price = sellCard(this.save, id ?? '');
        if (price) this.toast(`+${price} COINS`);
        this.commit();
        break;
      }
      case 'buy':
        this.toast(BUY_MSG[buyListing(this.save, id ?? '')]);
        this.commit();
        break;
      case 'market-list-card':
        void this.marketListCard(id ?? '', btn.dataset.priceInput ?? '');
        break;
      case 'market-cancel-card':
        void this.marketCancelCard(id ?? '');
        break;
      case 'market-buy-card':
        void this.marketBuyCard(id ?? '');
        break;
      case 'market-buy-daily':
        void this.marketBuyDailyCard(Number(btn.dataset.slot));
        break;
      case 'market-claim-free':
        void this.marketClaimFreeCard();
        break;
    }
  }

  private localDailyMarket(): DailyCardMarket {
    const today = dateKey(new Date());
    const curatorCards = CARD_CATALOG.filter(card => card.rarity === 'BASIC' || card.rarity === 'COMMON' || card.rarity === 'UNCOMMON');
    const stock = shuffle(mulberry32(hashString(`curator|${today}`)), [...curatorCards]).slice(0, 4);
    const free = curatorCards[hashString(`free-card|${today}`) % curatorCards.length];
    return {
      date: today,
      free_card: { art: free.art, rarity: free.rarity, shop_price: 0 },
      free_claimed: this.save.freeCardDate === today,
      shop: stock.map((item, slot) => ({ slot, art: item.art, rarity: item.rarity, price: ({ BASIC: 20, COMMON: 45, UNCOMMON: 85, RARE: 150, LEGENDARY: 240 } as const)[item.rarity], seller: 'ARCADE CURATOR', bought: this.save.dailyShopDate === today && this.save.dailyShopBoughtSlots.includes(slot) }))
    };
  }

  private async refreshCardMarket(): Promise<void> {
    const requestId = ++this.marketRequestId;
    const free = this.el('#market-free-card');
    const stock = this.el('#market-curator-stock');
    const playerMarket = this.el('#market-player-listings');
    if (!isOnlineConfigured) {
      this.renderCardMarket(this.localDailyMarket(), this.save.playerCardListings, null);
      return;
    }
    free.innerHTML = '<p class="note">Loading today’s free card…</p>';
    stock.innerHTML = '<p class="note">Loading daily stock…</p>';
    playerMarket.innerHTML = '<p class="note">Checking player listings…</p>';
    try {
      const [daily, listings] = await Promise.all([getDailyCardMarket(), getCardMarketListings()]);
      if (requestId !== this.marketRequestId) return;
      this.renderCardMarket(daily, listings, this.activeCloudUserId ?? null);
    } catch (error) {
      if (requestId !== this.marketRequestId) return;
      free.innerHTML = '<p class="note">The daily card market is temporarily offline.</p>';
      stock.innerHTML = '<p class="note">Reconnect to refresh the curator’s stock.</p>';
      playerMarket.innerHTML = `<p class="note">${this.escapeHtml(error instanceof Error ? error.message : 'Could not load player listings.')}</p>`;
    }
  }

  private renderCardMarket(daily: DailyCardMarket, listings: CardMarketListing[] | PlayerCardListing[], userId: string | null): void {
    const freeArt = daily.free_card.art;
    const freeImage = CARD_IMAGE_PATH[freeArt];
    const freeAction = daily.free_claimed ? '<button disabled>CLAIMED TODAY</button>'
      : isOnlineConfigured && !userId ? '<button data-action="account">SIGN IN TO CLAIM</button>'
      : '<button data-action="market-claim-free">CLAIM FREE CARD</button>';
    this.el('#market-free-card').innerHTML = `<div class="market-offer-row free-card-offer">${freeImage ? `<img class="market-card-thumb" src="${freeImage}" alt="" loading="lazy">` : '<span class="market-card-placeholder">✦</span>'}<div class="market-offer-copy"><strong>FREE DAILY CARD</strong><span>${this.escapeHtml(cardArtTitle(freeArt))} · ${daily.free_card.rarity}</span><small>One free card per player each UTC day.</small></div>${freeAction}</div>`;
    this.el('#market-curator-stock').innerHTML = daily.shop.map(offer => {
      const image = CARD_IMAGE_PATH[offer.art];
      const action = offer.bought ? '<button disabled>CLAIMED TODAY</button>'
        : isOnlineConfigured && !userId ? `<button data-action="account">SIGN IN TO BUY</button>`
        : `<button data-action="market-buy-daily" data-slot="${offer.slot}">BUY · ${offer.price}</button>`;
      return `<div class="market-offer-row">${image ? `<img class="market-card-thumb" src="${image}" alt="" loading="lazy">` : '<span class="market-card-placeholder">✦</span>'}<div class="market-offer-copy"><strong>${this.escapeHtml(cardArtTitle(offer.art))}</strong><span>${offer.rarity} · ${this.escapeHtml(offer.seller)}</span></div><b class="market-price">${offer.price} COINS</b>${action}</div>`;
    }).join('');
    const eligibleListings = listings.filter(listing => ('card_json' in listing ? listing.card_json : listing.card).rarity !== 'LEGENDARY');
    if (!eligibleListings.length) {
      this.el('#market-player-listings').innerHTML = '<p class="note">No player cards are listed right now. List one from your collection to open a trade.</p>';
      return;
    }
    this.el('#market-player-listings').innerHTML = eligibleListings.map(listing => {
      const remote = 'seller_id' in listing;
      const card = remote ? listing.card_json : listing.card;
      const seller = remote ? listing.seller : listing.seller;
      const own = remote ? listing.seller_id === userId : true;
      const image = CARD_IMAGE_PATH[card.art];
      const action = own
        ? `<button class="ghost" data-action="market-cancel-card" data-id="${listing.id}">CANCEL LISTING</button>`
        : userId
          ? `<button data-action="market-buy-card" data-id="${listing.id}">BUY · ${listing.price}</button>`
          : '<button data-action="account">SIGN IN TO TRADE</button>';
      return `<div class="market-offer-row player-market-offer">${image ? `<img class="market-card-thumb" src="${image}" alt="" loading="lazy">` : '<span class="market-card-placeholder">✦</span>'}<div class="market-offer-copy"><strong>${this.escapeHtml(cardArtTitle(card.art))}</strong><span>${card.rarity} · ${this.escapeHtml(seller)}${own ? ' · YOUR LISTING' : ''}</span></div><b class="market-price">${listing.price} COINS</b>${action}</div>`;
    }).join('');
  }

  private startCardMarketLive(): void {
    if (!isOnlineConfigured) return;
    if (!this.stopMarketSubscription) this.stopMarketSubscription = subscribeToCardMarket(() => {
        if (!this.el('#daily-screen').classList.contains('screen-hidden')) void this.refreshCardMarket();
      });
    window.clearInterval(this.marketRefreshTimer);
    this.marketRefreshTimer = window.setInterval(() => {
      if (!this.el('#daily-screen').classList.contains('screen-hidden')) void this.refreshCardMarket();
    }, 20000);
  }

  private stopCardMarketLive(): void {
    this.stopMarketSubscription?.();
    this.stopMarketSubscription = undefined;
    window.clearInterval(this.marketRefreshTimer);
    this.marketRefreshTimer = 0;
  }

  private async marketListCard(cardId: string, priceInputId: string): Promise<void> {
    const price = Number((document.getElementById(priceInputId) as HTMLInputElement | null)?.value);
    if (!Number.isSafeInteger(price) || price < 1 || price > 50000) { this.toast('Choose a price from 1 to 50000 coins.'); return; }
    const card = this.save.cards.find(item => item.id === cardId);
    if (!card) { this.toast('That card is no longer in your collection.'); this.render(); return; }
    if (card.rarity === 'LEGENDARY') { this.toast('LEGENDARY CARDS CANNOT BE TRADED IN THE MARKET'); return; }
    if (isOnlineConfigured) {
      if (!this.activeCloudUserId) { this.toast('Sign in to trade cards with players.'); return; }
      try {
        window.clearTimeout(this.cloudSaveTimer);
        await putCloudSave(this.save as unknown as Record<string, unknown>);
        await listMarketCard(cardId, price);
        await this.reloadCloudSave();
        this.toast('CARD LISTED FOR PLAYERS');
        await this.refreshCardMarket();
      } catch (error) { this.toast(error instanceof Error ? error.message : 'Could not list that card.'); }
      return;
    }
    this.save.cards = this.save.cards.filter(item => item.id !== cardId);
    this.save.playerCardListings.push({ id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, seller: 'LOCAL PLAYER', card, price, createdAt: Date.now() });
    this.commit();
    this.toast('CARD LISTED IN THIS LOCAL MARKET');
    await this.refreshCardMarket();
  }

  private async marketCancelCard(listingId: string): Promise<void> {
    if (isOnlineConfigured) {
      if (!this.activeCloudUserId) { this.toast('Sign in to manage your listings.'); return; }
      try {
        window.clearTimeout(this.cloudSaveTimer);
        await cancelMarketCard(listingId);
        await this.reloadCloudSave();
        this.toast('LISTING CANCELLED · CARD RETURNED');
        await this.refreshCardMarket();
      } catch (error) { this.toast(error instanceof Error ? error.message : 'Could not cancel that listing.'); }
      return;
    }
    const listing = this.save.playerCardListings.find(item => item.id === listingId);
    if (!listing) return;
    this.save.playerCardListings = this.save.playerCardListings.filter(item => item.id !== listingId);
    this.save.cards.push(listing.card);
    this.commit();
    this.toast('LISTING CANCELLED · CARD RETURNED');
    await this.refreshCardMarket();
  }

  private async marketBuyCard(listingId: string): Promise<void> {
    if (!this.activeCloudUserId) { this.toast('Sign in to buy from another player.'); return; }
    try {
      window.clearTimeout(this.cloudSaveTimer);
      await buyMarketCard(listingId);
      await this.reloadCloudSave();
      this.toast('CARD TRADE COMPLETE');
      await this.refreshCardMarket();
    } catch (error) { this.toast(error instanceof Error ? error.message : 'Trade could not be completed.'); }
  }

  private async marketBuyDailyCard(slot: number): Promise<void> {
    if (isOnlineConfigured) {
      if (!this.activeCloudUserId) { this.toast('Sign in to buy from the daily market.'); return; }
      try {
        window.clearTimeout(this.cloudSaveTimer);
        await buyDailyMarketCard(slot);
        await this.reloadCloudSave();
        this.toast('DAILY MARKET CARD ADDED');
        await this.refreshCardMarket();
      } catch (error) { this.toast(error instanceof Error ? error.message : 'Could not buy that card.'); }
      return;
    }
    const market = this.localDailyMarket();
    const offer = market.shop.find(item => item.slot === slot);
    if (!offer || offer.bought) { this.toast('That daily card has already been claimed.'); return; }
    if (this.save.coins < offer.price) { this.toast('Not enough coins for this card.'); return; }
    this.save.coins -= offer.price;
    this.save.cards.push(this.marketCard(offer.art, offer.rarity, `daily-shop-${market.date}-${slot}-${this.save.playerId}`, `SHOP${market.date.replace(/-/g, '').slice(2)}`));
    this.save.dailyShopBoughtSlots.push(slot);
    if (!this.save.unlockedArtIds.includes(offer.art)) this.save.unlockedArtIds.push(offer.art);
    this.commit();
    this.toast('DAILY MARKET CARD ADDED');
    await this.refreshCardMarket();
  }

  private async marketClaimFreeCard(): Promise<void> {
    const today = dateKey(new Date());
    if (isOnlineConfigured) {
      if (!this.activeCloudUserId) { this.toast('Sign in to claim your daily card.'); return; }
      try {
        window.clearTimeout(this.cloudSaveTimer);
        await claimFreeDailyCard();
        await this.reloadCloudSave();
        this.toast('FREE DAILY CARD ADDED TO YOUR COLLECTION');
        await this.refreshCardMarket();
      } catch (error) { this.toast(error instanceof Error ? error.message : 'Could not claim today’s card.'); }
      return;
    }
    if (this.save.freeCardDate === today) { this.toast('YOUR FREE CARD IS ALREADY CLAIMED TODAY'); return; }
    const offer = this.localDailyMarket().free_card;
    this.save.cards.push(this.marketCard(offer.art, offer.rarity, `daily-free-${today}-${this.save.playerId}`, `FREE${today.replace(/-/g, '').slice(2)}`));
    this.save.freeCardDate = today;
    if (!this.save.unlockedArtIds.includes(offer.art)) this.save.unlockedArtIds.push(offer.art);
    this.commit();
    this.toast('FREE DAILY CARD ADDED TO YOUR COLLECTION');
    await this.refreshCardMarket();
  }

  private marketCard(art: ArtId, rarity: Rarity, id: string, code: string): Card {
    return { id, rarity, format: 'ASCII', code, closeness: 100, pattern: 100, art, createdAt: Date.now() };
  }

  private async reloadCloudSave(): Promise<void> {
    const remote = await getCloudSave();
    if (!remote?.save_json) throw new Error('The updated cloud save could not be loaded.');
    this.save = { ...loadSave(), ...remote.save_json } as Save;
    this.save.playerCardListings ??= [];
    this.save.dailyShopBoughtSlots ??= [];
    this.save.unlockedArtIds = [...new Set([...(this.save.unlockedArtIds ?? []), ...this.save.cards.map(card => card.art)])];
    refreshDaily(this.save);
    persist(this.save);
    this.render();
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  }

  private render(): void {
    const s = this.save;
    const theme = getDailyTheme();
    this.root.dataset.dayTheme = theme.id;
    this.el('#daily-theme-badge').textContent = `${theme.name.toUpperCase()} · ${theme.scene.toUpperCase()}`;
    this.el('#stats').innerHTML =
      `<span>COINS ${s.coins}</span><span>CARDS ${s.cards.length}</span><span>CODES ${s.codes.length}/${MAX_CODES}</span>`;
    this.el('#codes-note').textContent =
      `Daily allowance: ${DAILY_CODES} new codes. ` +
      (s.codes.length === 0 ? 'Daily limit reached. Buy codes on the market or come back tomorrow.' : 'Solve a code to earn coins and a card.');
    this.el('#codes').innerHTML = s.codes.length
      ? s.codes.map((c, i) =>
          `<div class="row"><span class="tag">${c.format}</span><code>${formatCode(c.code)}</code><span class="grow"></span>` +
          `<button data-action="play" data-index="${i}">PLAY</button>` +
          `<button class="ghost" data-action="sellcode" data-index="${i}">SELL ${CODE_SELL_PRICE}</button></div>`).join('')
      : '<p class="note">No codes in your bag.</p>';

    this.el('#collection-note').textContent =
      RARITY_ORDER.map(r => `${r} ${s.cards.filter(c => c.rarity === r).length}`).join('  ·  ');
    this.el('#collection').innerHTML = s.cards.length
      ? [...s.cards].reverse().map(c => {
          const color = RARITY_COLOR[c.rarity];
          return this.cardMarkup(c);
        }).join('')
      : '<p class="note">No cards yet. Solve a code to start your collection.</p>';

    const catalogArts = new Set(CARD_CATALOG.map(card => card.art));
    const unlockedArts = new Set((s.unlockedArtIds ?? s.cards.map(card => card.art)).filter(art => catalogArts.has(art)));
    let catalog = [...CARD_CATALOG];
    if (this.albumSortMode === 'random') {
      const position = new Map(this.albumRandomOrder.map((art, index) => [art, index]));
      catalog.sort((a, b) => (position.get(a.art) ?? 0) - (position.get(b.art) ?? 0));
    }
    else catalog.sort((a, b) => {
      const rarityDifference = RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity);
      const orderedDifference = this.albumSortMode === 'high-to-low' ? rarityDifference : -rarityDifference;
      return orderedDifference || a.title.localeCompare(b.title);
    });
    this.el('#album').innerHTML = catalog.map(entry => this.albumCardMarkup(
      entry.art, entry.rarity, CARD_CATALOG.findIndex(card => card.art === entry.art) + 1, unlockedArts.has(entry.art), s.cards.filter(card => card.art === entry.art)
    )).join('');
    this.el('#album-count').textContent = `${unlockedArts.size} / ${CARD_CATALOG.length} DESIGNS DISCOVERED`;
    this.el('#album-rarities').textContent = RARITY_ORDER.map(r => {
      const discovered = CARD_CATALOG.filter(c => c.rarity === r && unlockedArts.has(c.art)).length;
      const total = CARD_CATALOG.filter(c => c.rarity === r).length;
      return `${r} ${discovered}/${total}`;
    }).join('  ·  ');
    this.el('#album-discovery-count').textContent = `${s.cards.length} CARDS IN YOUR COLLECTION`;
    this.el<HTMLSelectElement>('#album-sort').value = this.albumSortMode;
    this.el('#album-menu-summary').textContent = `${unlockedArts.size}/${CARD_CATALOG.length} designs · ${s.coins} coins`;

    this.root.querySelectorAll<HTMLCanvasElement>('canvas.art').forEach(cv => {
      const card = s.cards.find(c => c.id === cv.dataset.cardId);
      const art = card?.art ?? cv.dataset.artId as ArtId | undefined;
      const rarity = card?.rarity ?? cv.dataset.rarity as Rarity | undefined;
      if (art && rarity) drawPixels(cv, drawArt(art, mulberry32(hashString(card?.id ?? art)), RARITY_COLOR[rarity]));
    });

    this.el('#market').innerHTML = s.listings.length
      ? s.listings.map(l =>
          `<div class="row"><span class="tag">????</span><code>????-????</code><span class="grow"></span>` +
          `<span>${l.price} coins</span><button data-action="buy" data-id="${l.id}">BUY</button></div>`).join('')
      : '<p class="note">The market is empty today.</p>';

    this.updateFireLabel();
  }

  private cardMarkup(c: Card, album = false): string {
    const color = RARITY_COLOR[c.rarity];
    const edition = c.id.slice(-4).toUpperCase();
    const image = CARD_IMAGE_PATH[c.art];
    const artwork = image
      ? `<img class="card-art-image" src="${image}" alt="Pixel art: ${cardArtTitle(c.art)}" loading="lazy" />`
      : `<canvas class="art" width="128" height="128" data-card-id="${c.id}" aria-label="Pixel art: ${cardArtTitle(c.art)}"></canvas>`;
    return `<article class="card collectible-card rarity-${c.rarity.toLowerCase()}${album ? ' album-card' : ''}" style="--rarity-color:${color}">` +
      `<div class="card-topline"><span class="rar">${c.rarity}</span><span class="card-edition">NO. ${edition}</span></div>` +
      `<div class="card-art-wrap">${artwork}</div>` +
      `<h3 class="card-title">${cardArtTitle(c.art)}</h3>` +
      `<div class="key">${c.format} ${formatCode(c.code)}</div>` +
      `<div class="note">${c.closeness}% close · pattern ${c.pattern}</div>` +
      `${c.rarity === 'LEGENDARY' ? '<div class="note">LEGENDARY · NOT MARKET-TRADEABLE</div>' : `<div class="card-market-controls"><label>ASK<input id="market-ask-${c.id}" type="number" min="1" max="50000" step="1" value="${CARD_RESALE[c.rarity]}" aria-label="Asking price in coins" /></label><button class="ghost" data-action="market-list-card" data-id="${c.id}" data-price-input="market-ask-${c.id}">LIST</button></div>`}` +
      `<button class="ghost" data-action="sellcard" data-id="${c.id}">SELL ${CARD_RESALE[c.rarity]}</button></article>`;
  }

  private albumCardMarkup(art: ArtId, rarity: Rarity, edition: number, unlocked: boolean, copies: Card[]): string {
    const color = RARITY_COLOR[rarity];
    const owned = copies[0];
    const title = unlocked ? cardArtTitle(art) : 'UNKNOWN MASTERPIECE';
    const copyText = !unlocked ? 'LOCKED · EARN THIS RARITY TO REVEAL' : owned
      ? `${copies.length > 1 ? `${copies.length} COPIES · ` : ''}${owned.format} ${formatCode(owned.code)}`
      : 'DISCOVERED · CARD TRADED';
    const sellButton = owned
      ? `<button class="ghost" data-action="sellcard" data-id="${owned.id}">SELL ${CARD_RESALE[rarity]}</button>`
      : '';
    const image = CARD_IMAGE_PATH[art];
    const artwork = image
      ? `<img class="card-art-image" src="${image}" alt="${unlocked ? cardArtTitle(art) : `Locked ${rarity} card artwork`}" loading="lazy" />`
      : `<canvas class="art" width="128" height="128" data-art-id="${art}" data-rarity="${rarity}" ${owned ? `data-card-id="${owned.id}"` : ''} aria-label="${unlocked ? cardArtTitle(art) : `Locked ${rarity} card artwork`}"></canvas>`;
    return `<article class="card collectible-card album-card rarity-${rarity.toLowerCase()} ${unlocked ? 'is-unlocked' : 'is-locked'}" style="--rarity-color:${color}">` +
      `<div class="card-topline"><span class="rar">${rarity}</span><span class="card-edition">${String(edition).padStart(2, '0')} / ${CARD_CATALOG.length}</span></div>` +
      `<div class="card-art-wrap">${artwork}${unlocked ? '' : '<span class="card-lock-mark" aria-label="Locked">LOCKED</span>'}</div>` +
      `<h3 class="card-title">${title}</h3><div class="key">${unlocked ? copyText : '??? · ???'}</div>` +
      `${unlocked ? `<div class="note">${owned ? `${owned.closeness}% close · pattern ${owned.pattern}` : 'Design discovered and preserved in your album.'}</div>${owned ? `${rarity === 'LEGENDARY' ? '<div class="note">LEGENDARY · NOT MARKET-TRADEABLE</div>' : `<div class="card-market-controls"><label>ASK<input id="market-ask-${owned.id}" type="number" min="1" max="50000" step="1" value="${CARD_RESALE[rarity]}" aria-label="Asking price in coins" /></label><button class="ghost" data-action="market-list-card" data-id="${owned.id}" data-price-input="market-ask-${owned.id}">LIST</button></div>`}${sellButton}` : ''}` : '<div class="locked-hint">SOLVE DAILY CODES TO DISCOVER</div>'}</article>`;
  }

  private fireState(): { dayFrac: number; heat: number } {
    const dayFrac = Math.min(1, Math.max(0, (Date.now() - this.save.lastLoginAt) / DAY_MS));
    return { dayFrac, heat: Math.max(0.12, 1 - dayFrac * 0.88) };
  }

  private updateFireLabel(): void {
    const { heat } = this.fireState();
    const burnMs = Math.max(0, this.save.lastLoginAt + DAY_MS - Date.now());
    const seconds = Math.ceil(burnMs / 1000);
    const countdown = `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    const label = heat >= 0.7 ? 'Burning bright'
      : heat >= 0.4 ? 'Fading as the day goes on'
      : heat > 0 ? 'Embers. Log in tomorrow to add a stick.' : 'Torch burned out · return to relight it.';
    const logs = Math.min(this.save.streak, MAX_LOGS);
    const today = new Date();
    const activeDays = Math.min(this.save.streak, 7);
    const todayKey = `${today.getUTCFullYear()}-${today.getUTCMonth()}-${today.getUTCDate()}`;
    const week = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 6 + i));
      const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}-${date.getUTCDate()}`;
      const active = i >= 7 - activeDays;
      const current = key === todayKey;
      const day = date.toLocaleDateString('en', { weekday: 'narrow', timeZone: 'UTC' });
      return `<span class="streak-day${active ? ' is-active' : ''}${current ? ' is-today' : ''}" title="${date.toISOString().slice(0, 10)}${active ? ' — streak day' : ''}" aria-label="${day}${active ? ', complete' : ', missed'}">${day}</span>`;
    }).join('');
    this.el('#fire-info').innerHTML =
      `<div class="streak-summary"><b>Day ${this.save.streak} streak</b><span>${label}</span></div>` +
      `<div class="streak-week" aria-label="Last seven days">${week}</div>` +
      `<span class="note">${logs} day${logs === 1 ? '' : 's'} in the fire</span>` +
      `<span class="torch-countdown">${burnMs ? `STICK BURNS OUT IN ${countdown}` : 'STICK FULLY BURNED OUT'}</span>`;
  }

  private drawFire(): void {
    const ctx = this.fire.getContext('2d');
    if (!ctx) return;
    const W = this.fire.width, H = this.fire.height;
    const { dayFrac, heat } = this.fireState();
    const logs = Math.min(this.save.streak, MAX_LOGS);

    ctx.clearRect(0, 0, W, H);
    const theme = getDailyTheme();
    const rgb = theme.accent.match(/[0-9a-f]{2}/gi)?.map(part => parseInt(part, 16)) ?? [255, 140, 50];
    const glow = ctx.createRadialGradient(W / 2, H * 0.58, 2, W / 2, H * 0.58, H * 0.5);
    glow.addColorStop(0, `rgba(${rgb.join(',')},${0.42 * heat})`);
    glow.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // One upright stick burns from its tip to its base over exactly 24 hours.
    const center = W / 2, base = H - 12, stickHeight = H * 0.68, top = base - stickHeight;
    for (let i = 0; i < Math.max(0, logs - 1); i++) {
      const pileX = 8 + (i % 3) * 19, pileY = H - 9 - Math.floor(i / 3) * 6;
      ctx.fillStyle = '#392b28'; ctx.fillRect(pileX, pileY, 17, 4);
      ctx.fillStyle = '#70503a'; ctx.fillRect(pileX + 2, pileY, 8, 2);
    }
    ctx.fillStyle = '#261e1b'; ctx.fillRect(center - 5, top, 10, stickHeight);
    ctx.fillStyle = '#68452e'; ctx.fillRect(center - 3, top + 3, 6, stickHeight - 5);
    const unburnedHeight = stickHeight * (1 - dayFrac);
    const burnTipY = base - unburnedHeight;
    if (unburnedHeight > 0) {
      ctx.fillStyle = '#a86b39'; ctx.fillRect(center - 4, burnTipY, 8, unburnedHeight);
      ctx.fillStyle = '#d19859'; ctx.fillRect(center - 1, burnTipY, 2, unburnedHeight);
    }
    ctx.fillStyle = '#171719'; ctx.fillRect(center - 5, Math.max(top, burnTipY - 3), 10, 4);
    let tipX = center, tipY = Math.max(top + 2, burnTipY - 2);

    // Tiny stepped flame follows today's palette and shrinks as the stick burns down.
    if (heat > 0.015 && dayFrac < 0.995) {
      const flameHeight = Math.max(3, Math.round(5 + heat * 12));
      const wobble = Math.round(Math.sin(Date.now() / 150) * 2);
      const rgb = theme.accent.match(/[0-9a-f]{2}/gi)?.map(part => parseInt(part, 16)) ?? [255, 140, 50];
      ctx.fillStyle = `rgba(${rgb.join(',')},${0.55 + heat * 0.35})`;
      ctx.fillRect(center - 2 + wobble, tipY - flameHeight, 4, flameHeight);
      ctx.fillRect(center - 4 + wobble, tipY - flameHeight + 3, 2, Math.max(2, flameHeight - 5));
      ctx.fillStyle = theme.secondary;
      ctx.fillRect(center - 1 + wobble, tipY - flameHeight + 2, 2, Math.max(2, flameHeight - 6));
    }

    if (dayFrac < 0.98) {
      const spawn = heat > 0.5 ? 3 : 1;
      for (let k = 0; k < spawn; k++) {
        this.sparks.push({
          x: tipX + (Math.random() - 0.5) * 10,
          y: tipY,
          vx: (Math.random() - 0.5) * 0.35,
          vy: -(0.5 + Math.random() * 0.8) * (0.5 + heat * 0.5),
          life: 1,
          size: (1 + Math.random() * 2) * (0.5 + heat * 0.5)
        });
      }
    }
    for (const p of this.sparks) {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.02;
      p.size *= 0.98;
    }
    this.sparks = this.sparks.filter(p => p.life > 0);
    for (const p of this.sparks) {
      ctx.globalAlpha = Math.max(0, p.life) * (0.3 + heat * 0.7);
      ctx.fillStyle = p.life > 0.55 ? theme.secondary : theme.accent;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(p.size)), Math.max(1, Math.round(p.size)));
    }
    ctx.globalAlpha = 1;
  }

  private toast(msg: string): void {
    const el = this.el('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800);
  }
}
