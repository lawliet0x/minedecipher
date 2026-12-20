import test from 'node:test';
import assert from 'node:assert/strict';
import { createOnlineService, validateSave } from '../src/server/online.ts';

// Minimal Redis emulator: WATCH snapshots versions; EXEC checks every watched key
// before applying ANY queued command. Independent service calls share this store.
class RedisMock {
  strings = new Map(); hashes = new Map(); sorted = new Map(); versions = new Map();
  conflicts = []; commits = 0;
  bump(key) { this.versions.set(key,(this.versions.get(key) ?? 0)+1); }
  async get(k) { return this.strings.get(k); }
  async hGetAll(k) { return { ...(this.hashes.get(k) ?? {}) }; }
  async zRange(k,start,stop,options) {
    assert.equal(options.by,'rank');
    let rows = [...(this.sorted.get(k) ?? new Map())].map(([member,score]) => ({ member,score })).sort((a,b) => a.score-b.score || a.member.localeCompare(b.member));
    if (options.reverse) rows.reverse(); return rows.slice(start,stop+1);
  }
  async watch(...keys) {
    const versions = keys.map(k => this.versions.get(k) ?? 0); const commands = []; const store = this;
    const tx = {
      async multi() {}, async discard() { commands.length=0; },
      async set(k,v) { commands.push(() => { store.strings.set(k,v); store.bump(k); }); return tx; },
      async del(k) { commands.push(() => { store.strings.delete(k); store.bump(k); }); return tx; },
      async hSet(k,values) { commands.push(() => { store.hashes.set(k,{ ...(store.hashes.get(k) ?? {}), ...values }); store.bump(k); }); return tx; },
      async zAdd(k,{ member,score }) { commands.push(() => { if (!store.sorted.has(k)) store.sorted.set(k,new Map()); store.sorted.get(k).set(member,score); store.bump(k); }); return tx; },
      async zRem(k,members) { commands.push(() => { members.forEach(m => store.sorted.get(k)?.delete(m)); store.bump(k); }); return tx; },
      async expire() { commands.push(() => {}); return tx; },
      async exec() {
        const conflict = store.conflicts.shift();
        if (conflict === 'throw') throw new Error('Transaction aborted due to WATCH conflict');
        if (conflict === 'null') return null;
        if (conflict === 'empty' || keys.some((k,i) => (store.versions.get(k) ?? 0) !== versions[i])) return [];
        commands.forEach(c => c()); store.commits++; return commands.map(() => 'OK');
      }
    }; return tx;
  }
}
const card = (id='card-1',rarity='COMMON',art='last-light') => ({ id,rarity,art,format:'ASCII',code:'ABCDEFGH',closeness:100,pattern:100,createdAt:1 });
const save = (coins=500,cards=[]) => ({ playerId:'local-player',coins,cards,unlockedArtIds:[...new Set(cards.map(c => c.art))],codes:[],codesDate:'',lastLoginDate:'',lastLoginAt:0,streak:0,bestPracticeLevel:1,marketDate:'',listings:[],playerCardListings:[],freeCardDate:'',dailyShopDate:'',dailyShopBoughtSlots:[] });
function fixture() {
  const db = new RedisMock(); const clock = () => new Date('2026-12-18T10:00:00Z');
  const user = (userId,subredditId='t5_test') => createOnlineService(db,() => ({ userId,subredditId,username:userId }),clock);
  return { db,user };
}
async function connect(run,username,coins=500,cards=[]) { await run('connect',{ username }); await run('putCloudSave',{ save:save(coins,cards) }); }

test('public reads require no Reddit sign-in; user saves remain private and subreddit-scoped',async () => {
  const { user } = fixture(); const alice=user('alice'); await connect(alice,'Alice');
  const publicRun=user(undefined); assert.equal(await publicRun('getCloudSave'),null); assert.equal(await publicRun('getProfile'),null);
  assert.equal((await publicRun('findPlayers',{ search:'ali' }))[0].username,'Alice');
  assert.equal((await publicRun('getPracticeRanks')).length,1); assert.deepEqual(await publicRun('getDailyRanks'),[]);
  assert.deepEqual(await publicRun('getCardMarketListings'),[]); assert.equal((await publicRun('getDailyCardMarket')).shop.length,4);
  await assert.rejects(publicRun('putCloudSave',{ save:save() }),/Connect/);
  assert.equal(await user('bob')('getCloudSave'),null); assert.equal(await user('alice','t5_elsewhere')('getCloudSave'),null);
});
test('case-insensitive unique names and rename releases old name',async () => {
  const { user }=fixture(); await connect(user('alice'),'Alice'); await assert.rejects(user('bob')('connect',{ username:'ALICE' }),/taken/);
  await user('alice')('changeUsername',{ username:'Renamed' }); await user('bob')('connect',{ username:'Alice' });
  assert.equal((await user('alice')('getProfile')).username,'Renamed');
});
test('concurrent name collision allows one winner only',async () => {
  const { user }=fixture(); const results=await Promise.allSettled([user('a')('connect',{ username:'SameName' }),user('b')('connect',{ username:'samename' })]);
  assert.equal(results.filter(r => r.status==='fulfilled').length,1);
});
test('rank progression is sequential, immutable per clear, daily maximum wins',async () => {
  const { user }=fixture(); const run=user('alice'); await connect(run,'Alice'); await assert.rejects(run('submitPracticeClear',{ level:2,score:200 }),/previous/);
  assert.deepEqual(await run('submitPracticeClear',{ level:1,score:42 }),{ recorded:true,best_level:1 });
  assert.deepEqual(await run('submitPracticeClear',{ level:1,score:200 }),{ recorded:false,best_level:1 });
  await run('submitPracticeClear',{ level:2,score:100 }); const ranks=await run('getPracticeRanks'); assert.equal(ranks[0].total_score,142); assert.equal(ranks[0].level,2);
  await Promise.all([run('submitDailyScore',{ score:60 }),run('submitDailyScore',{ score:120 })]); assert.equal((await run('getDailyRanks'))[0].score,120);
});
test('free claims are idempotent under concurrency and shop slots charge once',async () => {
  const { user }=fixture(); const run=user('alice'); await connect(run,'Alice'); const cards=await Promise.all([run('claimFreeDailyCard'),run('claimFreeDailyCard')]); assert.deepEqual(cards[0],cards[1]);
  assert.equal((await run('getCloudSave')).save_json.cards.length,1);
  const market=await run('getDailyCardMarket'); const results=await Promise.allSettled([run('buyDailyMarketCard',{ slot:0 }),run('buyDailyMarketCard',{ slot:0 })]); assert.equal(results.filter(r => r.status==='fulfilled').length,1);
  const cloud=await run('getCloudSave'); assert.equal(cloud.save_json.coins,500-market.shop[0].price); assert.equal(cloud.save_json.cards.length,2);
});
test('double-buy transfers one card and charges/credits exactly once',async () => {
  const { user }=fixture(); const seller=user('seller'),a=user('buyer-a'),b=user('buyer-b'); await connect(seller,'Seller',100,[card()]); await connect(a,'BuyerA'); await connect(b,'BuyerB');
  await seller('listMarketCard',{ cardId:'card-1',price:40 }); assert.equal((await seller('getCloudSave')).save_json.cards.length,0);
  const [listing]=await a('getCardMarketListings'); const results=await Promise.allSettled([a('buyMarketCard',{ listingId:listing.id }),b('buyMarketCard',{ listingId:listing.id })]);
  assert.equal(results.filter(r => r.status==='fulfilled').length,1); const as=(await a('getCloudSave')).save_json,bs=(await b('getCloudSave')).save_json,ss=(await seller('getCloudSave')).save_json;
  assert.equal(as.coins+bs.coins,960); assert.equal(ss.coins,140); assert.equal(as.cards.length+bs.cards.length,1); assert.deepEqual(await a('getCardMarketListings'),[]);
});
test('failed purchase cannot partially transfer coins/cards, cancel is owner-only',async () => {
  const { user }=fixture(); const seller=user('seller'),buyer=user('buyer'); await connect(seller,'Seller',100,[card()]); await connect(buyer,'Buyer',0); await seller('listMarketCard',{ cardId:'card-1',price:40 }); const [l]=await buyer('getCardMarketListings');
  await assert.rejects(buyer('buyMarketCard',{ listingId:l.id }),/coins/); await assert.rejects(buyer('cancelMarketCard',{ listingId:l.id }),/seller/);
  assert.equal((await seller('getCloudSave')).save_json.coins,100); assert.equal((await buyer('getCloudSave')).save_json.cards.length,0); assert.equal((await buyer('getCardMarketListings')).length,1);
  await seller('cancelMarketCard',{ listingId:l.id }); await seller('cancelMarketCard',{ listingId:l.id }); assert.equal((await seller('getCloudSave')).save_json.cards.length,1);
});
test('EXEC null, empty and thrown WATCH conflicts retry without partial writes',async () => {
  const { user,db }=fixture(); const run=user('alice'); db.conflicts.push('null','empty','throw'); await connect(run,'Alice'); assert.equal((await run('getProfile')).username,'Alice');
  assert.equal(Object.keys(await db.hGetAll('md:v1:t5_test:profiles')).length,1);
  db.conflicts.push(...Array(8).fill('null')); await assert.rejects(run('putCloudSave',{ save:save(777) }),/retry/); assert.equal((await run('getCloudSave')).save_json.coins,500);
});
test('save and parameter validation rejects malformed, oversized and duplicate data',async () => {
  const { user }=fixture(); const run=user('alice'); await connect(run,'Alice');
  for (const bad of [save(-1),save(NaN),save(10,[card(),card()]),{ ...save(),junk:'x'.repeat(200001) },{ ...save(),codes:Array(11).fill({ format:'ASCII',code:'X' }) }]) await assert.rejects(run('putCloudSave',{ save:bad }));
  await assert.rejects(run('submitDailyScore',{ score:Infinity })); await assert.rejects(run('buyDailyMarketCard',{ slot:4 }));
  assert.throws(() => validateSave({})); assert.equal((await run('getCloudSave')).save_json.coins,500);
});
test('optional cloud revision rejects stale writes; client-trusted save updates still supported',async () => {
  const { user }=fixture(); const run=user('alice'); await connect(run,'Alice'); await assert.rejects(run('putCloudSave',{ save:save(999),expectedUpdatedAt:'stale' }),/Cloud save changed/);
  await run('putCloudSave',{ save:save(999) }); assert.equal((await run('getCloudSave')).save_json.coins,999);
});

test('client revisions advance on save and reject pre-trade snapshots', async () => {
  const { user } = fixture();
  const seller = user('seller'); const buyer = user('buyer');
  await connect(seller, 'Seller', 100, [card()]); await connect(buyer, 'Buyer', 500);
  const before = await buyer('getCloudSave');
  const write = await buyer('putCloudSave', { save: before.save_json, expectedUpdatedAt: before.updated_at });
  assert.equal(typeof write.updated_at, 'string');
  assert.notEqual(write.updated_at, before.updated_at);
  const stale = await buyer('getCloudSave');
  await seller('listMarketCard', { cardId: 'card-1', price: 50 });
  const [listing] = await buyer('getCardMarketListings');
  await buyer('buyMarketCard', { listingId: listing.id });
  await assert.rejects(buyer('putCloudSave', { save: stale.save_json, expectedUpdatedAt: stale.updated_at }), /Cloud save changed/);
  const after = await buyer('getCloudSave');
  assert.equal(after.save_json.coins, 450);
  assert.equal(after.save_json.cards.length, 1);
});

test('Reddit client bridge serializes saves and blocks stale revisions', async () => {
  const { readFile } = await import('node:fs/promises');
  const ts = await import('typescript');
  const source = await readFile(new URL('../src/online/supabase.ts', import.meta.url), 'utf8');
  let js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  js = js.replace(/^import .* from ['"]@supabase\/supabase-js['"];?$/m, 'const createClient = () => { throw new Error("Unexpected external SDK call"); };');
  js = js.replaceAll('import.meta.env', '({ PROD: true })');
  const { user } = fixture(); const run = user('bridge');
  await run('connect', { username: 'Bridge' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/api/online');
    const { action, payload } = JSON.parse(init.body);
    try { return Response.json({ data: await run(action, payload) }); }
    catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
  };
  try {
    const client = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
    assert.equal(await client.getCloudSave(), null);
    await Promise.all([client.putCloudSave(save(100)), client.putCloudSave(save(150))]);
    assert.equal((await run('getCloudSave')).save_json.coins, 150);
    const current = await run('getCloudSave');
    await run('putCloudSave', { save: save(200), expectedUpdatedAt: current.updated_at });
    await assert.rejects(client.putCloudSave(save(50)), /Cloud save changed/);
    assert.equal((await run('getCloudSave')).save_json.coins, 200);
    assert.equal((await client.getCloudSave()).save_json.coins, 200);
    await client.putCloudSave(save(210));
    assert.equal((await run('getCloudSave')).save_json.coins, 210);
  } finally { globalThis.fetch = originalFetch; }
});
