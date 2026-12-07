import test from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand, wordsToDigits } from '../src/matcher.js';

const items = [
  ['allpowers-r1500-lite', 'ALLPOWERS R1500 Lite', 'р1500 лайт, r1500 lite, лайт'],
  ['allpowers-p1800', 'ALLPOWERS P1800', 'п1800, p1800'],
  ['allpowers-r2500', 'ALLPOWERS R2500', 'р2500, r2500'],
  ['allpowers-r3500', 'ALLPOWERS R3500', 'р3500, r3500'],
  ['allpowers-r600', 'ALLPOWERS R600', 'р600, r600, шістсот'],
  ['ecoflow-delta-2', 'EcoFlow DELTA 2', 'дельта два, дельта 2'],
  ['ecoflow-delta-3-plus', 'EcoFlow DELTA 3 Plus', 'дельта три плюс'],
].map(([id, name, aliases], i) => ({ id, name, aliases, position: i + 1 }));

const ok = (text, id) => {
  const r = matchCommand(text, items);
  assert.equal(r.status, 'ok', `${text} -> ${JSON.stringify(r).slice(0, 300)}`);
  assert.equal(r.item.id, id, text);
};

test('latin model names', () => { ok('Бустим ALLPOWERS P1800', 'allpowers-p1800'); ok('бустим r2500', 'allpowers-r2500'); });
test('cyrillic speech', () => { ok('Бустим Екофлоу Дельта 2', 'ecoflow-delta-2'); ok('бустимо дельта три плюс', 'ecoflow-delta-3-plus'); ok('бустим р 3500', 'allpowers-r3500'); ok('буст лайт', 'allpowers-r1500-lite'); });
test('position', () => { ok('бустим номер три', 'allpowers-r2500'); ok('бустим 5', 'allpowers-r600'); });
test('wrong number is not accepted as another model', () => {
  const r = matchCommand('бустим дельта 7', items);
  assert.notEqual(r.status === 'ok' && r.item.id, 'ecoflow-delta-2');
});
test('ambiguous or unknown', () => {
  assert.equal(matchCommand('бустим холодильник', items).status, 'not_found');
  assert.equal(matchCommand('бустим дельта', items).status, 'ambiguous');
  assert.equal(matchCommand('привіт усім', items).status, 'not_found');
});

test('spoken numbers', () => {
  assert.equal(wordsToDigits("три тисячі п'ятсот"), '3500');
  assert.equal(wordsToDigits('тисяча вісімсот'), '1800');
  assert.equal(wordsToDigits("дві тисячі п'ятсот"), '2500');
  assert.equal(wordsToDigits('дельта два'), 'дельта 2');
  assert.equal(wordsToDigits("три п'ятсот"), '3 500');
  ok("бустим р три тисячі п'ятсот", 'allpowers-r3500');
  ok('бустим пе тисяча вісімсот', 'allpowers-p1800');
});

test('confirm suggestion', () => {
  for (const t of ['Так, бустим', 'да бустим', 'бустим його', 'ок, бустимо це', 'бустим']) assert.equal(matchCommand(t, items).status, 'confirm', t);
  ok('так, бустим р2500', 'allpowers-r2500');
});
test('brand only', () => {
  const one = items.filter((i) => !i.id.startsWith('ecoflow-delta-3'));
  const r = matchCommand('бустим ecoflow', one);
  assert.equal(r.status, 'ok'); assert.equal(r.item.id, 'ecoflow-delta-2');
  assert.equal(matchCommand('бустим екофлоу', one).item.id, 'ecoflow-delta-2');
  assert.equal(matchCommand('бустим ecoflow', items).status, 'ambiguous');
});
