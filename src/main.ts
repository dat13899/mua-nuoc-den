/// <reference types="vite/client" />
import './style.css';
import { Game } from './game';

/** Fade out the inline boot screen once fonts are in and the game has painted a couple of frames */
async function revealGame(started: number) {
  const fonts = document.fonts?.ready ?? Promise.resolve();
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // Keep it up long enough to read instead of flashing
  const minShown = 700 - (performance.now() - started);
  if (minShown > 0) await new Promise((r) => setTimeout(r, minShown));
  document.body.classList.add('booted', 'revealing');
  const boot = document.getElementById('bootScreen');
  if (!boot) return;
  boot.classList.add('done');
  setTimeout(() => {
    boot.remove();
    document.body.classList.remove('revealing');
    clearInterval((window as unknown as { __bootTips?: number }).__bootTips);
  }, 650);
}

window.addEventListener('DOMContentLoaded', () => {
  const started = performance.now();
  const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found!');
    return;
  }

  const game = new Game(canvas);
  // Dev-only handle for debugging in the browser console (e.g. game.dayCycle.time01 = 0.5)
  if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
  void revealGame(started);
});
