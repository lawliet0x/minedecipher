import Phaser from 'phaser';
import { BoardCode, makePuzzle, newBoardCode, Puzzle } from '../game/codes';
import { hashString, mulberry32, randInt, Rng } from '../game/rng';
import { computeCloseness, RARITY_COLOR, RoundResult, RoundStats, scoreRound } from '../game/scoring';
import { chooseCardArt } from '../game/art';
import { getDailyTheme, DailyTheme } from '../game/dailyThemes';

type Tile = { mine: boolean; around: number; open: boolean; flagged: boolean; challenge: boolean };

const COLORS = {
  bg: 0x090d18, panel: 0x111a2b, tile: 0x1b2940, tileOpen: 0x26364e,
  cyan: 0x56e6e0, orange: 0xff9d45, red: 0xff5268, green: 0x8cff9b
};

export class GameScene extends Phaser.Scene {
  private pending?: BoardCode;
  private mode: 'daily' | 'practice' = 'daily';
  private practiceLevel = 1;
  private code: BoardCode = { format: 'ASCII', code: '00000000' };
  private rng: Rng = mulberry32(1);
  private board: Tile[][] = [];
  private rows = 8;
  private cols = 8;
  private mineCount = 10;
  private safeTotal = 54;
  private revealed = 0;
  private moves = 0;
  private gameOver = false;
  private challengePending = false;
  private challengesIssued = 0;
  private challengesFirstTry = 0;
  private mineHit = false;
  private denseCells = 0;
  private result?: RoundResult;
  private currentPuzzle?: Puzzle;
  private challengeMissed = false;
  private challengeAnswered = false;
  private boardX = 0;
  private boardY = 0;
  private cell = 42;
  private boardObjects: Phaser.GameObjects.GameObject[] = [];
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private title!: Phaser.GameObjects.Text;
  private subtitle!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private cardText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private dailyTheme: DailyTheme = getDailyTheme();
  private weatherTimer?: Phaser.Time.TimerEvent;
  private readonly onResize = (): void => this.layout();

  constructor() { super('GameScene'); }

  init(data?: { code?: BoardCode; mode?: 'daily' | 'practice'; level?: number }): void {
    this.pending = data?.code;
    this.mode = data?.mode ?? 'daily';
    this.practiceLevel = Math.max(1, data?.level ?? 1);
    this.dailyTheme = getDailyTheme();
  }

  create(): void {
    this.boardObjects = [];
    this.overlay = [];
    this.result = undefined;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.drawBackdrop();
    this.title = this.add.text(0, 0, 'MINE_DECIPHER', this.textStyle(22, this.dailyTheme.accent, true)).setOrigin(0.5);
    this.subtitle = this.add.text(0, 0, '', this.textStyle(11, '#b7c7dc')).setOrigin(0.5);
    this.scoreText = this.add.text(0, 0, '', this.textStyle(13, '#ffffff')).setOrigin(0, 0.5);
    this.cardText = this.add.text(0, 0, '', this.textStyle(12, '#ffd09b')).setOrigin(1, 0.5);
    this.statusText = this.add.text(0, 0, '', this.textStyle(12, '#b7c7dc')).setOrigin(0.5);
    this.hintText = this.add.text(0, 0, 'TAP = REVEAL     HOLD OR RIGHT-CLICK = FLAG', this.textStyle(10, '#a9bad0')).setOrigin(0.5);

    this.scale.on('resize', this.onResize);
    this.weatherTimer = this.time.addEvent({ delay: this.dailyTheme.id === 'monsoon' || this.dailyTheme.id === 'winter' ? 170 : 320, loop: true, callback: () => this.spawnSeasonWeather() });
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize); this.weatherTimer?.remove(); });

    if (this.pending) {
      this.startRound(this.pending);
    } else {
      this.subtitle.setText('NO CODE LOADED');
      this.statusText.setText('Pick a code from the hub to play.');
    }
    this.layout();
  }

  private textStyle(size: number, color: string, display = false): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: display ? '"Press Start 2P", monospace' : '"Space Mono", monospace',
      fontSize: `${size}px`, color, fontStyle: 'bold', resolution: 2
    };
  }

  private drawBackdrop(): void {
    const g = this.add.graphics();
    g.lineStyle(1, 0x15243a, 0.5);
    for (let x = 0; x < 1200; x += 40) g.lineBetween(x, 0, x, 900);
    for (let y = 0; y < 900; y += 40) g.lineBetween(0, y, 1200, y);
    const accent = Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color;
    if (this.dailyTheme.id === 'summer') {
      g.fillStyle(0xffd16e, 0.11);
      g.fillCircle(1060, 90, 44);
      g.lineStyle(2, 0xffd16e, 0.16);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        g.lineBetween(1060 + Math.cos(angle) * 52, 90 + Math.sin(angle) * 52, 1060 + Math.cos(angle) * 68, 90 + Math.sin(angle) * 68);
      }
    }
    g.fillStyle(accent, 0.12);
    g.fillCircle(35, 45, 3); g.fillCircle(350, 180, 2); g.fillCircle(900, 620, 3);
  }

  private startRound(code: BoardCode, level = this.practiceLevel): void {
    this.practiceLevel = level;
    this.clearObjects(this.boardObjects);
    this.clearObjects(this.overlay);
    this.currentPuzzle = undefined;
    this.code = code;
    // Practice is a compact 6x6 mini-level; daily challenges use the full 8x8 board.
    // Practice levels scale up gradually: board size and mine density both rise.
    const practiceTier = Math.floor((this.practiceLevel - 1) / 3);
    this.rows = this.mode === 'practice' ? Math.min(8, 6 + practiceTier) : 8;
    this.cols = this.rows;
    this.mineCount = this.mode === 'practice'
      ? Math.min(this.rows * this.cols - 10, 4 + Math.floor((this.practiceLevel - 1) / 2))
      : 7;
    this.safeTotal = this.rows * this.cols - this.mineCount;
    // The board is derived from the code, so every code gives a different, reproducible minefield.
    this.rng = mulberry32(hashString(`${code.format}:${code.code}`));
    this.board = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => ({ mine: false, around: 0, open: false, flagged: false, challenge: false }))
    );
    let placed = 0;
    while (placed < this.mineCount) {
      const r = randInt(this.rng, 0, this.rows - 1), c = randInt(this.rng, 0, this.cols - 1);
      if (!this.board[r][c].mine) { this.board[r][c].mine = true; placed++; }
    }
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && this.board[r + dr]?.[c + dc]?.mine) count++;
      }
      this.board[r][c].around = count;
    }
    this.denseCells = 0;
    this.board.forEach(row => row.forEach(t => { if (!t.mine && t.around >= 3) this.denseCells++; }));

    this.revealed = 0; this.moves = 0; this.gameOver = false; this.challengePending = false;
    this.challengesIssued = 0; this.challengesFirstTry = 0; this.mineHit = false;
    this.result = undefined;
    // Keep the answer hidden until the end-of-round code trace.
    this.subtitle.setText(`${this.mode === 'practice' ? `PRACTICE  ·  LEVEL ${this.practiceLevel}` : 'DAILY'}  ·  ${code.format} GRID  ·  ${this.dailyTheme.name.toUpperCase()}`);
    this.statusText.setText('Tap a tile to scan it. Avoid the mines.');
    this.drawBoard();
    this.updateHud();
  }

  private layout(): void {
    const w = this.scale.width, h = this.scale.height;
    const short = h < 440;
    const compact = w < 560 || short;
    this.title.setPosition(w / 2, short ? 16 : compact ? 30 : 42).setFontSize(compact ? 17 : 26);
    this.subtitle.setPosition(w / 2, short ? 34 : compact ? 55 : 75).setFontSize(compact ? 7 : 9);
    // Keep the two HUD lines separate: long labels previously collided on desktop.
    this.scoreText.setOrigin(0.5).setPosition(w / 2, short ? 50 : compact ? 82 : 112)
      .setFontSize(compact ? 8 : 12);
    this.cardText.setOrigin(0.5).setPosition(w / 2, short ? 66 : compact ? 101 : 135)
      .setFontSize(compact ? 9 : 11);
    this.statusText.setPosition(w / 2, h - (short ? 27 : compact ? 50 : 62)).setFontSize(compact ? 8 : 12);
    this.hintText.setPosition(w / 2, h - (short ? 9 : compact ? 20 : 28)).setFontSize(compact ? 6 : 8);

    const topReserve = short ? 82 : compact ? 124 : 158;
    const bottomReserve = short ? 38 : compact ? 70 : 90;
    this.cell = Math.max(14, Math.floor(Math.min((w - 28) / this.cols, (h - topReserve - bottomReserve) / this.rows, compact ? 48 : 58)));
    this.boardX = Math.floor((w - this.cell * this.cols) / 2);
    this.boardY = Math.floor(topReserve + Math.max(0, (h - topReserve - bottomReserve - this.cell * this.rows) / 2));
    if (this.challengePending && this.currentPuzzle) this.showChallenge(true);
    else if (this.gameOver && this.result) this.showEnd();
    else this.drawBoard();
  }

  private drawBoard(): void {
    this.clearObjects(this.boardObjects);
    if (!this.board.length) return;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const t = this.board[r][c];
      const x = this.boardX + c * this.cell, y = this.boardY + r * this.cell;
      const accent = Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color;
      const bg = this.add.rectangle(x + 1, y + 1, this.cell - 3, this.cell - 3, t.open ? COLORS.tileOpen : COLORS.tile)
        .setOrigin(0).setStrokeStyle(1, t.open ? accent : 0x30445f);
      this.boardObjects.push(bg);

      if (t.open) {
        const label = t.mine ? '✹' : (t.around ? String(t.around) : '·');
        const color = t.mine ? '#ff5268' : this.numberColor(t.around);
        this.boardObjects.push(this.add.text(x + this.cell / 2, y + this.cell / 2, label,
          this.textStyle(Math.max(12, this.cell * 0.36), color)).setOrigin(0.5));
        if (!t.mine && t.challenge) {
          this.boardObjects.push(this.add.text(x + this.cell - 5, y + 4, '◆', this.textStyle(7, '#ff9d45')).setOrigin(1, 0));
        }
      } else if (t.flagged) {
        this.boardObjects.push(this.add.text(x + this.cell / 2, y + this.cell / 2, '⚑',
          this.textStyle(this.cell * 0.36, '#ffb66f')).setOrigin(0.5));
      }

      if (!t.open && !this.gameOver) {
        const hit = this.add.rectangle(x + this.cell / 2, y + this.cell / 2, this.cell - 2, this.cell - 2, 0xffffff, 0.001)
          .setInteractive();
        let pressTimer: Phaser.Time.TimerEvent | undefined;
        let longPressed = false;
        hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
          if (p.rightButtonDown()) { this.toggleFlag(r, c); return; }
          longPressed = false;
          pressTimer = this.time.delayedCall(450, () => { longPressed = true; this.toggleFlag(r, c); });
        });
        hit.on('pointerup', (p: Phaser.Input.Pointer) => {
          if (p.rightButtonReleased()) return;
          if (pressTimer && !longPressed) {
            pressTimer.remove(false);
            pressTimer = undefined;
            this.reveal(r, c);
          }
        });
        hit.on('pointerover', () => bg.setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color));
        hit.on('pointerout', () => {
          bg.setStrokeStyle(1, 0x30445f);
          pressTimer?.remove(false);
          pressTimer = undefined;
          longPressed = false;
        });
        this.boardObjects.push(hit);
      }
    }
  }

  private numberColor(n: number): string {
    return ['#91a4bd', '#56e6e0', '#8cff9b', '#ffb66f', '#ff7890', '#d5a4ff', '#f2f6ff', '#ff5268', '#ff5268'][n] || '#f2f6ff';
  }

  private reveal(r: number, c: number): void {
    if (this.gameOver || this.challengePending) return;
    const t = this.board[r][c];
    if (t.open || t.flagged) return;
    if (this.moves === 0 && t.mine) this.moveMineAway(r, c);
    t.open = true;
    if (t.mine) {
      this.mineHit = true;
      this.endRound(false);
      return;
    }
    this.moves++;
    this.revealed++;
    if (t.around === 0) this.floodReveal(r, c);
    if (this.revealed >= this.safeTotal) { this.endRound(true); return; }

    const needsChallenge = this.moves % 4 === 0; // a little more room to read the board between signals
    if (needsChallenge) t.challenge = true;
    this.drawBoard();
    this.updateHud();
    if (needsChallenge) this.showChallenge();
  }

  private moveMineAway(r: number, c: number): void {
    this.board[r][c].mine = false;
    const candidates: Array<[number, number]> = [];
    for (let rr = 0; rr < this.rows; rr++) for (let cc = 0; cc < this.cols; cc++) {
      if (!(rr === r && cc === c) && !this.board[rr][cc].mine) candidates.push([rr, cc]);
    }
    if (candidates.length) {
      const [rr, cc] = candidates[randInt(this.rng, 0, candidates.length - 1)];
      this.board[rr][cc].mine = true;
    }
    for (let rr = 0; rr < this.rows; rr++) for (let cc = 0; cc < this.cols; cc++) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && this.board[rr + dr]?.[cc + dc]?.mine) count++;
      }
      this.board[rr][cc].around = count;
    }
  }

  private floodReveal(r: number, c: number): void {
    // A zero opens only its immediate neighbors. Avoid the old recursive cascade that
    // could uncover a huge part of the field from one tap.
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      const t = this.board[nr]?.[nc];
      if (t && !t.open && !t.mine && !t.flagged) {
        t.open = true;
        this.revealed++;
      }
    }
  }

  private toggleFlag(r: number, c: number): void {
    if (this.gameOver || this.challengePending) return;
    const t = this.board[r][c];
    if (t.open) return;
    t.flagged = !t.flagged;
    this.drawBoard();
    this.updateHud();
  }

  private showChallenge(rebuild = false): void {
    this.challengePending = true;
    if (!rebuild) {
      this.challengesIssued++;
      // Keep practice approachable but varied: alternate single-letter and two-letter
      // decodes. Daily mode uses the two-byte version to keep its puzzles challenging.
      const puzzleDifficulty = this.mode === 'daily' || this.challengesIssued % 2 === 0 ? 'hard' : 'normal';
      this.currentPuzzle = makePuzzle(this.code.format, this.rng, puzzleDifficulty);
      this.challengeMissed = false;
      this.challengeAnswered = false;
    }
    this.clearObjects(this.overlay);
    const p = this.currentPuzzle;
    if (!p) return;
    const w = this.scale.width, h = this.scale.height, x = w / 2, y = h / 2;
    const panelW = Math.min(w - 24, 520);
    const compact = w < 560 || h < 440;
    const panelH = Math.max(190, Math.min(h - 20, compact ? 360 : 340));
    const top = y - panelH / 2;

    const shade = this.add.rectangle(x, y, w, h, 0x03060d, 0.86).setInteractive();
    const themeAccent = Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color;
    const themeSecondary = Phaser.Display.Color.HexStringToColor(this.dailyTheme.secondary).color;
    const panel = this.add.rectangle(x, y, panelW, panelH, COLORS.panel).setStrokeStyle(2, themeAccent);
    const tag = this.add.text(x, top + 23, `DECODE CHALLENGE  /  ${p.kind}`, this.textStyle(compact ? 8 : 11, this.dailyTheme.accent)).setOrigin(0.5);
    const question = this.add.text(x, top + panelH * 0.30, p.prompt,
      { ...this.textStyle(compact ? 12 : 14, '#ffffff'), align: 'center', lineSpacing: 10,
        wordWrap: { width: panelW - 44 }, fixedWidth: panelW - 44,
        maxLines: 4 }) .setOrigin(0.5);
    const feedback = this.add.text(x, top + panelH - 18,
      this.challengeAnswered ? (this.challengeMissed ? 'CORRECT! (no first-try bonus)' : 'CORRECT! FIRST TRY') : 'Choose the correct answer',
      this.textStyle(compact ? 8 : 10, this.challengeAnswered ? '#8cff9b' : '#b7c7dc')).setOrigin(0.5);
    this.overlay.push(shade, panel, tag, question, feedback);

    // Two columns prevent long answers from colliding on narrow screens.
    const gap = 8, bw = Math.min(190, (panelW - 50) / 2), bh = Math.max(32, Math.min(48, Math.floor((panelH - 130) / 2)));
    const startX = x - (bw + gap / 2);
    p.options.forEach((option, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const row2Y = top + panelH - 42 - bh / 2;
      const row1Y = row2Y - bh - 8;
      const bx = startX + col * (bw + gap) + bw / 2, by = row === 0 ? row1Y : row2Y;
      const rect = this.add.rectangle(bx, by, bw, bh, 0x1b2940).setStrokeStyle(1, themeSecondary).setInteractive({ useHandCursor: true });
      const txt = this.add.text(bx, by, option, { ...this.textStyle(compact ? 13 : 16, '#ffd09b'), align: 'center', wordWrap: { width: bw - 16 } }).setOrigin(0.5);
      this.overlay.push(rect, txt);
      rect.on('pointerdown', () => {
        if (this.challengeAnswered) return;
        if (option === p.answer) {
          this.challengeAnswered = true;
          if (!this.challengeMissed) this.challengesFirstTry++;
          this.playThemeSolveAnimation();
          feedback.setText(this.challengeMissed ? 'CORRECT! (no first-try bonus)' : 'CORRECT! FIRST TRY').setColor('#8cff9b');
          this.time.delayedCall(850, () => {
            this.clearObjects(this.overlay);
            this.challengePending = false;
            this.currentPuzzle = undefined;
            this.drawBoard();
            this.updateHud();
          });
        } else {
          this.challengeMissed = true;
          feedback.setText('NOT QUITE — TRY ANOTHER SIGNAL').setColor('#ff7890');
          this.tweens.add({ targets: [rect, txt], x: '+=3', yoyo: true, repeat: 3, duration: 35 });
        }
      });
    });
  }

  /** A small, distinct pixel flourish keyed to today's card-art theme. */
  private playThemeSolveAnimation(): void {
    const w = this.scale.width, h = this.scale.height;
    const cx = w / 2, cy = h / 2;
    const accent = Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color;
    const secondary = Phaser.Display.Color.HexStringToColor(this.dailyTheme.secondary).color;
    const bits: Array<{ x: number; y: number; color: number }> = [];
    const push = (x: number, y: number, color = accent) => bits.push({ x, y, color });
    switch (this.dailyTheme.id) {
      case 'winter': // snowflake expands, then settles
        for (let i = -5; i <= 5; i++) { push(cx + i * 7, cy, secondary); push(cx, cy + i * 7, secondary); if (Math.abs(i) < 4) { push(cx + i * 5, cy + i * 5, accent); push(cx + i * 5, cy - i * 5, accent); } }
        break;
      case 'spring': // rain clears into a small green shoot
        for (let i = 0; i < 10; i++) push(cx + (i - 5) * 10, cy - 35 + (i % 3) * 13, secondary);
        for (let i = 0; i < 5; i++) push(cx, cy + i * 7, accent);
        for (let i = 1; i <= 3; i++) { push(cx - i * 7, cy - i * 4, accent); push(cx + i * 7, cy - i * 4, secondary); }
        break;
      case 'summer': // a square sun rises above the solved signal
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) push(cx + x * 7, cy + y * 7, (x + y) % 2 ? accent : secondary);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; push(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38, secondary); }
        break;
      case 'monsoon': // a short, clear rain curtain passes across the board
        for (let row = 0; row < 5; row++) for (let col = -5; col <= 5; col++) push(cx + col * 13 + row * 4, cy - 48 + row * 22, row % 2 ? accent : secondary);
        break;
      case 'autumn': // paired leaf pixels spiral down from the code
        for (let i = 0; i < 9; i++) { const x = cx + (i - 4) * 12; const y = cy - 35 + (i % 3) * 12; push(x, y, i % 2 ? accent : secondary); push(x + 5, y - 4, accent); }
        break;
    }
    bits.forEach((bit, i) => {
      const pixel = this.add.rectangle(cx, cy, 5, 5, bit.color).setDepth(20).setAlpha(0.95);
      this.tweens.add({ targets: pixel, x: bit.x, y: bit.y, alpha: 0, scale: 0.35, duration: 420 + (i % 5) * 45, ease: 'Cubic.Out', onComplete: () => pixel.destroy() });
    });
  }

  /** Seasonal weather is made from deliberate pixel shapes, not generic glowing particles. */
  private spawnSeasonWeather(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const x = Math.floor(8 + Math.random() * Math.max(1, width - 16));
    const palette = this.dailyTheme.id === 'autumn'
      ? [0xe8a45b, 0xd96e55, 0xb94b3d]
      : this.dailyTheme.id === 'summer'
        ? [0xffd16e, 0xff9850]
        : this.dailyTheme.id === 'spring'
          ? [0x9bdcff, 0xa7df9c]
          : this.dailyTheme.id === 'monsoon'
            ? [0x63c9e8, 0xa5ebed]
            : [0xf2fbff, 0xa9dfff];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const isRain = this.dailyTheme.id === 'spring' || this.dailyTheme.id === 'monsoon';
    const isLeaf = this.dailyTheme.id === 'autumn';
    const piece = this.add.rectangle(x, -8, isRain ? 2 : isLeaf ? 6 : 4, isRain ? 10 : 4, color, isLeaf ? 0.72 : 0.62)
      .setRotation(isRain ? 0.22 : isLeaf ? 0.3 : 0)
      .setDepth(-1);
    const drift = isRain ? (this.dailyTheme.id === 'monsoon' ? 44 : 20) : isLeaf ? 26 : 9;
    this.tweens.add({
      targets: piece,
      x: x + (Math.random() - 0.5) * drift,
      y: height + 12,
      rotation: isLeaf ? 2.8 : piece.rotation,
      duration: isRain ? 1800 : isLeaf ? 4200 : 5400,
      ease: 'Linear',
      onComplete: () => piece.destroy()
    });
  }

  private endRound(won: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.challengePending = false;
    this.board.forEach(row => row.forEach(t => { if (t.mine) t.open = true; }));

    const flagged = this.board.flat().filter(t => t.flagged);
    const stats: RoundStats = {
      won,
      format: this.code.format,
      revealed: this.revealed,
      safeTotal: this.safeTotal,
      challengesIssued: this.challengesIssued,
      challengesFirstTry: this.challengesFirstTry,
      mineHit: this.mineHit,
      flagsPlaced: flagged.length,
      flagsOnMines: flagged.filter(t => t.mine).length,
      denseCells: this.denseCells
    };
    const score = scoreRound(stats);
    // The art pool follows the reward tier: Mona Lisa for Legendary, landmark art for Rare,
    // and deliberately simpler keepsakes for lower tiers.
    const art = chooseCardArt(score.rarity, this.rng);
    this.result = { code: this.code, won, art, ...score };
    if (this.mode === 'practice' && won) this.game.events.emit('practice-reward', 5, this.practiceLevel, score.closeness + score.pattern);

    this.statusText.setText(won ? 'GRID CLEARED — KEY DECODED!' : 'SIGNAL LOST — you hit a mine.');
    this.drawBoard();
    this.updateHud();
    this.showEnd();
  }

  private updateHud(): void {
    const flags = this.board.flat().filter(t => t.flagged).length;
    const close = computeCloseness(this.revealed, this.safeTotal, this.challengesIssued, this.challengesFirstTry);
    this.scoreText.setText(`CLOSENESS ${close}%   /   FLAGS ${flags}/${this.mineCount}`);
    this.cardText.setText(`DECODED ${this.challengesFirstTry}/${this.challengesIssued}`);
  }

  private showEnd(): void {
    const r = this.result;
    if (!r) return;
    this.clearObjects(this.overlay);
    const w = this.scale.width, h = this.scale.height, x = w / 2, y = h / 2;
    const color = RARITY_COLOR[r.rarity];
    const practice = this.mode === 'practice';
    const compact = w < 560 || h < 440;
    const panelH = Math.max(228, Math.min(h - 20, practice ? 320 : 286));
    const top = y - panelH / 2;
    const font = (desktop: number, mobile: number) => compact ? mobile : desktop;

    const shade = this.add.rectangle(x, y, w, h, 0x03060d, 0.86).setInteractive();
    const panel = this.add.rectangle(x, y, Math.min(w - 24, 380), panelH, COLORS.panel).setStrokeStyle(2, r.won ? COLORS.green : COLORS.red);
    const head = this.add.text(x, top + 23, r.won ? 'GRID CLEARED!' : 'SIGNAL LOST',
      this.textStyle(font(15, 11), r.won ? '#8cff9b' : '#ff5268', true)).setOrigin(0.5);
    const rarity = this.add.text(x, top + 50, practice ? 'PRACTICE ROUND' : `${r.rarity} CARD`, this.textStyle(font(13, 10), color, true)).setOrigin(0.5);
    const close = this.add.text(x, top + 76, `SOLVED ${r.closeness}%   PATTERN ${r.pattern}`, this.textStyle(font(11, 8), '#ffffff')).setOrigin(0.5);
    const revealedCount = r.won ? this.code.code.length : Math.max(1, Math.floor(this.code.code.length * r.closeness / 100));
    const codeTrace = `${this.code.code.slice(0, revealedCount)}${'·'.repeat(this.code.code.length - revealedCount)}`;
    const codeTitle = this.add.text(x, top + 108, r.won ? 'FULL CODE DECODED' : `CODE TRACE · ${revealedCount}/${this.code.code.length} SYMBOLS`, this.textStyle(font(9, 7), this.dailyTheme.secondary)).setOrigin(0.5);
    const key = this.add.text(x, top + 132, `KEY ${this.code.format}  ${codeTrace.slice(0, 4)}-${codeTrace.slice(4)}`, this.textStyle(font(11, 8), '#f2fbff')).setOrigin(0.5);
    const practiceReward = practice && r.won ? 5 : 0;
    const coinsY = top + panelH * 0.64;
    const btnY = top + panelH * 0.80;
    const menuY = top + panelH * 0.94;
    const coins = this.add.text(x, coinsY, practice ? (practiceReward ? '+5 PRACTICE COINS' : 'CLEAR THE LEVEL TO EARN 5 COINS') : `+${r.coins} COINS`, this.textStyle(font(11, 8), '#ffd09b')).setOrigin(0.5);
    const accent = Phaser.Display.Color.HexStringToColor(this.dailyTheme.accent).color;
    const btn = this.add.rectangle(x, btnY, Math.min(230, w - 44), compact ? 36 : 42, 0x243b50).setStrokeStyle(2, accent).setInteractive({ useHandCursor: true });
    const label = this.add.text(x, btnY, practice ? (r.won ? 'PLAY NEXT LEVEL' : 'RETRY LEVEL') : 'CLAIM CARD & RETURN', this.textStyle(font(10, 8), this.dailyTheme.accent)).setOrigin(0.5);
    btn.on('pointerdown', () => {
      btn.disableInteractive();
      if (practice) {
        if (r.won) this.practiceLevel++;
        this.startRound(newBoardCode(mulberry32(Date.now() + this.practiceLevel)), this.practiceLevel);
      }
      else this.game.events.emit('round-finished', r);
    });
    this.overlay.push(shade, panel, head, rarity, close, codeTitle, key, coins, btn, label);
    if (practice) {
      const menuBtn = this.add.rectangle(x, menuY, Math.min(190, w - 44), 30, 0x111a2b).setStrokeStyle(1, COLORS.orange).setInteractive({ useHandCursor: true });
      const menuLabel = this.add.text(x, menuY, 'MAIN MENU', this.textStyle(font(10, 8), '#ffd09b')).setOrigin(0.5);
      menuBtn.on('pointerdown', () => this.game.events.emit('return-menu'));
      this.overlay.push(menuBtn, menuLabel);
    }
  }

  private clearObjects(items: Phaser.GameObjects.GameObject[]): void {
    items.forEach(o => o.destroy());
    items.length = 0;
  }
}
