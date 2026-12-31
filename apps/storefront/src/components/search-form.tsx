'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/alsvid-api';

const copy = {
  zh: { placeholder: '搜索商品与内容', submit: '搜索', clear: '清除搜索', emptyQuery: '请输入搜索关键词。' },
  en: { placeholder: 'Search products and content', submit: 'Search', clear: 'Clear search', emptyQuery: 'Please enter a search term.' },
  de: { placeholder: 'Produkte und Inhalte suchen', submit: 'Suchen', clear: 'Suche zurücksetzen', emptyQuery: 'Bitte geben Sie ein Suchwort ein.' },
} as const;

// 搜索胶囊条：空/纯空格提交就近三语提示不跳转；框内 × 清除已输入文字
// （与当前结果词一致时同时重置结果）；无 JS 时仍走原生 GET。
export function SearchForm({ locale, initialQuery }: { locale: Locale; initialQuery: string }) {
  const t = copy[locale];
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialQuery);
  const [emptyError, setEmptyError] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = value.trim();
    if (!query) {
      setEmptyError(true);
      inputRef.current?.focus();
      return;
    }
    setEmptyError(false);
    router.push(`/${locale}/search?q=${encodeURIComponent(query)}`);
  };

  const clear = () => {
    const wasActiveQuery = initialQuery !== '' && value.trim() === initialQuery;
    setValue('');
    setEmptyError(false);
    inputRef.current?.focus();
    if (wasActiveQuery) router.push(`/${locale}/search`);
  };

  return <>
    <form action={`/${locale}/search`} method="get" className="collection-filters search-bar" role="search" noValidate onSubmit={submit}>
      <span className="search-bar__field">
        <input ref={inputRef} type="search" name="q" maxLength={120} value={value} placeholder={t.placeholder} aria-label={t.placeholder} aria-invalid={emptyError ? true : undefined} aria-describedby={emptyError ? 'search-empty-error' : undefined} autoComplete="off" enterKeyHint="search"
          onChange={event => { setValue(event.target.value); if (event.target.value.trim()) setEmptyError(false); }} />
        {value && <button type="button" className="search-bar__clear" aria-label={t.clear} title={t.clear} onClick={clear}>×</button>}
      </span>
      <button type="submit">{t.submit}</button>
      {initialQuery ? <Link className="cart-view-link" href={`/${locale}/search`}>{t.clear}</Link> : null}
    </form>
    {emptyError && <p id="search-empty-error" className="search-empty-error" role="alert">{t.emptyQuery}</p>}
  </>;
}
