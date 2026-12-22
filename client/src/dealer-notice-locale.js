const SUPPORTED_LOCALES = ['zh', 'de', 'en'];

export function noticeTranslation(translations, locale) {
  if (!translations || typeof translations !== 'object') return { title: '', body: '' };
  const selected = SUPPORTED_LOCALES.includes(locale) ? locale : 'zh';
  return translations[selected] || translations.zh || { title: '', body: '' };
}
