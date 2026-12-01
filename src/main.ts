/// <reference types="vite/client" />
import './style.css';
import './hud_style.css'; // H1: HUD moi (mockup v5 + P0), nap sau style.css
import { Game } from './game';

type BootProgress = (pct: number, label?: string) => void;
const bootProgress = (window as unknown as { __bootProgress?: BootProgress }).__bootProgress;

/** Fade out the inline boot screen once fonts are in and the game has painted a couple of frames */
async function revealGame(started: number) {
  const fonts = document.fonts?.ready ?? Promise.resolve();
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]);
  bootProgress?.(78, 'Đã nạp xong chữ...');
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  bootProgress?.(100, 'Xuống ghe!');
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

  bootProgress?.(25, 'Đang nhóm bếp...');
  const game = new Game(canvas);
  bootProgress?.(52, 'Đã dựng xong làng...');
  // Dev-only handle for debugging in the browser console (e.g. game.dayCycle.time01 = 0.5)
  if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
  void revealGame(started);
});
