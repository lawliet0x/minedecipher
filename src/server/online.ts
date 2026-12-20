import { createHash, randomUUID } from 'node:crypto';
import type { redis } from '@devvit/web/server';

type Redis = Pick<typeof redis, 'get' | 'watch' | 'hGetAll' | 'zRange'>;
type Tx = Awaited<ReturnType<Redis['watch']>>;
type Identity = { userId?: string; subredditId?: string; username?: string };
type Profile = { id: string; username: string; avatar_url: null };
type Card = { id: string; art: string; rarity: string; format: string; code: string; closeness: number; pattern: number; createdAt: number };
type Save = Record<string, unknown> & { coins: number; cards: Card[]; unlockedArtIds: string[] };
type Player = { profile: Profile; save?: Save; updated_at?: string; clears: Record<string, number>; daily?: { date: string; score: number; submitted_at: string }; claims?: { date: string; free?: Card; bought: number[] }; listed: string[]; escrow?: Record<string, string> };
type Listing = { id: string; seller_id: string; card_json: Card; price: number; created_at: string };
const catalog: Array<{ art: string; rarity: string; shop_price: number }> = [
  ...['ashen-spire','hollow-king','solar-guardian'].map(art => ({ art, rarity: 'LEGENDARY', shop_price: 240 })),
  ...['moonfall-keep','last-stand','crimson-bonsai','ember-saint','deepstone-grotto'].map(art => ({ art, rarity: 'RARE', shop_price: 150 })),
  ...['magma-river','starbloom-tree','cosmic-silhouette','blue-hour-galaxy'].map(art => ({ art, rarity: 'UNCOMMON', shop_price: 85 })),
  ...['last-light','ivy-window'].map(art => ({ art, rarity: 'COMMON', shop_price: 45 })),
  { art: 'western-solitude', rarity: 'BASIC', shop_price: 20 }
];
const formats = ['ASCII', 'BINARY', 'HEX', 'DECIMAL', 'OCTAL'];
const MAX_BYTES = 200_000;
function obj(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function text(v: unknown, max = 160): string { if (typeof v !== 'string' || !v.length || v.length > max || /[\u0000-\u001f]/.test(v)) throw new Error('Invalid text parameter.'); return v; }
function integer(v: unknown, min: number, max: number): number { if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) throw new Error('Invalid numeric parameter.'); return v; }
function name(v: unknown): string { const s = typeof v === 'string' ? v.trim() : ''; if (!/^[A-Za-z0-9_]{3,18}$/.test(s)) throw new Error('Display name must be 3–18 letters, numbers or underscores.'); return s; }
function card(v: unknown): asserts v is Card {
  if (!obj(v)) throw new Error('Invalid card.');
  text(v.id); text(v.code, 64);
  if (!catalog.some(c => c.art === v.art && c.rarity === v.rarity) || !formats.includes(String(v.format))) throw new Error('Invalid card design.');
  if (typeof v.closeness !== 'number' || !Number.isFinite(v.closeness) || v.closeness < 0 || v.closeness > 100 || typeof v.pattern !== 'number' || !Number.isFinite(v.pattern) || v.pattern < 0 || v.pattern > 100) throw new Error('Invalid card stats.');
  integer(v.createdAt, 0, Number.MAX_SAFE_INTEGER);
}
export function validateSave(value: unknown): Save {
  if (!obj(value) || Buffer.byteLength(JSON.stringify(value)) > MAX_BYTES) throw new Error('Invalid or oversized cloud save.');
  integer(value.coins, 0, 2_000_000_000);
  if (!Array.isArray(value.cards) || value.cards.length > 500 || !Array.isArray(value.unlockedArtIds) || value.unlockedArtIds.length > catalog.length) throw new Error('Invalid collection.');
  value.cards.forEach(card);
  if (new Set(value.cards.map(c => c.id)).size !== value.cards.length || value.unlockedArtIds.some(a => !catalog.some(c => c.art === a))) throw new Error('Invalid collection identifiers.');
  for (const field of ['codes', 'listings', 'playerCardListings', 'dailyShopBoughtSlots']) if (!Array.isArray(value[field]) || (value[field] as unknown[]).length > (field === 'codes' ? 10 : field === 'playerCardListings' ? 500 : 4)) throw new Error('Invalid save arrays.');
  for (const c of value.codes as unknown[]) { if (!obj(c) || !formats.includes(String(c.format))) throw new Error('Invalid code.'); text(c.code, 64); }
  for (const l of value.listings as unknown[]) { if (!obj(l) || !obj(l.code) || !formats.includes(String(l.code.format))) throw new Error('Invalid code listing.'); text(l.id); text(l.seller,64); text(l.code.code,64); integer(l.price,1,50000); }
  for (const l of value.playerCardListings as unknown[]) { if (!obj(l)) throw new Error('Invalid card listing.'); text(l.id); text(l.seller,64); card(l.card); integer(l.price,1,50000); integer(l.createdAt,0,Number.MAX_SAFE_INTEGER); }
  for (const slot of value.dailyShopBoughtSlots as unknown[]) integer(slot,0,3);
  for (const field of ['streak', 'lastLoginAt', 'bestPracticeLevel']) integer(value[field], 0, Number.MAX_SAFE_INTEGER);
  for (const field of ['codesDate','lastLoginDate','marketDate','freeCardDate','dailyShopDate']) { if (typeof value[field] !== 'string' || !/^(|\d{4}-\d{2}-\d{2})$/.test(value[field] as string)) throw new Error('Invalid save date.'); }
  text(value.playerId, 160);
  return JSON.parse(JSON.stringify(value)) as Save;
}
function parse<T>(raw: string | undefined): T | undefined { return raw ? JSON.parse(raw) as T : undefined; }
function touch(p: Player, now: string): void { p.updated_at = new Date(Math.max(Date.parse(now), (p.updated_at ? Date.parse(p.updated_at) : 0)+1)).toISOString(); }
function requireSave(p: Player): Save { if (!p.save) throw new Error('Your cloud save is not ready. Sign in again and retry.'); return p.save; }
function addCard(s: Save, c: Card): void { if (s.cards.length >= 500) throw new Error('Your collection is full.'); if (s.cards.some(v => v.id === c.id)) throw new Error('This card is already in your collection.'); s.cards.push(c); if (!s.unlockedArtIds.includes(c.art)) s.unlockedArtIds.push(c.art); }
function practice(p: Player) { const levels = Object.keys(p.clears).map(Number); return { user_id: p.profile.id, username: p.profile.username, level: Math.max(0, ...levels), total_score: Object.values(p.clears).reduce((a,b) => a+b,0), levels_cleared: levels.length }; }

export function createOnlineService(db: Redis, who: () => Identity, clock: () => Date = () => new Date()) {
  function keys() { const id = who(); if (!id.subredditId) throw new Error('Open this game in a subreddit.'); const prefix = 'md:v1:' + id.subredditId + ':'; return { id, prefix, player: (uid: string) => prefix+'player:'+uid, listing: (lid: string) => prefix+'listing:'+lid, names: (n: string) => prefix+'name:'+n.toLowerCase(), profiles: prefix+'profiles', active: prefix+'active', ranks: prefix+'practice', daily: prefix+'daily:'+clock().toISOString().slice(0,10) }; }
  // WATCH precedes every read. All state and index writes commit together or not at all.
  async function atomic<T>(watched: string[], work: (read: <V>(key: string) => Promise<V | undefined>, write: (key: string, value: unknown) => void, queue: (cmd: (tx: Tx) => Promise<unknown>) => void) => Promise<T>): Promise<T> {
    for (let attempt=0; attempt<8; attempt++) {
      const tx = await db.watch(...watched); const writes = new Map<string,string>(); const cmds: Array<(t: Tx) => Promise<unknown>> = [];
      try {
        const result = await work(async <V>(key: string) => { if (!watched.includes(key)) throw new Error('Unwatched transaction read.'); return parse<V>(await db.get(key)); }, (key,value) => { if (!watched.includes(key)) throw new Error('Unwatched transaction write.'); writes.set(key,JSON.stringify(value)); }, cmd => cmds.push(cmd));
        await tx.multi(); for (const [key,value] of writes) await tx.set(key,value); for (const cmd of cmds) await cmd(tx);
        const output = await tx.exec();
        if (output && output.length === writes.size+cmds.length) return result;
      } catch (error) {
        await tx.discard().catch(() => undefined);
        // Devvit reports WATCH conflicts as an aborted transaction (or an empty EXEC response).
        if (!(error instanceof Error) || !/watch|transaction.*(abort|conflict)|aborted/i.test(error.message)) throw error;
      }
    }
    throw new Error('Another update is in progress. Please retry.');
  }
  return async function execute(action: string, payload: Record<string, unknown> = {}): Promise<unknown> {
    const k = keys(); const today = clock().toISOString().slice(0,10); const now = clock().toISOString(); const uid = k.id.userId;
    const current = uid ? parse<Player>(await db.get(k.player(uid))) : undefined;
    if (action === 'getCurrentUserId') return current?.profile.id ?? null;
    if (action === 'getProfile') return current?.profile ?? null;
    if (action === 'getCloudSave') return current?.save ? { user_id: uid, save_json: current.save, updated_at: current.updated_at } : null;
    if (action === 'signOut') return null;
    if (action === 'connect' || action === 'changeUsername') {
      if (!uid) throw new Error('Sign in to Reddit to connect your player profile.');
      if (action === 'connect' && current) return { ...current.profile, session: true };
      if (action === 'changeUsername' && !current) throw new Error('Connect your Reddit profile first.');
      const fallback = 'r_' + (k.id.username ?? 'player').replace(/[^A-Za-z0-9_]/g,'').slice(0,6) + '_' + createHash('sha256').update(uid).digest('hex').slice(0,8);
      const username = name(payload.username || fallback);
      const oldKey = current ? k.names(current.profile.username) : k.names(username);
      return atomic([...new Set([k.player(uid), k.names(username), oldKey])], async (read, write, queue) => {
        const p = await read<Player>(k.player(uid)); const owner = await read<string>(k.names(username));
        if (owner && owner !== uid) throw new Error('This display name is already taken.');
        if (p && p.profile.username.toLowerCase() !== (current?.profile.username.toLowerCase() ?? username.toLowerCase())) throw new Error('Profile changed. Please retry.');
        const value: Player = p ?? { profile: { id: uid, username, avatar_url: null }, clears: {}, listed: [] };
        value.profile.username = username; write(k.player(uid),value); write(k.names(username),uid);
        if (oldKey !== k.names(username)) queue(t => t.del(oldKey));
        queue(t => t.hSet(k.profiles, { [uid]: JSON.stringify(value.profile) }));
        if (!p) queue(t => t.zAdd(k.ranks,{ member: uid, score: 0 }));
        return action === 'connect' ? { ...value.profile, session: true } : null;
      });
    }
    if (action === 'findPlayers') {
      const needle = String(payload.search ?? '').replace(/[^A-Za-z0-9_]/g,'').slice(0,18).toLowerCase(); if (needle.length < 2) return [];
      return Object.values(await db.hGetAll(k.profiles)).map(s => JSON.parse(s) as Profile).filter(p => p.username.toLowerCase().includes(needle)).sort((a,b) => a.username.localeCompare(b.username)).slice(0,20);
    }
    if (action === 'getPracticeRanks' || action === 'getDailyRanks') {
      const rows = await db.zRange(action === 'getPracticeRanks' ? k.ranks : k.daily,0,99,{ reverse: true, by: 'rank' });
      const players = await Promise.all(rows.map(async r => parse<Player>(await db.get(k.player(r.member)))));
      const valid = players.filter((p): p is Player => !!p);
      if (action === 'getPracticeRanks') return valid.map(practice);
      return valid.filter(p => p.daily?.date === today).map(p => ({ user_id: p.profile.id, username: p.profile.username, score: p.daily!.score, challenge_date: today, submitted_at: p.daily!.submitted_at }));
    }
    if (action === 'getPlayerSummary') {
      const p = parse<Player>(await db.get(k.player(text(payload.playerId)))); if (!p) return null;
      const { user_id: _, username: __, ...stats } = practice(p); return { ...p.profile, ...stats, daily_score: p.daily?.date === today ? p.daily.score : null };
    }
    if (action === 'getCardMarketListings') {
      const rows = await db.zRange(k.active,0,59,{ reverse: true, by: 'rank' });
      const listings = (await Promise.all(rows.map(async row => parse<Listing>(await db.get(k.listing(row.member)))))).filter((l): l is Listing => !!l);
      return Promise.all(listings.map(async l => ({ ...l, seller: parse<Player>(await db.get(k.player(l.seller_id)))?.profile.username ?? 'MINE_DECIPHER PLAYER' })));
    }
    const eligible = catalog.filter(c => ['BASIC','COMMON','UNCOMMON'].includes(c.rarity));
    const ordered = (tag: string) => [...eligible].sort((a,b) => createHash('md5').update(tag+'|'+a.art+today).digest('hex').localeCompare(createHash('md5').update(tag+'|'+b.art+today).digest('hex')));
    if (action === 'getDailyCardMarket') {
      const claims = current?.claims?.date === today ? current.claims : undefined;
      return { date: today, free_card: ordered('free')[0], free_claimed: !!claims?.free, shop: ordered('shop').slice(0,4).map((c,slot) => ({ slot, art: c.art, rarity: c.rarity, price: c.shop_price, seller: 'ARCADE CURATOR', bought: claims?.bought.includes(slot) ?? false })) };
    }
    if (!uid || !current) throw new Error('Connect your Reddit profile first.');
    if (action === 'buyMarketCard' || action === 'cancelMarketCard') {
      const listingId = text(payload.listingId); const lk = k.listing(listingId); const initial = parse<Listing>(await db.get(lk));
      if (!initial) { if (action === 'cancelMarketCard') return null; throw new Error('That card listing is no longer available.'); }
      return atomic([...new Set([lk,k.player(uid),k.player(initial.seller_id)])], async (read,write,queue) => {
        const l = await read<Listing | null>(lk); if (!l) { if (action === 'cancelMarketCard') return null; throw new Error('That card listing is no longer available.'); }
        const buyer = (await read<Player>(k.player(uid)))!; const seller = (await read<Player>(k.player(l.seller_id)))!;
        if (action === 'cancelMarketCard') {
          if (l.seller_id !== uid) throw new Error('Only the seller can cancel this listing.');
          const s = requireSave(buyer); if (!s.cards.some(c => c.id === l.card_json.id)) addCard(s,l.card_json);
          buyer.listed = buyer.listed.filter(id => id !== listingId); if (buyer.escrow) delete buyer.escrow[listingId]; touch(buyer, now); write(k.player(uid),buyer);
        } else {
          if (uid === l.seller_id) throw new Error('You cannot buy your own listing.');
          const b = requireSave(buyer); const s = requireSave(seller);
          if (b.coins < l.price) throw new Error('Not enough coins for this card.');
          if (s.coins+l.price > 2_000_000_000) throw new Error('Seller coin balance is full.');
          addCard(b,l.card_json); b.coins -= l.price; s.coins += l.price;
          seller.listed = seller.listed.filter(id => id !== listingId); if (seller.escrow) delete seller.escrow[listingId]; touch(buyer, now); touch(seller, now);
          write(k.player(uid),buyer); write(k.player(l.seller_id),seller);
        }
        write(lk,null); queue(t => t.zRem(k.active,[listingId])); queue(t => t.expire(lk,86400)); return null;
      });
    }
    const newListingId = action === 'listMarketCard' ? randomUUID() : '';
    return atomic([k.player(uid), ...(newListingId ? [k.listing(newListingId)] : [])], async (read,write,queue) => {
      const p = (await read<Player>(k.player(uid)))!; let result: unknown = null;
      if (action === 'putCloudSave') {
        if (payload.expectedUpdatedAt !== undefined && payload.expectedUpdatedAt !== (p.updated_at ?? null)) throw new Error('Cloud save changed. Reload before saving.');
        p.save = validateSave(payload.save); touch(p, now); result = { updated_at: p.updated_at };
      } else if (action === 'submitPracticeClear') {
        const level = integer(payload.level,1,999); const score = integer(payload.score,0,200); const best = practice(p).level;
        if (level > best+1) throw new Error('Clear the previous level first to add this level to ranked progression.');
        const recorded = p.clears[level] === undefined; if (recorded) p.clears[level] = score;
        const stats = practice(p); queue(t => t.zAdd(k.ranks,{ member: uid, score: stats.level*1_000_000+stats.total_score }));
        result = { recorded, best_level: Math.max(best,level) };
      } else if (action === 'submitDailyScore') {
        const score = integer(payload.score,0,200); p.daily = { date: today, score: Math.max(score,p.daily?.date === today ? p.daily.score : 0), submitted_at: now };
        queue(t => t.zAdd(k.daily,{ member: uid, score: p.daily!.score })); queue(t => t.expire(k.daily,7*86400)); result = { score: p.daily.score };
      } else if (action === 'listMarketCard') {
        const s = requireSave(p); const cardId = text(payload.cardId); const price = integer(payload.price,1,50000); const c = s.cards.find(v => v.id === cardId);
        if (!c) throw new Error('That card is no longer in your collection.');
        if (Object.values(p.escrow ?? {}).includes(cardId)) throw new Error('That card is already listed.');
        if (c.rarity === 'LEGENDARY') throw new Error('Legendary cards are excluded from the player market.');
        if (p.listed.length >= 20) throw new Error('You may have at most 20 active listings.');
        s.cards = s.cards.filter(v => v.id !== cardId); p.listed.push(newListingId); p.escrow ??= {}; p.escrow[newListingId] = cardId; touch(p, now);
        write(k.listing(newListingId),{ id: newListingId, seller_id: uid, card_json: c, price, created_at: now }); queue(t => t.zAdd(k.active,{ member: newListingId, score: clock().getTime() }));
      } else if (action === 'claimFreeDailyCard' || action === 'buyDailyMarketCard') {
        const s = requireSave(p); const claims = p.claims?.date === today ? p.claims : { date: today, bought: [] };
        const free = action === 'claimFreeDailyCard'; const slot = free ? 0 : integer(payload.slot,0,3);
        if (free && claims.free) return claims.free;
        if (!free && claims.bought.includes(slot)) throw new Error('You already bought this daily stock card.');
        const stock = ordered(free ? 'free' : 'shop')[slot]; if (!free && s.coins < stock.shop_price) throw new Error('Not enough coins for this card.');
        const c: Card = { id: (free ? 'daily-free-' : 'daily-shop-')+today+'-'+(free ? '' : slot+'-')+uid, art: stock.art, rarity: stock.rarity, format: 'ASCII', code: (free ? 'FREE' : 'SHOP')+today.slice(2).replace(/-/g,''), closeness: 100, pattern: 100, createdAt: clock().getTime() };
        addCard(s,c); if (free) claims.free = c; else { s.coins -= stock.shop_price; claims.bought.push(slot); } p.claims = claims; touch(p, now); result = c;
      } else throw new Error('Unsupported online action.');
      write(k.player(uid),p); return result;
    });
  };
}
