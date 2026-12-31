import Link from 'next/link';
import { DesignPreviewFocus } from '@/components/design-preview-focus';
import { CartDrawer } from '@/components/cart-drawer';
import { SupportConsult } from '@/components/support-consult';
import { SiteHeader } from '@/components/site-header';
import {
  getCmsProductTemplate,
  getProducts,
  getPublishedLegalPaths,
  getSiteShell,
  type Locale,
  type SiteAnnouncementConfig,
  type SiteHeaderConfig,
  type SiteFooterConfig,
} from '@/lib/alsvid-api';

const LEGAL_TEXT: Record<Locale, { legalAria: string; legal: [string, string][] }> = {
  de: {
    legalAria: 'Rechtliche Informationen',
    legal: [
      ['impressum', 'Impressum'],
      ['datenschutz', 'Datenschutz'],
      ['agb', 'AGB'],
      ['widerrufsbelehrung', 'Widerruf'],
    ],
  },
  en: {
    legalAria: 'Legal information',
    legal: [
      ['impressum', 'Impressum'],
      ['datenschutz', 'Privacy Policy'],
      ['agb', 'Terms & Conditions'],
      ['widerrufsbelehrung', 'Returns'],
    ],
  },
  zh: {
    legalAria: '法律信息',
    legal: [
      ['impressum', '法律声明'],
      ['datenschutz', '隐私政策'],
      ['agb', '销售条款'],
      ['widerrufsbelehrung', '撤销权与退货'],
    ],
  },
};

// 底部标准 5 列导航数据（多语言）
const FOOTER_COLUMNS: Record<
  Locale,
  {
    slogan: string;
    cols: { title: string; links: { label: string; href: string }[] }[];
  }
> = {
  zh: {
    slogan: '为自由而生',
    cols: [
      {
        title: '自行车',
        links: [
          { label: '车型总览', href: '/zh/e-bikes' },
          { label: '车型对比', href: '/zh/e-bikes#model-comparison' },
          { label: 'A1', href: '/zh/e-bikes/carbon-e-bike-klapprad-a1' },
          { label: 'L1', href: '/zh/e-bikes/carbon-e-bike-klapprad-l1' },
          { label: 'L1 Pro', href: '/zh/e-bikes/carbon-e-bike-klapprad-mittelmotor-l1-pro' },
          { label: 'A1 Ultra', href: '/zh/e-bikes/carbon-e-bike-klapprad-a1-ultra' },
        ],
      },
      {
        title: '配件',
        links: [
          { label: '配件总览', href: '/zh/accessories' },
        ],
      },
      {
        title: '服务',
        links: [
          { label: '预约试骑', href: '/zh/test-ride' },
          { label: '常见问题', href: '/zh/services#faq' },
          { label: 'My ALSVID', href: '/zh/account' },
          { label: '我的车辆', href: '/zh/account/vehicles' },
          { label: '保修服务', href: '/zh/services#service-policies' },
          { label: '用户手册', href: '/zh/services#product-support' },
          { label: '服务与支持', href: '/zh/services' },
        ],
      },
      {
        title: '关于我们',
        links: [
          { label: '品牌故事', href: '/zh/brand' },
          { label: '设计理念', href: '/zh/brand#design' },
          { label: '工程技术', href: '/zh/brand#tech' },
        ],
      },
      {
        title: '合作与联系',
        links: [
          { label: '经销商合作', href: '/zh/dealers' },
          { label: '合作申请', href: '/zh/dealers#dealer-partner' },
          { label: '联系与支持', href: '/zh/services#contact' },
          { label: '邮件订阅', href: '/zh/newsletter' },
        ],
      },
    ],
  },
  de: {
    slogan: 'Für die Freiheit geschaffen',
    cols: [
      {
        title: 'Fahrräder',
        links: [
          { label: 'Alle Modelle', href: '/de/e-bikes' },
          { label: 'Modellvergleich', href: '/de/e-bikes#model-comparison' },
          { label: 'A1', href: '/de/e-bikes/carbon-e-bike-klapprad-a1' },
          { label: 'L1', href: '/de/e-bikes/carbon-e-bike-klapprad-l1' },
          { label: 'L1 Pro', href: '/de/e-bikes/carbon-e-bike-klapprad-mittelmotor-l1-pro' },
          { label: 'A1 Ultra', href: '/de/e-bikes/carbon-e-bike-klapprad-a1-ultra' },
        ],
      },
      {
        title: 'Zubehör',
        links: [
          { label: 'Zubehör-Übersicht', href: '/de/accessories' },
        ],
      },
      {
        title: 'Service',
        links: [
          { label: 'Probefahrt', href: '/de/test-ride' },
          { label: 'Häufige Fragen', href: '/de/services#faq' },
          { label: 'My ALSVID', href: '/de/account' },
          { label: 'Meine Fahrzeuge', href: '/de/account/vehicles' },
          { label: 'Garantieservice', href: '/de/services#service-policies' },
          { label: 'Benutzerhandbuch', href: '/de/services#product-support' },
          { label: 'Service & Kontakt', href: '/de/services' },
        ],
      },
      {
        title: 'Über uns',
        links: [
          { label: 'Markengeschichte', href: '/de/brand' },
          { label: 'Designphilosophie', href: '/de/brand#design' },
          { label: 'Ingenieurwesen', href: '/de/brand#tech' },
        ],
      },
      {
        title: 'Kontakt & Partner',
        links: [
          { label: 'Händlerkooperation', href: '/de/dealers' },
          { label: 'Kooperationsanfrage', href: '/de/dealers#dealer-partner' },
          { label: 'Kontakt & Support', href: '/de/services#contact' },
          { label: 'Newsletter', href: '/de/newsletter' },
        ],
      },
    ],
  },
  en: {
    slogan: 'Born for freedom',
    cols: [
      {
        title: 'Bikes',
        links: [
          { label: 'All models', href: '/en/e-bikes' },
          { label: 'Compare models', href: '/en/e-bikes#model-comparison' },
          { label: 'A1', href: '/en/e-bikes/carbon-e-bike-klapprad-a1' },
          { label: 'L1', href: '/en/e-bikes/carbon-e-bike-klapprad-l1' },
          { label: 'L1 Pro', href: '/en/e-bikes/carbon-e-bike-klapprad-mittelmotor-l1-pro' },
          { label: 'A1 Ultra', href: '/en/e-bikes/carbon-e-bike-klapprad-a1-ultra' },
        ],
      },
      {
        title: 'Accessories',
        links: [
          { label: 'All Accessories', href: '/en/accessories' },
        ],
      },
      {
        title: 'Service',
        links: [
          { label: 'Book a test ride', href: '/en/test-ride' },
          { label: 'FAQ', href: '/en/services#faq' },
          { label: 'My ALSVID', href: '/en/account' },
          { label: 'My Bikes', href: '/en/account/vehicles' },
          { label: 'Warranty & Care', href: '/en/services#service-policies' },
          { label: 'User Manuals', href: '/en/services#product-support' },
          { label: 'Service & Contact', href: '/en/services' },
        ],
      },
      {
        title: 'About Us',
        links: [
          { label: 'Brand Story', href: '/en/brand' },
          { label: 'Design Philosophy', href: '/en/brand#design' },
          { label: 'Engineering', href: '/en/brand#tech' },
        ],
      },
      {
        title: 'Partners & Support',
        links: [
          { label: 'Dealer Partnership', href: '/en/dealers' },
          { label: 'Partnership Application', href: '/en/dealers#dealer-partner' },
          { label: 'Contact Support', href: '/en/services#contact' },
          { label: 'Newsletter', href: '/en/newsletter' },
        ],
      },
    ],
  },
};

// 底部自行车折叠车白色线稿 Logo
function BikeLogoFooter() {
  return (
    <svg width="42" height="28" viewBox="0 0 32 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

export async function SiteShellFrame({
  children,
  lang,
  override,
}: {
  children: React.ReactNode;
  lang: Locale;
  override?: {
    kind: 'announcement' | 'header' | 'footer';
    config: SiteAnnouncementConfig | SiteHeaderConfig | SiteFooterConfig | null;
  };
}) {
  const [template, live, legalPaths, publishedParts] = await Promise.all([
    getCmsProductTemplate(lang),
    getSiteShell(lang),
    getPublishedLegalPaths(lang),
    getProducts(lang, undefined, 'part'),
  ]);
  const shell = { ...live };
  if (override?.kind === 'announcement') shell.announcement = override.config?.kind === 'announcement' ? override.config : null;
  if (override?.kind === 'header') shell.header = override.config?.kind === 'header' ? override.config : null;
  if (override?.kind === 'footer') shell.footer = override.config?.kind === 'footer' ? override.config : null;

  const copy = LEGAL_TEXT[lang];
  const footerData = FOOTER_COLUMNS[lang];
  const publishedPartSlugs = new Set(publishedParts.map(item => item.slug).filter(Boolean));
  const defaultPartLinks = publishedParts.slice(0, 4).map(part => ({
    label: part.title,
    href: `/${lang}/products/${encodeURIComponent(part.slug)}`,
  }));
  const fallbackCols = footerData.cols.map((col, idx) =>
    idx === 1 && defaultPartLinks.length > 0
      ? { ...col, links: [...col.links, ...defaultPartLinks] }
      : col,
  );
  const footerGroups = shell.footer?.groups ?? fallbackCols;
  const publishedLegalPaths = new Set(legalPaths);
  const availableFooterGroups = footerGroups.map(group => ({
    ...group,
    links: group.links.filter(link => {
      const legalMatch = link.href.match(/^\/(de|en|zh)\/legal\/([^?#]+)$/);
      if (legalMatch) {
        const match = legalMatch;
        return match[1] !== lang || publishedLegalPaths.has(`/legal/${match[2]}`);
      }
      const partMatch = link.href.match(/^\/(?:de|en|zh)\/(?:accessories|products)\/([^?#]+)$/);
      if (partMatch) {
        return publishedPartSlugs.has(decodeURIComponent(partMatch[1]));
      }
      return true;
    }),
  })).filter(group => group.links.length > 0);
  // 主要页入口保底：CMS 页脚分组若漏配，底部补齐缺失项（与分组去重）；
  // 法定页不在此列，仍只在已发布时由下方 legal nav 显示，不编造链接。
  const essentialLinks: { label: string; href: string }[] = [
    { label: { de: 'Startseite', en: 'Home', zh: '首页' }[lang], href: `/${lang}` },
    { label: { de: 'Alle Modelle', en: 'All models', zh: '车型总览' }[lang], href: `/${lang}/e-bikes` },
    { label: { de: 'Modellvergleich', en: 'Compare models', zh: '车型对比' }[lang], href: `/${lang}/e-bikes#model-comparison` },
    { label: { de: 'Zubehör', en: 'Accessories', zh: '配件' }[lang], href: `/${lang}/accessories` },
    { label: { de: 'Probefahrt', en: 'Test ride', zh: '预约试骑' }[lang], href: `/${lang}/test-ride` },
    { label: { de: 'Service & Support', en: 'Service & support', zh: '服务与支持' }[lang], href: `/${lang}/services` },
    { label: { de: 'Häufige Fragen', en: 'FAQ', zh: '常见问题' }[lang], href: `/${lang}/services#faq` },
    { label: { de: 'Markengeschichte', en: 'Brand story', zh: '品牌故事' }[lang], href: `/${lang}/brand` },
    { label: { de: 'Händler', en: 'Dealers', zh: '经销商合作' }[lang], href: `/${lang}/dealers` },
    { label: { de: 'Newsletter', en: 'Newsletter', zh: '邮件订阅' }[lang], href: `/${lang}/newsletter` },
    { label: 'My ALSVID', href: `/${lang}/account` },
    { label: { de: 'Anfrage', en: 'Request bag', zh: '询价袋' }[lang], href: `/${lang}/cart` },
  ];
  const footerHrefs = new Set(availableFooterGroups.flatMap(group => group.links.map(link => link.href)));
  const missingEssentialLinks = essentialLinks.filter(link => !footerHrefs.has(link.href));

  return (
    <div lang={lang} className="site-shell-wrapper">
      {/* 顶部公告条（如果启用） */}
      {shell.announcement?.enabled && shell.announcement.text && (
        <aside className="site-announcement" data-module-id="ALSVID-G01">
          {shell.announcement.href ? (
            <Link href={shell.announcement.href}>{shell.announcement.text} →</Link>
          ) : (
            shell.announcement.text
          )}
        </aside>
      )}

      {/* 顶部深色高定导航栏 */}
      <SiteHeader locale={lang} catalogLayout={template?.catalogLayout || null} config={shell.header} />

      {/* 页面主内容 */}
      <div data-module-id="ALSVID-G03">{children}</div>

      {/* 购物车抽屉与设计预览焦点 */}
      <CartDrawer locale={lang} />
      <SupportConsult locale={lang} />
      <DesignPreviewFocus />

      {/* 底部深黑高定页脚 */}
      <footer className="site-footer site-footer--dark-theme" data-module-id="ALSVID-G04">
        <div className="site-footer-inner">
          <div className="site-footer-main">
            {/* 左侧品牌标示区 */}
            <div className="site-footer-brand-col">
              <div className="site-footer-brand-head">
                <BikeLogoFooter />
                <span className="site-footer-brand-title">ALSVID</span>
              </div>
              <span className="site-footer-slogan">{footerData.slogan}</span>
            </div>

            {/* 右侧 5 列导航结构 */}
            <div className="site-footer-navs">
              {availableFooterGroups.map((col, idx) => (
                <nav key={idx} className="site-footer-nav-col" aria-label={col.title}>
                  <strong className="site-footer-col-title">{col.title}</strong>
                  <div className="site-footer-col-links">
                    {col.links.map((link, j) => (
                      <Link key={j} href={link.href}>
                        {link.label}
                      </Link>
                    ))}
                  </div>
                </nav>
              ))}
            </div>
          </div>

          {/* 底部版权与法定信息 */}
          <div className="site-footer-bottom">
            <div className="site-footer-brand-row">
              <span>{(() => { const brand = shell.footer?.brand?.trim(); const fallback = { de: '© 2026 ALSVID. Alle Rechte vorbehalten.', en: '© 2026 ALSVID. All rights reserved.', zh: '© 2026 ALSVID. 版权所有。' }[lang]; return !brand || brand === '© 2026 ALSVID. Alle Rechte vorbehalten.' ? fallback : brand; })()}</span>
            </div>

            {missingEssentialLinks.length > 0 && (
              <nav className="site-footer-legal" aria-label={lang === 'zh' ? '主要页面' : lang === 'de' ? 'Hauptseiten' : 'Main pages'}>
                {missingEssentialLinks.map(link => (
                  <Link key={link.href} href={link.href}>{link.label}</Link>
                ))}
              </nav>
            )}
            <Link href={`/${lang}/search`}>{lang === 'zh' ? '全站搜索' : lang === 'de' ? 'Website durchsuchen' : 'Search the site'}</Link>

            {/* 法律条款链接 */}
            <nav className="site-footer-legal" aria-label={copy.legalAria}>
              {copy.legal.filter(([slug]) => publishedLegalPaths.has(`/legal/${slug}`)).map(([slug, label]) => (
                <Link key={slug} href={`/${lang}/legal/${slug}`}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
