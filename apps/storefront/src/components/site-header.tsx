import Link from 'next/link';
import type { Locale, CatalogLayout, SiteHeaderConfig } from '@/lib/alsvid-api';
import { publishedHeaderLinks } from '@/lib/published-header-links';
import { CartNavLink } from './cart-nav-link';
import { MobileSiteMenu } from './mobile-site-menu';
import { LocaleSwitcher } from './locale-switcher';

const copy = {
  de: {
    home: 'Startseite',
    models: 'Modelle',
    ride: 'Probefahrt',
    owner: 'Kundenbereich',
    menu: 'Menü',
    dealers: 'Händler weltweit',
    service: 'Besitzer-Service',
    story: 'Markengeschichte',
  },
  en: {
    home: 'Home',
    models: 'Models',
    ride: 'Test ride',
    owner: 'Owner area',
    menu: 'Menu',
    dealers: 'Global Dealers',
    service: 'Owner Service',
    story: 'Brand Story',
  },
  zh: {
    home: '首页',
    models: '车型',
    ride: '试骑预约',
    owner: '车主中心',
    menu: '菜单',
    dealers: '全球经销商',
    service: '车主服务',
    story: '品牌故事',
  },
} satisfies Record<Locale, Record<string, string>>;

// 顶部折叠自行车极简白色线稿 Logo
function BikeLogoIcon() {
  return (
    <svg width="32" height="22" viewBox="0 0 32 22" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7" cy="15" r="4.5" />
      <circle cx="25" cy="15" r="4.5" />
      <path d="M7 15 L14.5 15 L12 7 L7 15" />
      <path d="M14.5 15 L21.5 8 L12 7" />
      <path d="M25 15 L21.5 5.5" />
      <path d="M20 4.5 L23 4.5" />
      <path d="M12 7 L11.5 4.5 M9.5 4.5 L13.5 4.5" />
    </svg>
  );
}

export function SiteHeader({
  locale,
  catalogLayout,
  config = null,
  legalPaths,
}: {
  locale: Locale;
  catalogLayout: CatalogLayout;
  config?: SiteHeaderConfig | null;
  legalPaths: ReadonlySet<string>;
}) {
  const t = copy[locale];
  const brand = config?.brand?.trim() || 'ALSVID';
  const brandLabel = brand.endsWith('®') ? brand : `${brand}®`;

  const modelItems = [
    { label: 'A1 Ultra', href: `/${locale}/e-bikes/carbon-e-bike-klapprad-a1-ultra` },
    { label: 'L1 Pro', href: `/${locale}/e-bikes/carbon-e-bike-klapprad-mittelmotor-l1-pro` },
    { label: 'A1', href: `/${locale}/e-bikes/carbon-e-bike-klapprad-a1` },
    { label: 'L1', href: `/${locale}/e-bikes/carbon-e-bike-klapprad-l1` },
  ];

  // Keep the desktop navigation to its three approved destinations.
  const navItems = [
    { label: t.models, href: `/${locale}/e-bikes` },
    { label: t.dealers, href: `/${locale}/dealers` },
    { label: t.story, href: `/${locale}/brand` },
  ];
  const home = { label: t.home, href: `/${locale}` };
  const secondaryItems = [
    home,
    ...modelItems,
    { label: t.service, href: `/${locale}/services` },
    { label: t.ride, href: `/${locale}/test-ride` },
  ];
  const { primary, secondary } = publishedHeaderLinks(navItems, secondaryItems, config?.links ?? [], locale, legalPaths);

  return (
    <header className="site-header site-header--dark-theme" data-module-id="ALSVID-G02">
      {/* 品牌标识 */}
      <div className="site-header__brand-block">
        <Link className="site-header__brand-link" href={home.href} aria-label={brandLabel}>
          <BikeLogoIcon />
          <span className="site-header__brand-name">{brandLabel}</span>
        </Link>
      </div>

      {/* 桌面端居中高亮主导航 */}
      <nav className="site-header__nav" aria-label={t.menu}>
        {primary.map((item) => (
          <Link key={item.href} href={item.href} className="site-header__nav-item">
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      {/* 移动端菜单折叠 */}
      <MobileSiteMenu label={t.menu} links={[secondary[0], ...primary, ...secondary.slice(1)]} />

      {/* 右侧动作区：语言、账户与购物袋 */}
      <div className="site-header-actions">
        <LocaleSwitcher locale={locale}/>

        <Link className="site-header__account-link" href={`/${locale}/account`} aria-label={t.owner}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
          </svg>
        </Link>

        {/* 购物车入口 */}
        <CartNavLink locale={locale} />
      </div>
    </header>
  );
}
