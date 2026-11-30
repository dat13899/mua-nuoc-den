// Self-check: dai dong ho (#waveTitle / .wave-title) dung font rieng de dau
// '…' doc ro. Ngay 2026-11-30 anh live thay dai hien '…' nhung trong font
// VT323 (font cua ca HUD) dau '…' chi cao ~1,6px nen nhin nhu dau '_'.
// User chot: doi font RIENG dai dong ho sang mot font da co trong game
// (Be Vietnam Pro, da load tu Google Fonts), khong doi font toan bo HUD.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_clock_font.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const indexHtml = fs.readFileSync(root + 'index.html', 'utf8');
const css = fs.readFileSync(root + 'src/style.css', 'utf8');

// 1. Be Vietnam Pro phai duoc load san trong game (Google Fonts, index.html).
const fontsM = indexHtml.match(/family=([^"&]+)/);
assert.ok(fontsM, 'khong tim thay Google Fonts trong index.html');
assert.ok(fontsM[1].includes('Be+Vietnam+Pro'), 'Be Vietnam Pro chua duoc load trong index.html');
assert.ok(/wght@[^&]*700/.test(fontsM[1]), 'Be Vietnam Pro chua load weight 700 (wave-title dung bold)');

// 2. .wave-title dung Be Vietnam Pro, khong dung VT323.
const ruleM = css.match(/^\.wave-title \{([^}]*)\}/m);
assert.ok(ruleM, 'khong tim thay rule .wave-title trong style.css');
const rule = ruleM[1];
const famM = rule.match(/font-family:\s*([^;]+);/);
assert.ok(famM, '.wave-title khong co font-family');
assert.ok(famM[1].trim().startsWith("'Be Vietnam Pro'"), `.wave-title khong dung Be Vietnam Pro: ${famM[1]}`);
assert.ok(!famM[1].includes('VT323'), '.wave-title van dung VT323 (dau … se nhin nhu _)');

// 3. Toan bo HUD con lai giu nguyen VT323 (chi doi rieng dai dong ho).
assert.ok(/--font-display:\s*'VT323'/.test(css), '--font-display khong con bat dau bang VT323');
assert.ok(/--font-mono:\s*'VT323'/.test(css), '--font-mono khong con bat dau bang VT323');

// 4. Hanh vi cat 2 dong cua dai dong ho duoc giu nguyen.
assert.ok(/-webkit-line-clamp:\s*2/.test(rule), '.wave-title mat line-clamp 2');

console.log('clock_font OK');
