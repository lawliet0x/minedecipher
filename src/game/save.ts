import { BoardCode, newBoardCode } from './codes';
import { hashString, mulberry32, randInt, randomCode } from './rng';
import { ArtId } from './art';
import { CARD_RESALE, Rarity, RoundResult } from './scoring';
import type { Format } from './codes';

export const DAILY_CODES = 3;
export const MAX_CODES = 10;
export const CODE_SELL_PRICE = 15;
export const DAY_MS = 86400000;
const STORAGE_KEY = 'codefire-save-v1';

export type Card = {
  id: string; rarity: Rarity; format: Format; code: string;
  closeness: number; pattern: number; art: ArtId; createdAt: number;
};
export type PlayerCardListing = { id: string; seller: string; card: Card; price: number; createdAt: number };
export type Listing = { id: string; code: BoardCode; price: number; seller: string };

export type Save = {
  playerId: string;
  coins: number;
  cards: Card[];
  unlockedArtIds: ArtId[];
  codes: BoardCode[];          // unsolved codes in your bag (this is the "daily limit" resource)
  codesDate: string;
  lastLoginDate: string;
  lastLoginAt: number;         // used for fire heat
  streak: number;
  bestPracticeLevel: number;
  marketDate: string;
  listings: Listing[];
  playerCardListings: PlayerCardListing[];
  freeCardDate: string;
  dailyShopDate: string;
  dailyShopBoughtSlots: number[];
};

export function dateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function newPlayerId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function blankSave(): Save {
  return {
    playerId: newPlayerId(), coins: 0, cards: [], unlockedArtIds: [], codes: [],
    codesDate: '', lastLoginDate: '', lastLoginAt: 0, streak: 0, bestPracticeLevel: 1,
    marketDate: '', listings: [], playerCardListings: [], freeCardDate: '', dailyShopDate: '', dailyShopBoughtSlots: []
  };
}

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = { ...blankSave(), ...(JSON.parse(raw) as Partial<Save>) };
      saved.unlockedArtIds = [...new Set([...(saved.unlockedArtIds ?? []), ...saved.cards.map(card => card.art)])];
      return saved;
    }
  } catch {
    // corrupt save: start fresh
  }
  return blankSave();
}

export function persist(s: Save): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  localStorage.setItem('codefire-save-updated-v1', new Date().toISOString());
}

export function resetSave(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Daily login streak, fresh daily codes, and today's market listings. Safe to call many times. */
export function refreshDaily(s: Save, now: Date = new Date()): void {
  const today = dateKey(now);

  if (s.lastLoginDate !== today) {
    const yesterday = dateKey(new Date(now.getTime() - DAY_MS));
    s.streak = s.lastLoginDate === yesterday ? s.streak + 1 : 1; // missed a day = fire went out, relight
    s.lastLoginDate = today;
    s.lastLoginAt = now.getTime();
    s.coins += 10 + Math.min(s.streak, 7) * 2;
  }

  if (s.codesDate !== today) {
    // A shared UTC seed keeps the daily set identical for every player.
    const rng = mulberry32(hashString(`${today}|codes`));
    for (let i = 0; i < DAILY_CODES && s.codes.length < MAX_CODES; i++) s.codes.push(newBoardCode(rng));
    s.codesDate = today;
  }

  if (s.marketDate !== today) {
    const rng = mulberry32(hashString(`market|${today}`));
    s.listings = Array.from({ length: 4 }, (_, i) => ({
      id: `${today}-${i}`,
      code: newBoardCode(rng),
      price: randInt(rng, 20, 60),
      seller: `op-${randomCode(rng).slice(0, 4)}`
    }));
    s.marketDate = today;
  }

  if (s.dailyShopDate !== today) {
    s.dailyShopDate = today;
    s.dailyShopBoughtSlots = [];
  }
}

export function makeCard(r: RoundResult): Card {
  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    rarity: r.rarity,
    format: r.code.format,
    code: r.code.code,
    closeness: r.closeness,
    pattern: r.pattern,
    art: r.art,
    createdAt: Date.now()
  };
}

export function playCode(s: Save, index: number): BoardCode | undefined {
  if (index < 0 || index >= s.codes.length) return undefined;
  return s.codes.splice(index, 1)[0];
}

export function sellCode(s: Save, index: number): number {
  if (index < 0 || index >= s.codes.length) return 0;
  s.codes.splice(index, 1);
  s.coins += CODE_SELL_PRICE;
  return CODE_SELL_PRICE;
}

export function sellCard(s: Save, id: string): number {
  const i = s.cards.findIndex(c => c.id === id);
  if (i < 0) return 0;
  const [card] = s.cards.splice(i, 1);
  const price = CARD_RESALE[card.rarity];
  s.coins += price;
  return price;
}

export function buyListing(s: Save, id: string): 'ok' | 'poor' | 'full' | 'missing' {
  const l = s.listings.find(x => x.id === id);
  if (!l) return 'missing';
  if (s.codes.length >= MAX_CODES) return 'full';
  if (s.coins < l.price) return 'poor';
  s.coins -= l.price;
  s.codes.push(l.code);
  s.listings = s.listings.filter(x => x.id !== id);
  return 'ok';
}
