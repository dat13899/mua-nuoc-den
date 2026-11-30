// Self-check audit 1.2: chuoi nho viec 3 buoc + nhiem vu kho theo chuong.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_requests.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rollRequests } from '../src/requests.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');

// Chuoi: sang dau tien giao buoc 1, thuong tang dan theo buoc, buoc 3 cho bua.
const day1 = rollRequests(() => true, { chapter: 1, chainStep: 1, chainRound: 1 });
assert.equal(day1.length, 2, 'moi sang van 2 nhiem vu');
assert.equal(day1[0].chainStep, 1, 'buoc chuoi duoc giao truoc');
assert.equal(day1[0].kind, 'HARVEST', 'buoc 1 la HARVEST');
assert.ok(!day1.some((r) => r !== day1[0] && r.kind === 'HARVEST'), 'khong giao them nhiem vu le cung kind voi buoc chuoi');
const step2 = rollRequests(() => true, { chapter: 1, chainStep: 2, chainRound: 1 })[0];
const step3 = rollRequests(() => true, { chapter: 1, chainStep: 3, chainRound: 1 })[0];
assert.ok(step2.reward.cash > day1[0].reward.cash, 'thuong buoc 2 cao hon buoc 1');
assert.ok(step3.reward.cash > step2.reward.cash, 'thuong buoc 3 cao hon buoc 2');
assert.equal(step3.reward.charm, true, 'buoc cuoi chuoi cho bua hiem');
assert.equal(step3.goal, 25, 'buoc 3 ha 25 quai');
// Vong 2 thuong chuoi +50%.
const round2 = rollRequests(() => true, { chapter: 1, chainStep: 1, chainRound: 2 })[0];
assert.equal(round2.reward.cash, Math.round(50 * 1.5), 'vong 2 thuong buoc 1 la 75');
// Khong co chainStep thi khong co buoc chuoi.
assert.ok(!rollRequests(() => true, { chapter: 1 }).some((r) => r.chainStep), 'khong yeu cau chuoi thi khong giao buoc chuoi');
// Nhiem vu kho theo chuong: chuong 1 khong co, chuong 2/3 co.
const ch1Kinds = new Set(rollRequests(() => true, { chapter: 1 }).map((r) => r.text));
assert.ok(![...ch1Kinds].some((t) => t.includes('rừng đước') || t.includes('hồ đen')), 'chuong 1 khong co nhiem vu kho');
let sawHard2 = false;
for (let i = 0; i < 40 && !sawHard2; i++) sawHard2 = rollRequests(() => true, { chapter: 2 }).some((r) => r.text.includes('rừng đước'));
assert.ok(sawHard2, 'chuong 2 co nhiem vu kho rung duoc');
let sawHard3 = false;
for (let i = 0; i < 40 && !sawHard3; i++) sawHard3 = rollRequests(() => true, { chapter: 3 }).some((r) => r.text.includes('hồ đen'));
assert.ok(sawHard3, 'chuong 3 co nhiem vu kho ho den');
// Game noi chuoi: khoi tao buoc 1, reset khi run moi, tien buoc khi xong.
assert.ok(game.includes('private requestChainStep = 1;'), 'game khoi tao chuoi o buoc 1');
assert.ok(game.includes('this.requestChainStep = 1;\n    this.requestChainRound = 1;'), 'startNewRun reset chuoi');
assert.ok(game.includes('this.requestChainStep = r.chainStep + 1;'), 'xong buoc thi tien buoc chuoi');
assert.ok(game.includes('this.requestChainRound++;'), 'xong chuoi thi tang vong chuoi');
assert.ok(game.includes('chainStep: this.requestChainStep, chainRound: this.requestChainRound'), 'rollRequests sang nhan opts chuoi + chuong');

console.log('requests OK');
