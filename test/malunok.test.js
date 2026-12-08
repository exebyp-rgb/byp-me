import test from 'node:test';
import assert from 'node:assert/strict';
import { moderationVerdict, cleanNick } from '../src/malunok.js';

const base = { is_drawing: true, shows_real_person: false, inappropriate: false, personal_info: false, confident: true };

test('clean child drawing passes', () => assert.equal(moderationVerdict(base), 'ok'));
test('real person in the photo is rejected', () => assert.equal(moderationVerdict({ ...base, shows_real_person: true }), 'reject'));
test('inappropriate is rejected even if unsure', () => assert.equal(moderationVerdict({ ...base, inappropriate: true, confident: false }), 'reject'));
test('personal info is rejected', () => assert.equal(moderationVerdict({ ...base, personal_info: true }), 'reject'));
test('not a drawing: reject when sure, host decides when unsure', () => {
  assert.equal(moderationVerdict({ ...base, is_drawing: false }), 'reject');
  assert.equal(moderationVerdict({ ...base, is_drawing: false, confident: false }), 'unsure');
});
test('blurry drawing goes to the host', () => assert.equal(moderationVerdict({ ...base, confident: false }), 'unsure'));
test('no answer goes to the host', () => assert.equal(moderationVerdict(null), 'unsure'));
test('nick cleanup', () => {
  assert.equal(cleanNick('@@kate_m'), 'kate_m');
  assert.equal(cleanNick('<b>олена</b>'), 'bоленаb');
  assert.equal(cleanNick(''), '');
});
