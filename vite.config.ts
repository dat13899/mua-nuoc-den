import { defineConfig } from 'vite';

// Audit 5 E#2: tach bundle 1,5 MB (1 chunk duy nhat, Vite canh bao >500 kB)
// thanh cac chunk theo he. Chi tach cac module LA — game.ts (685 kB minify,
// 40% bundle) van nam o chunk chinh nen chunk chinh van >500 kB; tach het
// game.ts can trich he ra khoi game.ts (viec lon, can quyet rieng). Cac chunk
// nay van tai cung luc mo game (import tinh) — loi chinh la tai song song +
// cache rieng tung he, khong phai giam tong byte tai lan dau.
const CHUNKS: [RegExp, string][] = [
  [/src\/crops\.ts$/, 'farm'],
  [/src\/ui\.ts$/, 'ui'],
  [/src\/(delta_world|delta_gen|delta_render|terrain|run_setup)\.ts$/, 'world'],
  [/src\/(village_props|plant_sprites|sprite_gen|critter_sprites|trap_sprites)\.ts$/, 'sprites'],
  [/src\/audio\.ts$/, 'audio'],
  [/src\/(yard_games|narrator|diary|folk_bosses)\.ts$/, 'side'],
];

export default defineConfig({
  server: {
    port: 3000,
    open: false
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          for (const [re, name] of CHUNKS) if (re.test(id)) return name;
        }
      }
    }
  }
});
