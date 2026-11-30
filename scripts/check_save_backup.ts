// Self-check audit 9.1: backup/export save; save() khong try/catch; save hong bi ghi de.
// Test chuc nang that bang localStorage stub (meta.ts chi dung getItem/setItem):
// - save() xoay backup: lan save thu 2 thi key phu co ban save truoc.
// - save chinh hong JSON -> load() khoi phuc tu backup va sua lai key chinh.
// - save() gap QuotaExceededError thi khong throw.
// - importSave(): JSON sai / {} thi false va giu nguyen save cu; JSON dung thi true.
// - Nut Xuat/Nhap save co trong man cai dat va duoc noi day.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_save_backup.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const store = new Map<string, string>();
let quotaBlocked = false;
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => {
    if (quotaBlocked) {
      const e = new Error('QuotaExceededError') as Error & { name: string };
      e.name = 'QuotaExceededError';
      throw e;
    }
    store.set(k, v);
  },
  removeItem: (k: string) => { store.delete(k); },
};

const { MetaManager } = await import('../src/meta.ts');
const MAIN = 'zombie_sector04_meta_v2';
const BACKUP = 'zombie_sector04_meta_v2_backup';

// 1. Save xoay backup.
const m1 = new MetaManager();
m1.data.highScore = 5;
m1.data.cashKept = 123;
m1.save();
assert.equal(store.get(MAIN) ? JSON.parse(store.get(MAIN)!).highScore : null, 5, 'save lan 1 phai ghi main');
assert.equal(store.get(BACKUP), undefined, 'chua co ban cu thi chua co backup');
m1.data.highScore = 7;
m1.data.cashKept = 456;
m1.save();
assert.equal(JSON.parse(store.get(BACKUP)!).highScore, 5, 'save lan 2 phai dua ban cu (5) vao backup');
assert.equal(JSON.parse(store.get(MAIN)!).highScore, 7, 'save lan 2 main phai la 7');

// 2. Save chinh hong -> khoi phuc tu backup, sua lai key chinh.
store.set(MAIN, '{hong json');
const m2 = new MetaManager();
assert.equal(m2.data.cashKept, 123, 'load phai khoi phuc cashKept tu backup khi main hong');
assert.equal(m2.data.highScore, 7, 'highScore khoi phuc lay max(backup 5, khoa diem cao rieng 7)');
assert.equal(JSON.parse(store.get(MAIN)!).cashKept, 123, 'load tu backup phai sua lai key chinh');

// 3. QuotaExceededError khi save thi khong throw, game khong crash.
quotaBlocked = true;
assert.doesNotThrow(() => m2.save(), 'save gap QuotaExceededError khong duoc throw');
quotaBlocked = false;
m2.save(); // ghi lai duoc sau khi het chan

// 4. importSave: sai dinh dang / khong phai save -> false, giu nguyen save cu.
const before = m2.exportSave();
assert.equal(m2.importSave('khong phai json'), false, 'import JSON sai phai false');
assert.equal(m2.importSave('{}'), false, 'import {} (khong co key save nao) phai false');
assert.equal(m2.importSave('[1,2]'), false, 'import array phai false');
assert.equal(m2.exportSave(), before, 'import loi khong duoc doi save cu');
// import dung: doi du lieu, backup giu ban cu.
const good = JSON.parse(before) as Record<string, unknown>;
good.highScore = 99;
assert.equal(m2.importSave(JSON.stringify(good)), true, 'import JSON dung phai true');
assert.equal(m2.data.highScore, 99, 'import xong highScore phai 99');
assert.equal(JSON.parse(store.get(BACKUP)!).highScore, 7, 'import phai backup ban cu (7) truoc khi ghi de');

// 5. Nut Xuat/Nhap co trong man cai dat va duoc noi day (source-level).
const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const html = read('index.html');
const ui = read('src/ui.ts');
const game = read('src/game.ts');
const meta = read('src/meta.ts');
for (const id of ['exportSaveBtn', 'importSaveBtn', 'importSaveFile']) {
  assert.ok(html.includes(`id="${id}"`), `index.html thieu ${id}`);
}
assert.ok(meta.includes('BACKUP_KEY'), 'meta thieu BACKUP_KEY');
assert.ok(meta.includes('exportSave(): string'), 'meta thieu exportSave');
assert.ok(meta.includes('importSave(json: string): boolean'), 'meta thieu importSave');
assert.ok(ui.includes('saveIO?: { onExport: () => void; onImport: (text: string) => void }'), 'ui chua co tham so saveIO');
assert.equal((game.match(/this\.saveIOHandlers\(\)/g) ?? []).length, 3, 'game phai truyen saveIO o 3 cho goi openSettingsDialog');

// 6. Audit 9.2: checkpoint giua run + luu khi tat tab.
assert.ok(game.includes(`window.addEventListener('beforeunload', () => this.saveRunCheckpoint());`), 'game thieu beforeunload -> saveRunCheckpoint');
assert.ok(game.includes(`window.addEventListener('pagehide', () => this.saveRunCheckpoint());`), 'game thieu pagehide -> saveRunCheckpoint');
assert.ok(game.includes('private saveRunCheckpoint(): void'), 'game thieu saveRunCheckpoint');
assert.ok(game.includes('if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) return;'), 'checkpoint phai chi chay khi PLAYING/PAUSED (menu khong duoc ghi de tien giu)');
assert.ok(game.includes('this.meta.keepCash(this.player.cash);'), 'checkpoint phai keepCash(tien hien co)');
assert.ok(game.includes('private checkpointT = 30;'), 'checkpoint autosave phai ~30 giay');
assert.ok(game.includes('this.checkpointT -= dt;'), 'updatePlaying phai dem checkpointT');

console.log('save_backup OK');
