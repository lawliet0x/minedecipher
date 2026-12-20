import type { Rarity } from './scoring';
import { Rng, randInt, pick } from './rng';

export const ART_SIZE = 32;
export type Pixels = (string | null)[][];
export type ArtId =
  | 'identicon' | 'mona' | 'modern'
  | 'mona-gilded' | 'mona-twilight' | 'mona-velvet' | 'mona-emerald' | 'mona-rose'
  | 'cosmic-silhouette' | 'magma-river' | 'starbloom-tree' | 'last-stand' | 'moonfall-keep' | 'crimson-bonsai' | 'ember-saint' | 'ashen-spire' | 'hollow-king' | 'last-light' | 'ivy-window' | 'deepstone-grotto' | 'western-solitude' | 'solar-guardian' | 'blue-hour-galaxy'
  | 'taj-mahal' | 'colosseum' | 'eiffel-tower' | 'liberty' | 'parthenon' | 'pyramid' | 'sagrada-familia' | 'st-basils' | 'great-wall' | 'stonehenge' | 'petra' | 'angkor-wat' | 'machu-picchu'
  | 'pagoda' | 'moon-bridge' | 'windmill' | 'gothic-arch' | 'lighthouse' | 'clocktower' | 'water-lilies' | 'great-wave' | 'canal-house' | 'bell-tower' | 'japanese-garden' | 'sunflower-study'
  | 'terracotta-vase' | 'village-house' | 'garden-fountain' | 'porcelain-cup' | 'paper-lantern' | 'market-stall' | 'red-apple' | 'garden-rose' | 'blue-kettle' | 'seashell'
  | 'stitched-patch' | 'stone-arch' | 'paper-boat' | 'chalk-star' | 'tin-robot' | 'twig-hut' | 'pencil-study' | 'river-pebble' | 'wooden-top';

export const CARD_ART_POOLS: Record<Rarity, readonly ArtId[]> = {
  LEGENDARY: ['ashen-spire', 'hollow-king', 'solar-guardian'],
  RARE: ['moonfall-keep', 'last-stand', 'crimson-bonsai', 'ember-saint', 'deepstone-grotto'],
  UNCOMMON: ['magma-river', 'starbloom-tree', 'cosmic-silhouette', 'blue-hour-galaxy'],
  COMMON: ['last-light', 'ivy-window'],
  BASIC: ['western-solitude']
};

const TITLES: Record<ArtId, string> = {
  identicon: 'Signal Mosaic', mona: 'Mona Lisa · Original', modern: 'Primary Study',
  'mona-gilded': 'Mona Lisa · Gilded', 'mona-twilight': 'Mona Lisa · Twilight', 'mona-velvet': 'Mona Lisa · Velvet', 'mona-emerald': 'Mona Lisa · Emerald', 'mona-rose': 'Mona Lisa · Rose',
  'taj-mahal': 'Taj Mahal at Dawn', colosseum: 'The Colosseum', 'eiffel-tower': 'Eiffel Tower', liberty: 'Statue of Liberty',
  parthenon: 'The Parthenon', pyramid: 'Great Pyramid', 'sagrada-familia': 'Sagrada Família', 'st-basils': "St Basil's Cathedral", 'great-wall': 'Great Wall Watchtower', stonehenge: 'Stonehenge', petra: 'Petra Treasury', 'angkor-wat': 'Angkor Wat', 'machu-picchu': 'Machu Picchu',
  pagoda: 'Five-Tier Pagoda', 'moon-bridge': 'Moon Bridge', windmill: 'Hilltop Windmill', 'gothic-arch': 'Rose Window',
  lighthouse: 'Harbor Lighthouse', clocktower: 'Old Clocktower', 'water-lilies': 'Water Lilies', 'great-wave': 'The Great Wave', 'canal-house': 'Canal House Row', 'bell-tower': 'Tuscan Bell Tower', 'japanese-garden': 'Japanese Garden', 'sunflower-study': 'Sunflower Study',
  'terracotta-vase': 'Terracotta Vase', 'village-house': 'Village House', 'garden-fountain': 'Garden Fountain', 'porcelain-cup': 'Blue Porcelain',
  'paper-lantern': 'Paper Lantern', 'market-stall': 'Market Stall', 'red-apple': 'Red Apple', 'garden-rose': 'Garden Rose', 'blue-kettle': 'Blue Kettle', seashell: 'Seashell on Sand',
  'stitched-patch': 'Stitched Patch', 'stone-arch': 'Old Stone Arch', 'paper-boat': 'Paper Boat', 'chalk-star': 'Chalk Star',
  'tin-robot': 'Tin Robot', 'twig-hut': 'Twig Hut', 'pencil-study': 'Pencil Study', 'river-pebble': 'River Pebble', 'wooden-top': 'Wooden Spinning Top',
  'cosmic-silhouette': 'The Silent Spiral', 'magma-river': 'River of Embers', 'starbloom-tree': 'Starbloom Canopy', 'last-stand': 'The Last Guardian', 'moonfall-keep': 'Moonfall Keep', 'crimson-bonsai': 'Crimson Bonsai', 'ember-saint': 'Saint of Embers', 'ashen-spire': 'The Ashen Spire', 'hollow-king': 'The Hollow King', 'last-light': 'The Last Light', 'ivy-window': 'The Forgotten Window', 'deepstone-grotto': 'Deepstone Grotto', 'western-solitude': 'A Quiet Crossing', 'solar-guardian': 'Solar Guardian', 'blue-hour-galaxy': 'Blue Hour Galaxy'
};

export const CARD_CATALOG = (Object.entries(CARD_ART_POOLS) as [Rarity, readonly ArtId[]][])
  .flatMap(([rarity, arts]) => arts.map(art => ({ art, rarity, title: TITLES[art] })));

export const CARD_IMAGE_PATH: Partial<Record<ArtId, string>> = {
  'cosmic-silhouette': '/cards/cosmic-silhouette.png', 'magma-river': '/cards/magma-river.png',
  'starbloom-tree': '/cards/starbloom-tree.png', 'last-stand': '/cards/last-stand.png',
  'moonfall-keep': '/cards/moonfall-keep.png', 'crimson-bonsai': '/cards/crimson-bonsai.png',
  'ember-saint': '/cards/ember-saint.png', 'ashen-spire': '/cards/ashen-spire.png',
  'hollow-king': '/cards/hollow-king.png', 'last-light': '/cards/last-light.png',
  'ivy-window': '/cards/ivy-window.png', 'deepstone-grotto': '/cards/deepstone-grotto.png',
  'western-solitude': '/cards/western-solitude.png', 'solar-guardian': '/cards/solar-guardian.png',
  'blue-hour-galaxy': '/cards/blue-hour-galaxy.png'
};

export function cardArtTitle(art: ArtId): string { return TITLES[art] ?? 'Unknown Study'; }
export function chooseCardArt(rarity: Rarity, rng: Rng): ArtId { return pick(rng, CARD_ART_POOLS[rarity]); }

const C = {
  ink: '#171e2d', night: '#172c43', sky: '#60879a', paleSky: '#a9c6bd', cream: '#e9d6a5', gold: '#d89b3d', lightGold: '#f5d783',
  stone: '#c9b58b', stoneLight: '#f0dfb5', stoneDark: '#78694f', brick: '#aa5544', brickLight: '#d27a56', leaf: '#41674c', leafLight: '#78a45c',
  water: '#3b8290', waterLight: '#7fc2b2', skin: '#ebc5a1', hair: '#342720', dress: '#344c43', white: '#f5ead0', red: '#c34c3c', blue: '#427ea0'
};

export function drawArt(art: ArtId, rng: Rng, accent: string): Pixels {
  const pixels = blank('#101927');
  if (art.startsWith('mona')) drawMona(pixels, art);
  else if (art === 'modern') drawModern(pixels, rng);
  else if (art === 'identicon') drawIdenticon(pixels, rng, accent);
  else drawArtwork(pixels, art, rng);
  return pixels;
}

function blank(color: string): Pixels { return Array.from({ length: ART_SIZE }, () => Array(ART_SIZE).fill(color)); }
function put(p: Pixels, x: number, y: number, color: string | null): void {
  if (x >= 0 && y >= 0 && x < ART_SIZE && y < ART_SIZE) p[y][x] = color;
}
function rect(p: Pixels, x: number, y: number, w: number, h: number, color: string): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(p, xx, yy, color);
}
function line(p: Pixels, x0: number, y0: number, x1: number, y1: number, color: string): void {
  let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  let dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
  while (true) {
    put(p, x0, y0, color);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function ellipse(p: Pixels, cx: number, cy: number, rx: number, ry: number, color: string): void {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if (x * x / (rx * rx) + y * y / (ry * ry) <= 1) put(p, cx + x, cy + y, color);
}
function triangle(p: Pixels, cx: number, top: number, half: number, bottom: number, color: string): void {
  const yTop = Math.floor(top), yBottom = Math.floor(bottom);
  for (let y = yTop; y <= yBottom; y++) {
    const width = Math.round(half * (y - yTop) / Math.max(1, yBottom - yTop));
    rect(p, cx - width, y, width * 2 + 1, 1, color);
  }
}
function framed(p: Pixels, sky: string, trim = C.gold): void {
  rect(p, 0, 0, 32, 32, C.ink);
  rect(p, 1, 1, 30, 30, trim);
  rect(p, 3, 3, 26, 26, C.stoneDark);
  rect(p, 4, 4, 24, 24, sky);
  rect(p, 1, 1, 1, 30, C.lightGold); rect(p, 30, 1, 1, 30, C.stoneDark);
  rect(p, 3, 3, 26, 1, C.lightGold); rect(p, 3, 28, 26, 1, trim);
}
function grass(p: Pixels, color = C.leaf): void { rect(p, 4, 24, 24, 4, color); }
function stars(p: Pixels, rng: Rng, color = C.lightGold, count = 7): void {
  for (let i = 0; i < count; i++) {
    const x = randInt(rng, 5, 26), y = randInt(rng, 5, 18);
    put(p, x, y, color);
    if (rng() > 0.55) put(p, x + 1, y, color);
  }
}
function windows(p: Pixels, x: number, y: number, columns: number, rows: number, gap: number, color = C.ink): void {
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const wx = x + col * gap, wy = y + row * gap;
    rect(p, wx, wy, 2, Math.max(2, Math.floor(gap * 0.56)), color);
    put(p, wx, wy + Math.max(2, Math.floor(gap * 0.56)), C.lightGold);
  }
}

function drawMona(p: Pixels, art: ArtId): void {
  const trim = art === 'mona-gilded' ? '#ffe47d' : art === 'mona-twilight' ? '#8e6fc2' : art === 'mona-rose' ? '#e69a9b' : art === 'mona-emerald' ? '#78c19b' : art === 'mona-velvet' ? '#c87a66' : '#d7a449';
  const sky = art === 'mona-twilight' ? '#415468' : art === 'mona-emerald' ? '#426e62' : art === 'mona-rose' ? '#91706e' : art === 'mona-velvet' ? '#62505a' : '#70836b';
  const dress = art === 'mona-emerald' ? '#245b48' : art === 'mona-rose' ? '#774b57' : art === 'mona-velvet' ? '#4b394d' : C.dress;
  framed(p, sky, trim);
  rect(p, 5, 18, 22, 6, art === 'mona-twilight' ? '#536176' : '#9ca483');
  triangle(p, 10, 11, 8, 19, '#63735f'); triangle(p, 24, 10, 9, 19, '#506853');
  line(p, 4, 20, 12, 16, '#b8aa83'); line(p, 12, 16, 18, 20, '#d0bd91');
  line(p, 18, 20, 24, 15, '#a39472'); line(p, 24, 15, 28, 19, '#cab88c');
  // Hair silhouette, face, shoulders, and the folded hands of Leonardo's portrait.
  ellipse(p, 16, 13, 7, 9, C.hair); rect(p, 10, 12, 12, 8, C.skin); ellipse(p, 16, 12, 5, 7, C.skin);
  rect(p, 10, 9, 3, 8, C.hair); rect(p, 19, 9, 3, 9, C.hair); put(p, 14, 12, '#624633'); put(p, 18, 12, '#624633');
  put(p, 14, 12, C.ink); put(p, 18, 12, C.ink); put(p, 16, 14, '#c88f6f'); line(p, 14, 16, 18, 16, '#91604c');
  triangle(p, 16, 19, 10, 27, dress); rect(p, 12, 22, 8, 2, art === 'mona-emerald' ? '#44816a' : '#45665b');
  line(p, 11, 21, 20, 24, C.skin); line(p, 12, 23, 21, 21, '#f0d0ad');
  put(p, 11, 22, '#bd8c70'); put(p, 21, 22, '#bd8c70');
  rect(p, 6, 26, 20, 1, trim);
}

function drawModern(p: Pixels, rng: Rng): void {
  framed(p, '#eee9d8', '#d7a449');
  const xs = [10, 17, 22], ys = [11, 18, 23];
  for (const x of xs) rect(p, x, 5, 1, 22, C.ink);
  for (const y of ys) rect(p, 5, y, 22, 1, C.ink);
  const colors = [C.red, '#f0c83e', C.blue];
  for (let y = 6; y < 27; y++) for (let x = 5; x < 27; x++) {
    if (![...xs].includes(x) && ![...ys].includes(y) && rng() < 0.15) put(p, x, y, pick(rng, colors));
  }
}

function drawIdenticon(p: Pixels, rng: Rng, accent: string): void {
  rect(p, 0, 0, 32, 32, '#1c2535');
  rect(p, 3, 3, 26, 26, '#2b384b');
  const colors = [accent, '#8196b2', '#536e88'];
  for (let y = 5; y < 27; y += 3) for (let x = 5; x < 16; x += 3) {
    if (rng() < 0.56) {
      const color = pick(rng, colors); rect(p, x, y, randInt(rng, 2, 3), randInt(rng, 2, 3), color);
      rect(p, 31 - x - 2, y, 2, 2, color);
    }
  }
  rect(p, 4, 4, 24, 1, accent); rect(p, 4, 27, 24, 1, '#131b29');
}

function drawArtwork(p: Pixels, art: ArtId, rng: Rng): void {
  const night = ['eiffel-tower', 'liberty', 'clocktower', 'paper-lantern'].includes(art);
  const sky = night ? '#293d60' : art === 'great-wave' ? '#679eae' : C.paleSky;
  framed(p, sky, art === 'pencil-study' || art === 'chalk-star' ? '#b4a58a' : C.gold);
  if (night) stars(p, rng, '#f8e6a5', 8);
  switch (art) {
    case 'taj-mahal': drawTaj(p); break;
    case 'colosseum': drawColosseum(p); break;
    case 'eiffel-tower': drawEiffel(p); break;
    case 'liberty': drawLiberty(p); break;
    case 'parthenon': drawParthenon(p); break;
    case 'pyramid': drawPyramid(p); break;
    case 'sagrada-familia': drawSagrada(p); break;
    case 'st-basils': drawStBasils(p); break;
    case 'great-wall': drawGreatWall(p); break;
    case 'stonehenge': drawStonehenge(p); break;
    case 'petra': drawPetra(p); break;
    case 'angkor-wat': drawAngkor(p); break;
    case 'machu-picchu': drawMachuPicchu(p); break;
    case 'pagoda': drawPagoda(p); break;
    case 'moon-bridge': drawBridge(p); break;
    case 'windmill': drawWindmill(p); break;
    case 'gothic-arch': drawGothic(p); break;
    case 'lighthouse': drawLighthouse(p); break;
    case 'clocktower': drawClocktower(p); break;
    case 'water-lilies': drawWaterLilies(p, rng); break;
    case 'great-wave': drawWave(p); break;
    case 'canal-house': drawCanalHouses(p); break;
    case 'bell-tower': drawBellTower(p); break;
    case 'japanese-garden': drawJapaneseGarden(p, rng); break;
    case 'sunflower-study': drawSunflowerStudy(p); break;
    case 'terracotta-vase': drawVase(p); break;
    case 'village-house': drawHouse(p); break;
    case 'garden-fountain': drawFountain(p); break;
    case 'porcelain-cup': drawCup(p); break;
    case 'paper-lantern': drawLantern(p); break;
    case 'market-stall': drawStall(p, rng); break;
    case 'red-apple': drawApple(p); break;
    case 'garden-rose': drawRose(p); break;
    case 'blue-kettle': drawKettle(p); break;
    case 'seashell': drawSeashell(p); break;
    case 'stitched-patch': drawPatch(p); break;
    case 'stone-arch': drawStoneArch(p); break;
    case 'paper-boat': drawPaperBoat(p); break;
    case 'chalk-star': drawChalkStar(p); break;
    case 'tin-robot': drawRobot(p); break;
    case 'twig-hut': drawHut(p); break;
    case 'pencil-study': drawPencilStudy(p); break;
    case 'river-pebble': drawPebble(p); break;
    case 'wooden-top': drawWoodenTop(p); break;
    default: drawIdenticon(p, rng, C.gold);
  }
}

function drawTaj(p: Pixels): void {
  rect(p, 6, 24, 20, 3, '#e8e0cc'); rect(p, 11, 15, 10, 9, '#f3ead8');
  ellipse(p, 16, 15, 6, 5, '#f3ead8'); rect(p, 15, 7, 2, 5, C.stoneLight); triangle(p, 16, 6, 2, 9, C.lightGold);
  for (const x of [7, 24]) { rect(p, x, 12, 2, 13, '#eee5d1'); ellipse(p, x + 1, 12, 2, 2, '#f5eddc'); rect(p, x, 9, 2, 2, C.lightGold); }
  rect(p, 14, 18, 4, 6, C.water); rect(p, 8, 25, 16, 1, C.waterLight);
  for (const x of [8, 12, 20, 24]) rect(p, x, 20, 1, 2, C.water);
}
function drawColosseum(p: Pixels): void {
  rect(p, 6, 12, 20, 13, '#c79d68'); rect(p, 7, 9, 18, 4, '#d9b781');
  rect(p, 8, 7, 16, 3, '#cba66f');
  for (let x = 8; x < 25; x += 4) { ellipse(p, x, 15, 1, 2, '#594b3f'); rect(p, x - 1, 16, 3, 3, '#594b3f'); }
  for (let x = 9; x < 25; x += 4) { ellipse(p, x, 20, 1, 2, '#483e36'); rect(p, x - 1, 21, 3, 3, '#483e36'); }
  rect(p, 5, 25, 22, 2, C.leaf);
}
function drawEiffel(p: Pixels): void {
  line(p, 16, 6, 8, 26, C.lightGold); line(p, 16, 6, 24, 26, C.lightGold); line(p, 8, 26, 24, 26, C.lightGold);
  line(p, 11, 19, 21, 19, C.gold); line(p, 12, 15, 20, 15, C.lightGold); line(p, 14, 11, 18, 11, C.gold);
  rect(p, 15, 5, 2, 3, C.lightGold); line(p, 10, 22, 22, 16, C.gold); line(p, 22, 22, 10, 16, C.gold);
  rect(p, 9, 26, 14, 1, C.ink);
}
function drawLiberty(p: Pixels): void {
  rect(p, 8, 24, 16, 3, '#456c70'); rect(p, 12, 14, 9, 11, '#63a68e');
  ellipse(p, 16, 11, 4, 5, '#73b99a'); rect(p, 12, 8, 9, 2, '#73b99a');
  triangle(p, 16, 4, 6, 9, '#3e8b7f'); rect(p, 12, 18, 8, 2, '#3e8b7f');
  line(p, 20, 15, 25, 7, '#d9b64f'); rect(p, 24, 5, 2, 3, '#f5d783');
  for (const x of [13, 16, 19]) line(p, x, 7, x + (x - 16), 4, C.lightGold);
}
function drawParthenon(p: Pixels): void {
  rect(p, 6, 12, 20, 3, C.stoneLight); triangle(p, 16, 7, 11, 12, C.stone); rect(p, 5, 24, 22, 3, C.stoneDark);
  for (let x = 8; x < 25; x += 4) { rect(p, x, 15, 2, 9, '#eddfbf'); line(p, x, 15, x, 24, '#a5906e'); }
  rect(p, 4, 27, 24, 1, C.leaf);
}
function drawPyramid(p: Pixels): void {
  triangle(p, 16, 9, 12, 26, '#c99550');
  triangle(p, 14, 11, 7, 24, '#edd184');
  for (let y = 18; y < 26; y += 3) line(p, 6 + Math.floor((y - 9) / 2), y, 26 - Math.floor((y - 9) / 2), y, '#8e7047');
  rect(p, 4, 26, 24, 2, '#5e7554');
}
function drawSagrada(p: Pixels): void {
  rect(p, 7, 18, 18, 9, '#d0a477');
  for (const [x, h] of [[8, 9], [12, 5], [18, 6], [22, 10]]) {
    triangle(p, x + 1, 14 - h / 2, 2, 14, '#c49368'); rect(p, x, 14, 3, h, '#dfb48a');
    line(p, x + 1, 8, x + 1, 5, C.lightGold);
  }
  for (let x = 9; x < 24; x += 4) { ellipse(p, x, 21, 1, 2, '#634d47'); rect(p, x - 1, 22, 3, 4, '#634d47'); }
  rect(p, 5, 27, 22, 1, C.leaf);
}
function drawStBasils(p: Pixels): void {
  rect(p, 7, 18, 18, 9, '#cf654a');
  for (const [x, color] of [[9, '#529877'], [14, '#d6a941'], [19, '#6d8eb4'], [23, '#d56b54']] as [number, string][]) {
    rect(p, x - 2, 12, 4, 8, color); ellipse(p, x, 12, 2, 3, color); rect(p, x - 1, 7, 2, 3, C.lightGold);
  }
  for (let x = 9; x < 24; x += 4) { put(p, x, 22, C.ink); put(p, x, 23, C.ink); }
  rect(p, 5, 27, 22, 1, C.leaf);
}
function drawGreatWall(p: Pixels): void {
  triangle(p, 11, 8, 10, 24, '#536e68'); triangle(p, 24, 11, 9, 23, '#73836b');
  line(p, 5, 23, 11, 20, C.stoneLight); line(p, 11, 20, 17, 22, C.stoneLight); line(p, 17, 22, 25, 17, C.stoneLight); line(p, 25, 17, 28, 19, C.stoneLight);
  line(p, 5, 21, 11, 18, C.gold); line(p, 11, 18, 17, 20, C.gold); line(p, 17, 20, 25, 15, C.gold);
  rect(p, 8, 17, 4, 5, '#bc9566'); rect(p, 7, 16, 6, 2, C.stoneLight); rect(p, 22, 14, 4, 5, '#bc9566'); rect(p, 21, 13, 6, 2, C.stoneLight);
  rect(p, 4, 25, 24, 3, '#537553');
}
function drawStonehenge(p: Pixels): void {
  ellipse(p, 23, 9, 4, 4, '#efc96e');
  for (const [x, y, h] of [[7, 17, 9], [12, 14, 12], [20, 15, 11], [25, 18, 8]] as [number, number, number][]) {
    rect(p, x, y, 3, h, '#817967'); rect(p, x - 1, y, 5, 2, '#a59a7d');
    put(p, x, y + 3, '#625f55'); put(p, x + 2, y + 7, '#c2b38e');
  }
  rect(p, 5, 26, 22, 2, '#647755');
}
function drawPetra(p: Pixels): void {
  rect(p, 5, 7, 22, 20, '#a7533f');
  for (let x = 5; x < 28; x += 4) line(p, x, 8, x + 2, 13, '#c57453');
  triangle(p, 16, 9, 9, 13, '#e0b477'); rect(p, 9, 13, 14, 3, '#dfba82');
  for (let x = 10; x < 24; x += 4) { rect(p, x, 16, 2, 9, '#edcf9b'); rect(p, x + 1, 18, 1, 7, '#8e4a3c'); }
  rect(p, 14, 21, 4, 6, '#302d36'); rect(p, 5, 26, 22, 2, '#75463f');
}
function drawAngkor(p: Pixels): void {
  rect(p, 5, 22, 22, 5, '#bc9864');
  for (const [x, h] of [[7, 8], [12, 12], [18, 12], [23, 8]] as [number, number][]) {
    rect(p, x, 22 - h, 3, h, '#c3a275'); ellipse(p, x + 1, 22 - h, 2, 3, '#d1b17c');
    put(p, x + 1, 22 - h - 2, C.lightGold);
  }
  rect(p, 15, 16, 2, 11, '#d7b882');
  for (let y = 23; y < 27; y += 2) line(p, 7, y, 25, y, '#8d7455');
  rect(p, 4, 27, 24, 1, C.leaf);
}
function drawMachuPicchu(p: Pixels): void {
  triangle(p, 11, 6, 10, 24, '#668479'); triangle(p, 22, 10, 8, 24, '#789284');
  for (let y = 18; y < 27; y += 3) line(p, 5, y, 27, y, y % 2 ? '#c7b184' : '#9f946f');
  rect(p, 7, 15, 5, 3, '#b5a47b'); rect(p, 14, 13, 5, 4, '#d0bf91'); rect(p, 20, 17, 5, 3, '#b5a47b');
  for (let x = 8; x < 26; x += 4) put(p, x, 25, '#4c765b');
}
function drawPagoda(p: Pixels): void {
  for (let y = 8, width = 5; y < 24; y += 5, width += 2) {
    rect(p, 16 - Math.floor(width / 2) + 2, y + 2, width - 4, 4, '#b85c42');
    line(p, 16 - width, y + 2, 16 + width, y + 2, '#d99a53'); line(p, 16 - width, y + 2, 16, y, '#d99a53'); line(p, 16 + width, y + 2, 16, y, '#d99a53');
  }
  rect(p, 15, 6, 2, 2, C.lightGold); rect(p, 14, 24, 4, 2, C.stoneDark); rect(p, 6, 27, 20, 1, C.leaf);
}
function drawBridge(p: Pixels): void {
  rect(p, 4, 22, 24, 6, C.water); line(p, 5, 21, 16, 13, '#bc4c42'); line(p, 16, 13, 27, 21, '#bc4c42');
  line(p, 5, 20, 27, 20, '#e1aa56'); line(p, 7, 18, 25, 18, '#d7864c');
  for (const x of [8, 12, 16, 20, 24]) line(p, x, 18, x, 21, '#d7864c');
  for (let x = 6; x < 28; x += 5) put(p, x, 25, C.waterLight);
}
function drawWindmill(p: Pixels): void {
  rect(p, 13, 15, 6, 12, '#c88957'); triangle(p, 16, 12, 5, 16, '#a95342');
  ellipse(p, 16, 14, 2, 2, C.lightGold);
  for (const [x, y] of [[16, 5], [8, 14], [16, 23], [24, 14]]) line(p, 16, 14, x, y, '#efe0b4');
  line(p, 8, 14, 14, 13, '#d7aa62'); line(p, 16, 5, 17, 12, '#d7aa62');
  rect(p, 5, 27, 22, 1, C.leaf);
}
function drawGothic(p: Pixels): void {
  rect(p, 7, 8, 18, 19, '#6c8796');
  for (const x of [8, 21]) { triangle(p, x + 2, 5, 3, 13, '#a0b6b4'); rect(p, x, 12, 5, 15, '#7799a0'); }
  ellipse(p, 16, 16, 6, 6, '#dfc476'); ellipse(p, 16, 16, 4, 4, '#477791');
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(p, 16, 16, Math.round(16 + Math.cos(a) * 5), Math.round(16 + Math.sin(a) * 5), C.stoneLight); }
  rect(p, 13, 23, 6, 4, C.ink);
}
function drawLighthouse(p: Pixels): void {
  rect(p, 4, 23, 24, 5, C.water); rect(p, 13, 11, 7, 14, C.white); triangle(p, 16, 8, 5, 12, C.red);
  rect(p, 13, 10, 7, 2, C.gold); rect(p, 15, 5, 3, 4, '#f8e6a5');
  line(p, 13, 8, 6, 11, '#f5d783'); line(p, 19, 8, 26, 11, '#f5d783');
  rect(p, 14, 16, 2, 3, C.blue); rect(p, 17, 16, 2, 3, C.blue);
  for (let x = 6; x < 27; x += 5) put(p, x, 25, C.waterLight);
}
function drawClocktower(p: Pixels): void {
  rect(p, 11, 13, 10, 14, '#9a6e59'); triangle(p, 16, 6, 7, 14, '#53616b');
  rect(p, 13, 15, 6, 6, '#e9d6a5'); ellipse(p, 16, 18, 2, 2, C.ink); line(p, 16, 18, 16, 16, C.ink); line(p, 16, 18, 18, 18, C.ink);
  rect(p, 14, 23, 4, 4, C.ink); rect(p, 7, 27, 18, 1, C.leaf);
}
function drawWaterLilies(p: Pixels, rng: Rng): void {
  rect(p, 4, 18, 24, 10, '#497c72');
  for (let i = 0; i < 13; i++) { const x = randInt(rng, 5, 26), y = randInt(rng, 6, 21); rect(p, x, y, randInt(rng, 2, 4), 1, pick(rng, ['#86a37c', '#aec18b', '#d0c58a'])); }
  for (const [x, y] of [[9, 18], [21, 22], [16, 13]]) { ellipse(p, x, y, 3, 1, '#c7b7d5'); ellipse(p, x, y, 1, 1, '#f1d492'); rect(p, x - 4, y + 1, 8, 1, '#4f987d'); }
  line(p, 6, 23, 26, 23, '#69a694');
}
function drawWave(p: Pixels): void {
  rect(p, 4, 21, 24, 7, '#36788e');
  triangle(p, 14, 8, 12, 25, '#24678d');
  line(p, 5, 19, 10, 15, '#d8e5d5'); line(p, 10, 15, 14, 19, '#d8e5d5');
  line(p, 14, 19, 18, 13, '#f1e6cf'); line(p, 18, 13, 23, 18, '#f1e6cf');
  for (const [x, y] of [[8, 23], [14, 26], [22, 22]]) { put(p, x, y, C.waterLight); put(p, x + 1, y, C.white); }
  ellipse(p, 24, 8, 2, 2, '#e3c66d');
}
function drawCanalHouses(p: Pixels): void {
  rect(p, 4, 24, 24, 4, '#39778a');
  for (const [x, w, h, color] of [[6, 5, 12, '#bf594b'], [12, 5, 16, '#d6ad67'], [18, 6, 13, '#65858a'] ] as [number, number, number, string][]) {
    rect(p, x, 24 - h, w, h, color); triangle(p, x + Math.floor(w / 2), 23 - h, Math.floor(w / 2), 24 - h, '#59494a');
    for (let y = 26 - h; y < 22; y += 4) rect(p, x + 1, y, 2, 2, '#263b4b');
  }
  for (let x = 6; x < 28; x += 5) line(p, x, 26, x + 3, 26, C.waterLight);
}
function drawBellTower(p: Pixels): void {
  rect(p, 10, 12, 12, 15, '#d1b88b'); rect(p, 12, 7, 8, 6, '#be9f70');
  triangle(p, 16, 4, 6, 8, '#a65347'); rect(p, 12, 14, 8, 2, '#ead5a6');
  for (const x of [13, 17]) { ellipse(p, x, 18, 1, 2, '#293445'); rect(p, x, 18, 1, 4, '#293445'); put(p, x, 22, C.lightGold); }
  rect(p, 14, 23, 4, 4, '#493d37'); rect(p, 7, 27, 18, 1, C.leaf);
}
function drawJapaneseGarden(p: Pixels, rng: Rng): void {
  rect(p, 4, 20, 24, 8, '#4b8290'); triangle(p, 21, 8, 7, 19, '#829879');
  for (let i = 0; i < 10; i++) { const x = randInt(rng, 6, 26), y = randInt(rng, 7, 17); put(p, x, y, pick(rng, ['#f0c5be', '#e4a9aa', '#f4d0bd'])); }
  line(p, 8, 25, 13, 23, '#d4bc8c'); line(p, 13, 23, 18, 25, '#d4bc8c'); line(p, 18, 25, 24, 22, '#d4bc8c');
  for (const [x, y] of [[7, 23], [12, 22], [18, 23], [24, 21]]) ellipse(p, x, y, 2, 1, '#9b9475');
  rect(p, 6, 27, 21, 1, '#51745d');
}
function drawSunflowerStudy(p: Pixels): void {
  for (const [x, y] of [[11, 12], [21, 15], [16, 9]] as [number, number][]) {
    line(p, x, y + 4, x, 26, '#537a50');
    for (let a = 0; a < 8; a++) { const px = Math.round(x + Math.cos(a * Math.PI / 4) * 4), py = Math.round(y + Math.sin(a * Math.PI / 4) * 4); put(p, px, py, '#edc450'); }
    ellipse(p, x, y, 2, 2, '#71482f'); put(p, x - 1, y - 1, '#987044');
  }
  for (const [x, y] of [[11, 22], [21, 23], [16, 19]] as [number, number][]) { ellipse(p, x - 2, y, 2, 1, C.leafLight); ellipse(p, x + 2, y + 2, 2, 1, C.leaf); }
  rect(p, 5, 27, 22, 1, C.stoneDark);
}
function drawVase(p: Pixels): void {
  rect(p, 13, 8, 6, 3, C.brick); rect(p, 11, 11, 10, 3, C.brickLight); ellipse(p, 16, 19, 7, 8, C.brick); rect(p, 12, 14, 8, 9, '#b9634b');
  line(p, 16, 10, 16, 5, C.leaf); line(p, 16, 8, 11, 5, C.leafLight); line(p, 16, 7, 21, 4, C.leaf);
  for (const [x, y] of [[10, 5], [21, 4], [15, 4]]) { put(p, x, y, '#d8b866'); put(p, x + 1, y, C.red); }
  rect(p, 7, 27, 18, 1, C.stoneDark);
}
function drawHouse(p: Pixels): void {
  rect(p, 9, 15, 14, 12, '#e4c99a'); triangle(p, 16, 8, 10, 16, C.brick); rect(p, 13, 20, 5, 7, '#765645');
  rect(p, 10, 17, 4, 4, '#92c1c1'); rect(p, 19, 17, 3, 4, '#92c1c1'); rect(p, 11, 17, 1, 4, C.white); rect(p, 20, 17, 1, 4, C.white);
  rect(p, 5, 26, 22, 2, C.leaf); rect(p, 22, 12, 2, 6, C.stoneDark);
}
function drawFountain(p: Pixels): void {
  rect(p, 6, 23, 20, 4, C.stoneDark); rect(p, 8, 22, 16, 2, C.water); rect(p, 13, 17, 6, 5, C.stoneLight);
  ellipse(p, 16, 16, 4, 2, C.waterLight); rect(p, 15, 8, 2, 7, '#83bdca');
  line(p, 16, 8, 11, 12, C.waterLight); line(p, 16, 8, 21, 12, C.waterLight);
  rect(p, 5, 27, 22, 1, C.leaf);
}
function drawCup(p: Pixels): void {
  rect(p, 10, 12, 12, 12, '#e7dfc8'); rect(p, 11, 14, 10, 8, '#5c83a3');
  rect(p, 13, 16, 6, 2, C.white); rect(p, 15, 14, 2, 6, C.white); ellipse(p, 22, 17, 3, 4, '#e7dfc8'); ellipse(p, 22, 17, 1, 2, '#263b4c');
  rect(p, 9, 24, 14, 2, C.stoneDark); rect(p, 14, 9, 2, 2, '#a96d4b');
}
function drawLantern(p: Pixels): void {
  rect(p, 11, 10, 10, 14, '#c94f3e'); rect(p, 13, 12, 6, 10, '#f4c66c');
  rect(p, 10, 9, 12, 2, C.gold); rect(p, 10, 23, 12, 2, C.gold); line(p, 16, 9, 16, 5, C.lightGold); rect(p, 14, 4, 4, 1, C.lightGold);
  for (let x = 11; x < 22; x += 3) line(p, x, 10, x, 24, '#a84438');
  rect(p, 15, 25, 2, 2, C.lightGold);
}
function drawStall(p: Pixels, rng: Rng): void {
  rect(p, 7, 13, 18, 14, '#956341'); rect(p, 5, 11, 22, 4, C.red);
  for (let x = 7; x < 27; x += 5) rect(p, x, 11, 2, 4, C.cream);
  rect(p, 10, 18, 12, 5, '#e9c777'); rect(p, 10, 23, 12, 3, '#664d3c');
  for (const x of [12, 16, 20]) { ellipse(p, x, 18, 2, 2, pick(rng, [C.red, C.leafLight, '#d3a44f'])); }
  rect(p, 5, 27, 22, 1, C.stoneDark);
}
function drawApple(p: Pixels): void {
  ellipse(p, 16, 19, 8, 7, '#cb443c'); ellipse(p, 12, 17, 4, 5, '#e35c45'); rect(p, 15, 9, 2, 5, '#70462e');
  ellipse(p, 20, 11, 4, 2, C.leafLight); put(p, 12, 18, '#f08b57'); put(p, 21, 19, '#a73136'); rect(p, 7, 27, 18, 1, C.stoneDark);
}
function drawRose(p: Pixels): void {
  line(p, 16, 14, 16, 27, C.leaf); line(p, 16, 21, 10, 18, C.leafLight); line(p, 16, 22, 22, 18, C.leafLight);
  ellipse(p, 16, 11, 5, 5, '#bd4052'); ellipse(p, 13, 10, 3, 3, '#df6970'); ellipse(p, 19, 10, 3, 3, '#d95567'); ellipse(p, 16, 12, 2, 2, '#f0bf76');
  for (let x = 7; x < 26; x += 5) put(p, x, 27, C.leafLight);
}
function drawKettle(p: Pixels): void {
  ellipse(p, 15, 19, 7, 7, '#477b9b'); rect(p, 10, 17, 11, 8, '#4b85a6');
  ellipse(p, 15, 13, 5, 2, '#77abc0'); rect(p, 13, 10, 4, 2, '#d7c88e'); rect(p, 14, 8, 2, 2, '#9a774b');
  line(p, 21, 16, 26, 13, '#77abc0'); line(p, 26, 13, 27, 17, '#477b9b'); line(p, 10, 16, 7, 14, '#d5b969'); line(p, 7, 14, 7, 22, '#d5b969');
  rect(p, 9, 26, 14, 2, C.stoneDark);
}
function drawSeashell(p: Pixels): void {
  ellipse(p, 16, 19, 10, 7, '#db9d81');
  for (let x = 8; x <= 24; x += 2) line(p, 16, 25, x, 13 + Math.abs(16 - x) / 2, '#f2c5a6');
  line(p, 7, 21, 11, 25, '#bd7968'); line(p, 25, 21, 21, 25, '#bd7968');
  rect(p, 7, 26, 18, 1, '#6c8b8a'); put(p, 10, 27, C.lightGold); put(p, 23, 27, C.cream);
}
function drawPatch(p: Pixels): void {
  rect(p, 8, 8, 16, 16, '#9b8057'); rect(p, 10, 10, 12, 12, '#ba9b68');
  for (let x = 9; x < 24; x += 3) { put(p, x, 9, C.cream); put(p, x, 22, C.cream); }
  for (let y = 12; y < 21; y += 3) { put(p, 9, y, C.cream); put(p, 22, y, C.cream); }
  rect(p, 14, 13, 4, 6, '#64745a'); put(p, 15, 12, C.leafLight); put(p, 17, 19, C.gold);
}
function drawStoneArch(p: Pixels): void {
  rect(p, 9, 10, 14, 17, '#987f60'); rect(p, 13, 13, 6, 14, '#273849'); ellipse(p, 16, 14, 3, 3, '#273849');
  for (let y = 11; y < 27; y += 4) line(p, 9, y, 13, y, '#d0b68a');
  rect(p, 7, 27, 18, 1, C.leaf);
}
function drawPaperBoat(p: Pixels): void {
  rect(p, 4, 21, 24, 7, '#497e8c'); triangle(p, 16, 10, 9, 21, '#eee7d6'); line(p, 16, 9, 16, 22, '#b8a984');
  triangle(p, 16, 13, 5, 20, '#d8ceba'); line(p, 6, 21, 16, 26, C.white); line(p, 16, 26, 26, 21, C.white);
  line(p, 5, 25, 11, 24, C.waterLight); line(p, 20, 25, 27, 24, C.waterLight);
}
function drawChalkStar(p: Pixels): void {
  const points = [[16, 8], [18, 14], [25, 14], [20, 18], [22, 25], [16, 21], [10, 25], [12, 18], [7, 14], [14, 14]];
  for (let i = 0; i < points.length; i++) line(p, points[i][0], points[i][1], points[(i + 1) % points.length][0], points[(i + 1) % points.length][1], '#e5d5a8');
  put(p, 15, 15, '#eee0b3'); put(p, 17, 18, '#b9a887'); put(p, 12, 13, '#b9a887');
}
function drawRobot(p: Pixels): void {
  rect(p, 10, 12, 12, 12, '#8799a0'); rect(p, 12, 8, 8, 6, '#bdc6b9'); line(p, 16, 8, 16, 5, '#8d9b9b'); put(p, 16, 4, C.red);
  put(p, 14, 10, C.blue); put(p, 18, 10, C.blue); rect(p, 13, 17, 6, 2, C.ink); rect(p, 13, 21, 2, 2, C.gold); rect(p, 17, 21, 2, 2, C.red);
  line(p, 10, 15, 7, 19, '#8799a0'); line(p, 22, 15, 25, 19, '#8799a0'); rect(p, 12, 25, 3, 2, C.stoneDark); rect(p, 17, 25, 3, 2, C.stoneDark);
}
function drawHut(p: Pixels): void {
  rect(p, 9, 17, 14, 10, '#9a714b'); triangle(p, 16, 8, 11, 18, '#75804d');
  for (let y = 12; y < 18; y += 2) line(p, 7 + (y - 12), y, 25 - (y - 12), y, '#9baa5d');
  rect(p, 14, 21, 4, 6, '#463d31'); put(p, 11, 19, C.gold); put(p, 20, 19, C.gold); rect(p, 6, 27, 20, 1, C.leaf);
}
function drawPencilStudy(p: Pixels): void {
  rect(p, 5, 5, 22, 22, '#d8ceb5');
  line(p, 8, 23, 14, 10, '#736b5e'); line(p, 14, 10, 22, 23, '#736b5e'); line(p, 8, 23, 22, 23, '#736b5e');
  line(p, 11, 22, 14, 15, '#a49a83'); line(p, 14, 15, 19, 22, '#a49a83');
  line(p, 7, 25, 24, 25, '#a49a83'); line(p, 10, 27, 22, 27, '#a49a83');
}
function drawPebble(p: Pixels): void {
  rect(p, 6, 24, 20, 4, '#57736b'); ellipse(p, 16, 20, 8, 5, '#847c68'); ellipse(p, 14, 18, 5, 3, '#a49b82');
  put(p, 12, 17, '#c2b99b'); put(p, 19, 19, '#6c675c'); line(p, 6, 26, 26, 26, C.waterLight);
}
function drawWoodenTop(p: Pixels): void {
  rect(p, 15, 6, 2, 5, '#a67c4f');
  triangle(p, 16, 10, 8, 23, '#b98245'); ellipse(p, 16, 14, 6, 3, '#d2a45d');
  rect(p, 9, 15, 14, 2, '#7b5437'); rect(p, 11, 18, 10, 2, '#d2a45d');
  triangle(p, 16, 19, 5, 26, '#9c673c'); put(p, 16, 27, '#705039');
  line(p, 8, 27, 24, 27, '#657a64');
}

export function drawPixels(canvas: HTMLCanvasElement, pixels: Pixels): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.max(1, Math.floor(canvas.width / pixels[0].length));
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  pixels.forEach((row, y) => row.forEach((color, x) => {
    if (color) { ctx.fillStyle = color; ctx.fillRect(x * scale, y * scale, scale, scale); }
  }));
}
