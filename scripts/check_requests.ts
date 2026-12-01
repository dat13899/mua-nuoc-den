// Self-check audit 1.2: chuoi nho viec 3 buoc + nhiem vu kho theo dem (M8).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_requests.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rollRequests } from '../src/requests.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');

// Chuoi: sang dau tien giao buoc 1, thuong tang dan theo buoc, buoc 3 cho bua.
const day1 = rollRequests(() => true, { night: 1, chainStep: 1, chainRound: 1 });
assert.equal(day1.length, 2, 'moi sang van 2 nhiem vu');
assert.equal(day1[0].chainStep, 1, 'buoc chuoi duoc giao truoc');
assert.equal(day1[0].kind, 'HARVEST', 'buoc 1 la HARVEST');
assert.ok(!day1.some((r) => r !== day1[0] && r.kind === 'HARVEST'), 'khong giao them nhiem vu le cung kind voi buoc chuoi');
const step2 = rollRequests(() => true, { night: 1, chainStep: 2, chainRound: 1 })[0];
const step3 = rollRequests(() => true, { night: 1, chainStep: 3, chainRound: 1 })[0];
assert.ok(step2.reward.cash > day1[0].reward.cash, 'thuong buoc 2 cao hon buoc 1');
assert.ok(step3.reward.cash > step2.reward.cash, 'thuong buoc 3 cao hon buoc 2');
assert.equal(step3.reward.charm, true, 'buoc cuoi chuoi cho bua hiem');
assert.equal(step3.goal, 25, 'buoc 3 ha 25 quai');
// Vong 2 thuong chuoi +50%.
const round2 = rollRequests(() => true, { night: 1, chainStep: 1, chainRound: 2 })[0];
assert.equal(round2.reward.cash, Math.round(50 * 1.5), 'vong 2 thuong buoc 1 la 75');
// Khong co chainStep thi khong co buoc chuoi.
assert.ok(!rollRequests(() => true, { night: 1 }).some((r) => r.chainStep), 'khong yeu cau chuoi thi khong giao buoc chuoi');
// Nhiem vu kho theo dem (M8): dem <5 khong co, dem 5 co vot thung, dem 10 co ha 40.
const night1Kinds = new Set(rollRequests(() => true, { night: 1 }).map((r) => r.text));
assert.ok(![...night1Kinds].some((t) => t.includes('3 thùng') || t.includes('hạ 40')), 'dem 1 khong co nhiem vu kho');
let sawHard5 = false;
for (let i = 0; i < 40 && !sawHard5; i++) sawHard5 = rollRequests(() => true, { night: 5 }).some((r) => r.text.includes('3 thùng'));
assert.ok(sawHard5, 'dem 5 co nhiem vu kho vot thung');
let sawHard10 = false;
for (let i = 0; i < 40 && !sawHard10; i++) sawHard10 = rollRequests(() => true, { night: 10 }).some((r) => r.text.includes('hạ 40'));
assert.ok(sawHard10, 'dem 10 co nhiem vu kho ha 40');
assert.ok(!rollRequests(() => true, { night: 4 }).some((r) => r.text.includes('3 thùng')), 'dem 4 chua co vot thung');
// Game noi chuoi: khoi tao buoc 1, reset khi run moi, tien buoc khi xong.
assert.ok(game.includes('private requestChainStep = 1;'), 'game khoi tao chuoi o buoc 1');
assert.ok(game.includes('this.requestChainStep = 1;\n    this.requestChainRound = 1;'), 'startNewRun reset chuoi');
assert.ok(game.includes('this.requestChainStep = r.chainStep + 1;'), 'xong buoc thi tien buoc chuoi');
assert.ok(game.includes('this.requestChainRound++;'), 'xong chuoi thi tang vong chuoi');
assert.ok(game.includes('night: this.nightNumber, chainStep: this.requestChainStep, chainRound: this.requestChainRound'), 'rollRequests sang nhan opts chuoi + dem');

console.log('requests OK');
