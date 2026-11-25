import './style.css';
import { Game } from './game';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found!');
    return;
  }

  new Game(canvas);
});
