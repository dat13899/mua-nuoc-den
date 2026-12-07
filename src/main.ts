import Phaser from 'phaser';
import { MenuScene } from './scenes/MenuScene';
import { CreationScene } from './scenes/CreationScene';
import { MapScene } from './scenes/MapScene';
import { installDisplayScale } from './display';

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
  // Mobile: 5 con trỏ cùng lúc — joystick nổi (1) + pinch zoom (2) +
  // ĐÁNH (1) + 1 nút nữa (TƯƠNG TÁC/CHẠY) bấm cùng lúc. 3 con trỏ cũ
  // không đủ: giữ joystick + pinch đã hết 3, không còn ngón nào cho
  // ĐÁNH. Mặc định Phaser chỉ theo dõi 1 con trỏ nên pinch sẽ không
  // bao giờ thấy ngón thứ 2 (xem node_modules/phaser/src/core/Config.js).
  input: { activePointers: 5 },
  scene: [MenuScene, CreationScene, MapScene],
};

const game = new Phaser.Game(config);
// HiDPI: render the canvas backing store at min(devicePixelRatio, 2)x the
// CSS size (phones are DPR 2-3; without this the browser upscales a
// CSS-sized canvas and everything looks soft). Game coordinates stay in
// CSS pixels — see src/display.ts for the mechanism and its boundaries.
installDisplayScale(game);
// Mobile browsers (iOS Safari / Android Chrome): refresh Phaser scale whenever
// the dynamic address bar collapses/expands or the phone finishes rotating.
if (typeof window !== 'undefined') {
  const refreshScale = (): void => {
    window.requestAnimationFrame(() => game.scale.refresh());
  };
  window.visualViewport?.addEventListener('resize', refreshScale);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(refreshScale, 120);
  });
  // GĐ28: register PWA service worker for fullscreen home-screen install & offline support
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    });
  }
}
void game;
