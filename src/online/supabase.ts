import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { ArtId } from '../game/art';
import type { Card } from '../game/save';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
// Production builds are the Reddit package; `vite dev` keeps the regular browser/Supabase flow.
export const isDevvitRuntime = import.meta.env.PROD;
export const isOnlineConfigured = isDevvitRuntime || Boolean(url && anonKey);
export const supabase: SupabaseClient | null = !isDevvitRuntime && isOnlineConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

function client(): SupabaseClient {
  if (!supabase) throw new Error('Online play is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local, then stop and restart Vite so it loads the settings.');
  return supabase;
}
async function redditRequest<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch('/api/online', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload })
  });
  const result = await response.json() as { data?: T; error?: string };
  if (!response.ok || result.error) throw new Error(result.error || `Online request failed (${response.status}).`);
  return result.data as T;
}
export type Profile = { id: string; username: string; avatar_url: string | null };
export type PracticeRank = { user_id: string; username: string; level: number; total_score: number; levels_cleared: number };
export type DailyRank = { user_id: string; username: string; score: number; challenge_date: string };
export type CloudSave = { user_id: string; save_json: Record<string, unknown>; updated_at: string };
export type PublicPlayer = { id: string; username: string; avatar_url: string | null };
export type PlayerSummary = PublicPlayer & { level: number; total_score: number; levels_cleared: number; daily_score: number | null };
export type CardMarketListing = { id: string; seller_id: string; seller: string; card_json: Card; price: number; created_at: string };
export type DailyCardMarket = {
  date: string;
  free_card: { art: ArtId; rarity: Card['rarity']; shop_price: number };
  free_claimed: boolean;
  shop: Array<{ slot: number; art: ArtId; rarity: Card['rarity']; price: number; seller: string; bought: boolean }>;
};

export async function getCurrentUserId(): Promise<string | null> {
  if (isDevvitRuntime) return redditRequest<string | null>('getCurrentUserId');
  const { data, error } = await client().auth.getUser();
  if (error) throw error;
  return data.user?.id ?? null;
}
// Serialize save reads/writes within this page. Server revision checks also
// reject stale writes from another page/device or from before a market transfer.
let cloudRevision: string | null | undefined;
let cloudQueue: Promise<unknown> = Promise.resolve();
function serializeCloud<T>(work: () => Promise<T>): Promise<T> {
  const next = cloudQueue.then(work);
  cloudQueue = next.catch(() => undefined);
  return next;
}
export async function getCloudSave(): Promise<CloudSave | null> {
  if (isDevvitRuntime) return serializeCloud(async () => {
    const save = await redditRequest<CloudSave | null>('getCloudSave');
    cloudRevision = save?.updated_at ?? null;
    return save;
  });
  const { data, error } = await client().from('player_saves').select('user_id,save_json,updated_at').maybeSingle();
  if (error) throw error;
  return data as CloudSave | null;
}
export async function putCloudSave(save: Record<string, unknown>): Promise<void> {
  if (isDevvitRuntime) {
    // Snapshot now so queued writes do not observe later mutations to the UI save.
    const snapshot = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    await serializeCloud(async () => {
      if (cloudRevision === undefined) {
        const current = await redditRequest<CloudSave | null>('getCloudSave');
        cloudRevision = current?.updated_at ?? null;
      }
      const result = await redditRequest<{ updated_at: string }>('putCloudSave', { save: snapshot, expectedUpdatedAt: cloudRevision });
      cloudRevision = result.updated_at;
    });
    return;
  }
  const userId = await getCurrentUserId();
  if (!userId) throw new Error('Sign in to sync your progress.');
  const { error } = await client().from('player_saves').upsert({ user_id: userId, save_json: save, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function signUp(email: string, password: string, username: string) {
  if (isDevvitRuntime) return redditRequest<{ id: string; username: string; avatar_url: string | null; session: boolean }>('connect', { username });
  const { data, error } = await client().auth.signUp({ email, password, options: { data: { username } } });
  if (error) throw error; return data;
}
export async function signIn(email: string, password: string) {
  if (isDevvitRuntime) return redditRequest<{ id: string; username: string; avatar_url: string | null; session: boolean }>('connect', {});
  const { data, error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw error; return data;
}
export async function signOut() { if (isDevvitRuntime) return; const { error } = await client().auth.signOut(); if (error) throw error; }
export async function getProfile(): Promise<Profile | null> {
  if (isDevvitRuntime) return redditRequest<Profile | null>('getProfile');
  const { data: { user }, error: authError } = await client().auth.getUser();
  if (authError) throw authError; if (!user) return null;
  const { data, error } = await client().from('profiles').select('id,username,avatar_url').eq('id', user.id).single();
  if (error) throw error; return data as Profile;
}
export async function changeUsername(username: string) {
  if (isDevvitRuntime) { await redditRequest('changeUsername', { username }); return; }
  const { data: { user }, error: authError } = await client().auth.getUser();
  if (authError) throw authError; if (!user) throw new Error('Sign in first.');
  const { error } = await client().from('profiles').update({ username }).eq('id', user.id);
  if (error) throw error;
}
export async function findPlayers(search: string): Promise<PublicPlayer[]> {
  if (isDevvitRuntime) return redditRequest<PublicPlayer[]>('findPlayers', { search });
  const needle = search.trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 18);
  if (needle.length < 2) return [];
  const { data, error } = await client().from('profiles').select('id,username,avatar_url')
    .ilike('username', `%${needle}%`).order('username').limit(20);
  if (error) throw error;
  return (data ?? []) as PublicPlayer[];
}
export async function getPlayerSummary(playerId: string): Promise<PlayerSummary | null> {
  if (isDevvitRuntime) return redditRequest<PlayerSummary | null>('getPlayerSummary', { playerId });
  const today = new Date().toISOString().slice(0, 10);
  const [profileResult, practiceResult, dailyResult] = await Promise.all([
    client().from('profiles').select('id,username,avatar_url').eq('id', playerId).maybeSingle(),
    client().from('practice_leaderboard').select('level,total_score,levels_cleared').eq('user_id', playerId).maybeSingle(),
    client().from('daily_leaderboard').select('score').eq('user_id', playerId).eq('challenge_date', today).maybeSingle()
  ]);
  if (profileResult.error) throw profileResult.error;
  if (practiceResult.error) throw practiceResult.error;
  if (dailyResult.error) throw dailyResult.error;
  if (!profileResult.data) return null;
  return {
    ...profileResult.data,
    level: practiceResult.data?.level ?? 0,
    total_score: practiceResult.data?.total_score ?? 0,
    levels_cleared: practiceResult.data?.levels_cleared ?? 0,
    daily_score: dailyResult.data?.score ?? null
  } as PlayerSummary;
}
export async function getPracticeRanks(): Promise<PracticeRank[]> {
  if (isDevvitRuntime) return redditRequest<PracticeRank[]>('getPracticeRanks');
  const { data, error } = await client().from('practice_leaderboard').select('*')
    .order('level', { ascending: false }).order('total_score', { ascending: false }).limit(100);
  if (error) throw error; return (data ?? []) as PracticeRank[];
}
export async function getDailyRanks(): Promise<DailyRank[]> {
  if (isDevvitRuntime) return redditRequest<DailyRank[]>('getDailyRanks');
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await client().from('daily_leaderboard').select('*').eq('challenge_date', today)
    .order('score', { ascending: false }).limit(100);
  if (error) throw error; return (data ?? []) as DailyRank[];
}
export async function submitPracticeClear(level: number, score: number) {
  if (isDevvitRuntime) return redditRequest('submitPracticeClear', { level, score });
  const { data, error } = await client().rpc('record_practice_clear', { p_level: level, p_score: Math.max(0, Math.min(200, Math.round(score))) });
  if (error) throw error; return data;
}
export async function submitDailyScore(score: number) {
  if (isDevvitRuntime) return redditRequest('submitDailyScore', { score });
  const { data, error } = await client().rpc('record_daily_score', { p_score: Math.max(0, Math.min(200, Math.round(score))) });
  if (error) throw error; return data;
}

export async function getCardMarketListings(): Promise<CardMarketListing[]> {
  if (isDevvitRuntime) return redditRequest<CardMarketListing[]>('getCardMarketListings');
  const { data, error } = await client().from('player_card_listings')
    .select('id,seller_id,card_json,price,created_at').eq('status', 'active').order('created_at', { ascending: false }).limit(60);
  if (error) throw error;
  const rows = data ?? [];
  const sellerIds = [...new Set(rows.map(row => row.seller_id))];
  const names = new Map<string, string>();
  if (sellerIds.length) {
    const { data: profiles, error: profileError } = await client().from('profiles').select('id,username').in('id', sellerIds);
    if (profileError) throw profileError;
    for (const profile of profiles ?? []) names.set(profile.id, profile.username);
  }
  return rows.map(row => ({ ...row, seller: names.get(row.seller_id) ?? 'MINE_DECIPHER PLAYER' })) as CardMarketListing[];
}

export async function getDailyCardMarket(): Promise<DailyCardMarket> {
  if (isDevvitRuntime) return redditRequest<DailyCardMarket>('getDailyCardMarket');
  const { data, error } = await client().rpc('get_daily_card_market');
  if (error) throw error;
  return data as DailyCardMarket;
}

export async function listMarketCard(cardId: string, price: number): Promise<void> {
  if (isDevvitRuntime) { await redditRequest('listMarketCard', { cardId, price }); return; }
  const { error } = await client().rpc('market_list_card', { p_card_id: cardId, p_price: price });
  if (error) throw error;
}

export async function cancelMarketCard(listingId: string): Promise<void> {
  if (isDevvitRuntime) { await redditRequest('cancelMarketCard', { listingId }); return; }
  const { error } = await client().rpc('market_cancel_card', { p_listing_id: listingId });
  if (error) throw error;
}

export async function buyMarketCard(listingId: string): Promise<void> {
  if (isDevvitRuntime) { await redditRequest('buyMarketCard', { listingId }); return; }
  const { error } = await client().rpc('market_buy_card', { p_listing_id: listingId });
  if (error) throw error;
}

export async function claimFreeDailyCard(): Promise<Card> {
  if (isDevvitRuntime) return redditRequest<Card>('claimFreeDailyCard');
  const { data, error } = await client().rpc('claim_free_daily_card');
  if (error) throw error;
  return (data as { card: Card }).card;
}

export async function buyDailyMarketCard(slot: number): Promise<Card> {
  if (isDevvitRuntime) return redditRequest<Card>('buyDailyMarketCard', { slot });
  const { data, error } = await client().rpc('buy_daily_market_card', { p_slot: slot });
  if (error) throw error;
  return (data as { card: Card }).card;
}

export function subscribeToCardMarket(onChange: () => void): () => void {
  if (isDevvitRuntime) { void onChange; return () => {}; }
  const channel: RealtimeChannel = client().channel('codefire-card-market')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'player_card_listings' }, onChange)
    .subscribe();
  return () => { void client().removeChannel(channel); };
}
