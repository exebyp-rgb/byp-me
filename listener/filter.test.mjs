import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilter } from './filter.mjs';

const mk = () => { let t = 0; const f = createFilter({ now: () => t }); return { f, tick: (ms) => { t += ms; } }; };

test('questions are kept and scored', () => {
  const { f } = mk();
  const r = f({ platform: 'tiktok', author: 'a', text: 'скільки протягне котел 120 Вт?' });
  assert.equal(r.keep.q, true);
  assert.ok(r.keep.score >= 4);
  assert.equal(f({ platform: 'youtube', author: 'b', text: 'какая гарантия на станцию' }).keep.q, true);
});

test('noise, emoji and spam are dropped', () => {
  const { f } = mk();
  assert.equal(f({ platform: 'tiktok', author: 'a', text: '🔥🔥🔥' }).drop, 'noise');
  assert.equal(f({ platform: 'tiktok', author: 'a', text: '+' }).drop, 'noise');
  assert.equal(f({ platform: 'tiktok', author: 'a', text: 'заходи https://spam.example' }).drop, 'spam');
});

test('repeats within the window are dropped', () => {
  const { f, tick } = mk();
  assert.ok(f({ platform: 'tiktok', author: 'a', text: 'Ціна R1500?' }).keep);
  tick(1000);
  assert.equal(f({ platform: 'youtube', author: 'b', text: 'ціна r1500' }).drop, 'repeat');
  tick(200000);
  assert.ok(f({ platform: 'youtube', author: 'b', text: 'ціна r1500' }).keep);
});

test('flood from one user is dropped unless it is a question', () => {
  const { f, tick } = mk();
  assert.ok(f({ platform: 'tiktok', author: 'a', text: 'привіт всім' }).keep);
  tick(2000);
  assert.equal(f({ platform: 'tiktok', author: 'a', text: 'дуже круто' }).drop, 'flood');
  assert.ok(f({ platform: 'tiktok', author: 'a', text: 'а доставка є?' }).keep);
});
