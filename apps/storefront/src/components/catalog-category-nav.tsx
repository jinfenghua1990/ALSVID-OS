'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/alsvid-api';

type Category = { name: string };

export function CatalogCategoryNav({ locale, categories, activeCategory, accessories, services }: {
  locale: Locale;
  categories: Category[];
  activeCategory: number;
  accessories: boolean;
  services: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState('ALSVID-L02');
  const allLabel = locale === 'zh' ? '全部产品' : locale === 'de' ? 'Alle Produkte' : 'All products';
  const accessoriesLabel = locale === 'zh' ? '配件与增值服务' : locale === 'de' ? 'Zubehör und Services' : 'Accessories and services';
  const serviceLabel = locale === 'zh' ? '服务' : locale === 'de' ? 'Service' : 'Services';

  useEffect(() => {
    const nav = ref.current;
    const shell = nav?.closest<HTMLElement>('[lang]');
    const header = shell?.querySelector<HTMLElement>(':scope > .site-header');
    const announcement = shell?.querySelector<HTMLElement>(':scope > .site-announcement');
    if (!nav || !shell || !header) return;

    const measure = () => {
      shell.style.setProperty('--catalog-announcement-height', `${announcement?.getBoundingClientRect().height || 0}px`);
      shell.style.setProperty('--catalog-header-height', `${header.getBoundingClientRect().height}px`);
      shell.style.setProperty('--catalog-category-nav-height', `${nav.getBoundingClientRect().height}px`);
    };
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(header);
    resizeObserver.observe(nav);
    if (announcement) resizeObserver.observe(announcement);

    const updateSection = () => {
      const threshold = (nav.getBoundingClientRect().bottom || 0) + 40;
      const ids = ['ALSVID-L02', ...(accessories ? ['ALSVID-L03'] : []), ...(services ? ['ALSVID-L04'] : [])];
      const current = ids.map(id => ({ id, element: document.getElementById(id) }))
        .filter((item): item is { id: string; element: HTMLElement } => Boolean(item.element) && item.element!.getBoundingClientRect().top <= threshold)
        .sort((a, b) => b.element.getBoundingClientRect().top - a.element.getBoundingClientRect().top)[0];
      setActiveSection(current?.id || 'ALSVID-L02');
    };
    updateSection();
    window.addEventListener('scroll', updateSection, { passive: true });
    window.addEventListener('resize', updateSection);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('scroll', updateSection);
      window.removeEventListener('resize', updateSection);
      shell.style.removeProperty('--catalog-announcement-height');
      shell.style.removeProperty('--catalog-header-height');
      shell.style.removeProperty('--catalog-category-nav-height');
    };
  }, [accessories, services]);

  const href = (index: number) => `/${locale}/e-bikes${index >= 0 ? `?cat=${index}` : ''}#ALSVID-L02`;
  const sectionClass = (id: string) => activeSection === id ? 'is-active' : '';
  return <nav ref={ref} className="catalog-category-nav" aria-label={locale === 'zh' ? '产品分类' : locale === 'de' ? 'Produktkategorien' : 'Product categories'} data-module-id="ALSVID-L01">
    <Link href={href(-1)} className={activeSection === 'ALSVID-L02' && activeCategory < 0 ? 'is-active' : ''}>{allLabel}</Link>
    {categories.map((category, index) => <Link key={`${category.name}-${index}`} href={href(index)} className={activeSection === 'ALSVID-L02' && activeCategory === index ? 'is-active' : ''}>{category.name}</Link>)}
    {accessories && <Link href="#ALSVID-L03" className={sectionClass('ALSVID-L03')}>{accessoriesLabel}</Link>}
    {services && <Link href="#ALSVID-L04" className={sectionClass('ALSVID-L04')}>{serviceLabel}</Link>}
  </nav>;
}
