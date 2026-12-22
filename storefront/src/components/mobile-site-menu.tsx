'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function MobileSiteMenu({ label, links }: { label: string; links: { label: string; href: string }[] }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    menu.current?.removeAttribute('open');
  }, [pathname]);

  return <details className="mobile-menu" ref={menu}>
    <summary aria-label={label}>
      <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
        <path d="M3 6h18M3 12h18M3 18h18" />
      </svg>
    </summary>
    <nav className="site-nav site-nav--dark" aria-label={label}>
      {links.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
    </nav>
  </details>;
}
