import Phaser from 'phaser';
import { MenuScene } from './scenes/MenuScene';
import { CreationScene } from './scenes/CreationScene';
import { MapScene } from './scenes/MapScene';

// Prototype: real map around Ho Hoang Cau (Hanoi), isometric pixel art.
// 1 game unit = 1 meter. Map data: public/maps/hoang-cau.json (from OSM).
// GĐ7: the game starts at the character creation screen; MapScene reads
// the chosen occupation / traits / appearance from the registry.
// GĐ10: the game boots at the main menu (MenuScene) — New Game /
// Continue (save) / How to play / Settings — then creation, then game.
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
  scene: [MenuScene, CreationScene, MapScene],
};

const game = new Phaser.Game(config);
void game;
