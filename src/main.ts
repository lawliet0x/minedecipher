import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { Hub } from './ui/hub';
import { RoundResult } from './game/scoring';
import './style.css';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  backgroundColor: '#090d18',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 900,
    height: 700
  },
  render: { pixelArt: true, antialias: false },
  scene: [GameScene]
});

const hub = new Hub({
  onPlay: (code, mode, level = 1) => { game.scene.start('GameScene', { code, mode, level }); }
});

game.events.on('practice-reward', (amount: number, level: number, score: number) => {
  hub.onPracticeReward(amount, level, score);
});

game.events.on('round-finished', (result: RoundResult) => {
  hub.onRoundFinished(result);
  game.scene.stop('GameScene');
});

game.events.on('return-menu', () => {
  game.scene.stop('GameScene');
  hub.showMenu();
});
