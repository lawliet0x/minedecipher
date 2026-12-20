import { Rng, pick, randInt, shuffle, randomCode } from './rng';

export const FORMATS = ['ASCII', 'BINARY', 'HEX', 'DECIMAL', 'OCTAL'] as const;
export type Format = (typeof FORMATS)[number];

/** A minesweeper "code": the format decides how challenges are written, the code makes the board unique. */
export type BoardCode = { format: Format; code: string };

export type Puzzle = { kind: Format; prompt: string; options: string[]; answer: string };

export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function newBoardCode(rng: Rng, format?: Format): BoardCode {
  return { format: format ?? pick(rng, FORMATS), code: randomCode(rng) };
}

/** Builds a one-byte or two-byte decoding challenge with four possible answers. */
export function makePuzzle(format: Format, rng: Rng, difficulty: 'normal' | 'hard' = 'normal'): Puzzle {
  const first = randInt(rng, 65, 90);
  const second = difficulty === 'hard' ? randInt(rng, 65, 90) : first;
  const answer = String.fromCharCode(first) + (difficulty === 'hard' ? String.fromCharCode(second) : '');

  const encode = (n: number): string => {
    switch (format) {
      case 'BINARY': return n.toString(2).padStart(8, '0');
      case 'HEX': return `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;
      case 'OCTAL': return n.toString(8).padStart(3, '0');
      case 'DECIMAL': return String(n);
      case 'ASCII': return String(n);
    }
  };
  const encoded = [encode(first), ...(difficulty === 'hard' ? [encode(second)] : [])];
  const prompts: Record<Format, string> = {
    BINARY: `Decode these ${encoded.length} ASCII byte(s), in order:\n${encoded.join('  ')}`,
    HEX: `Convert hexadecimal ASCII byte(s), in order:\n${encoded.join('  ')}`,
    OCTAL: `Decode the octal ASCII byte(s), in order:\n${encoded.join('  ')}`,
    DECIMAL: `Convert decimal ASCII codes to letters, in order:\n${encoded.join('  ')}`,
    ASCII: `Convert these ASCII decimal values to letters, in order:\n${encoded.join('  ')}`
  };

  const options = new Set<string>([answer]);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  while (options.size < 4) {
    if (difficulty === 'hard') {
      const a = alphabet[randInt(rng, 0, 25)];
      const b = alphabet[randInt(rng, 0, 25)];
      options.add(a + b);
    } else {
      options.add(alphabet[randInt(rng, 0, 25)]);
    }
  }
  return { kind: format, prompt: prompts[format], options: shuffle(rng, [...options]), answer };
}
