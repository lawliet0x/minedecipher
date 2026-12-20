import type { BoardCode, Format } from './codes';
import type { ArtId } from './art';

export type Rarity = 'BASIC' | 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY';

export const RARITY_ORDER: Rarity[] = ['LEGENDARY', 'RARE', 'UNCOMMON', 'COMMON', 'BASIC'];

export const RARITY_COLOR: Record<Rarity, string> = {
  BASIC: '#91a4bd',
  COMMON: '#8cff9b',
  UNCOMMON: '#56e6e0',
  RARE: '#d5a4ff',
  LEGENDARY: '#ffb020'
};

export const CARD_RESALE: Record<Rarity, number> = {
  BASIC: 10,
  COMMON: 25,
  UNCOMMON: 60,
  RARE: 150,
  LEGENDARY: 600
};

const COIN_BONUS: Record<Rarity, number> = { BASIC: 0, COMMON: 5, UNCOMMON: 10, RARE: 25, LEGENDARY: 100 };

export type RoundStats = {
  won: boolean;
  format: Format;
  revealed: number;        // safe tiles opened
  safeTotal: number;       // safe tiles on the board
  challengesIssued: number;
  challengesFirstTry: number;
  mineHit: boolean;
  flagsPlaced: number;
  flagsOnMines: number;
  denseCells: number;      // safe tiles touching 3+ mines (how hard the board's pattern is)
};

export type RoundScore = { closeness: number; pattern: number; rarity: Rarity; coins: number };
export type RoundResult = RoundScore & { code: BoardCode; won: boolean; art: ArtId };

/** How close to solving the board was: 70% grid progress, 30% first-try decoding. 100 only when fully solved cleanly. */
export function computeCloseness(revealed: number, safeTotal: number, issued: number, firstTry: number): number {
  const decodeAcc = issued === 0 ? 0 : firstTry / issued;
  const progress = Math.min(1, revealed / safeTotal);
  return Math.min(100, Math.round(100 * (0.7 * progress + 0.3 * decodeAcc)));
}

export function scoreRound(s: RoundStats): RoundScore {
  const decodeAcc = s.challengesIssued === 0 ? 0 : s.challengesFirstTry / s.challengesIssued;
  const closeness = computeCloseness(s.revealed, s.safeTotal, s.challengesIssued, s.challengesFirstTry);
  const hardness = Math.min(1, s.denseCells / 8);
  const flagAcc = s.flagsPlaced === 0 ? 0.5 : s.flagsOnMines / s.flagsPlaced;
  const cleanRun = s.mineHit ? 0 : 1;
  const pattern = Math.round(100 * (0.35 * decodeAcc + 0.25 * cleanRun + 0.15 * flagAcc + 0.25 * hardness));

  let rarity: Rarity;
  if (closeness >= 100 && s.format === 'ASCII' && pattern >= 90) rarity = 'LEGENDARY';
  else if (closeness >= 90 && pattern >= 70) rarity = 'RARE';
  else if (closeness >= 70) rarity = 'UNCOMMON';
  else if (closeness >= 40) rarity = 'COMMON';
  else rarity = 'BASIC';

  const coins = 5 + Math.round(closeness / 5) + COIN_BONUS[rarity];
  return { closeness, pattern, rarity, coins };
}
