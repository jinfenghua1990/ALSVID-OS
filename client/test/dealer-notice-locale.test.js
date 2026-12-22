import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noticeTranslation } from '../src/dealer-notice-locale.js';

const translations = {
  zh: { title: '调价公告', body: '价格将调整。' },
  de: { title: 'Preisinformation', body: 'Preise ändern sich.' },
  en: { title: 'Price notice', body: 'Prices will change.' },
};

test('dealer notices use the selected localized translation', () => {
  assert.deepEqual(noticeTranslation(translations, 'de'), translations.de);
  assert.deepEqual(noticeTranslation(translations, 'en'), translations.en);
  assert.deepEqual(noticeTranslation(translations, 'zh'), translations.zh);
});

test('dealer notices fall back to Chinese for unsupported or missing translations', () => {
  assert.deepEqual(noticeTranslation(translations, 'fr'), translations.zh);
  assert.deepEqual(noticeTranslation({ zh: translations.zh, en: translations.en }, 'de'), translations.zh);
  assert.deepEqual(noticeTranslation(null, 'en'), { title: '', body: '' });
});
