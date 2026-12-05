import Phaser from 'phaser';
import { MapScene } from './scenes/MapScene';

// Prototype: real map around Ho Hoang Cau (Hanoi), isometric pixel art.
// 1 game unit = 1 meter. Map data: public/maps/hoang-cau.json (from OSM).
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#20241f',
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: '100%',
    height: '100%',
  },
  scene: [MapScene],
};

const game = new Phaser.Game(config);
void game;
