import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanProductText, cleanSpecText, specValueHasUnit } from './product-text.ts';

test('de: duplicate motor word and unit glue are cleaned', () => {
  assert.equal(
    cleanProductText('20-Zoll-Carbon-Faltrad mit 250-W-Mittelmotormotor, 25 km/h', 'de'),
    '20-Zoll-Carbon-Faltrad mit 250-W-Mittelmotor, 25 km/h',
  );
  assert.equal(cleanSpecText('378Wh Akku', 'de'), '378-Wh-Akku');
  assert.equal(cleanSpecText('65km', 'de'), '65 km');
  assert.equal(cleanSpecText('22.5 kg', 'de'), '22,5 kg');
  assert.equal(cleanSpecText('10.5 Ah', 'de'), '10,5 Ah');
});

test('de/en: Chinese residuals in spec values are translated, values unchanged', () => {
  assert.equal(cleanSpecText('彩色 LCD', 'de'), 'Farb-LCD');
  assert.equal(cleanSpecText('彩色 LCD', 'en'), 'Colour LCD');
  assert.equal(cleanSpecText('4–6 h（官网）', 'de'), '4–6 h');
  assert.equal(
    cleanSpecText('约 3 h（100–240V / 42V 2A 智能充电器）', 'de'),
    'ca. 3 h (100–240V / 42V 2A Smart-Ladegerät)',
  );
  assert.equal(cleanSpecText('378Wh battery', 'en'), '378 Wh battery');
});

test('zh text is left alone apart from unit spacing', () => {
  assert.equal(cleanProductText('250W 中置电机，助力最高 25 km/h', 'zh'), '250W 中置电机，助力最高 25 km/h');
  assert.equal(cleanSpecText('378Wh 电池', 'zh'), '378 Wh 电池');
});

test('specValueHasUnit detects units already present in the value', () => {
  assert.equal(specValueHasUnit('ca. 3 h (100–240V)', 'h'), true);
  assert.equal(specValueHasUnit('4–6 h', 'h'), true);
  assert.equal(specValueHasUnit('160', 'mm'), false);
  assert.equal(specValueHasUnit('160 mm', 'mm'), true);
});
