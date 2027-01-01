import { isShellReviewVisualOnly } from '@/lib/shell-review-context';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cookies, draftMode } from 'next/headers';
import { getLegacyHomepage, getPreviewLayout, getPublishedLayout, getCmsPage, getCmsHomeReviewPreview, getProducts, getStorefrontLayoutReviewPreview, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { dedupeSnapshotCss, prepareLayoutSnapshot, snapshotAnchorColors } from '@/lib/layout-snapshot';
import { CmsBlocks } from '@/components/cms-blocks';
import { buildOrganizationGraph, buildSocialMetadata, homeSearchMetadata, localeAlternates, serializeJsonLd } from '@/lib/seo';
import {StorefrontLayoutReviewConfirm} from '@/components/storefront-layout-review-confirm';
import { CmsHomeReviewConfirm } from '@/components/cms-home-review-confirm';
import { HomePage as LegacyHomepageFallback } from '@/website/_components/home/home-page';
import { ModelShowcase, models } from '@/components/model-showcase';
import { SnapshotFoldingSteps } from '@/components/snapshot-folding-steps';

// 预览横幅：必须明确告诉运营「你现在看的不是线上内容」，否则极易误判发布结果。
const PREVIEW_TEXT: Record<Locale, { label: string; hint: string; sourceMismatch: string; exit: string }> = {
  de: {
    label: 'Entwurfsvorschau',
    hint: 'Sie sehen den unveröffentlichten Entwurf. Besucher sehen diese Inhalte nicht.',
    sourceMismatch: 'Der Entwurf existiert nur auf Chinesisch; die Sprachfassung entsteht erst beim Veröffentlichen.',
    exit: 'Vorschau beenden',
  },
  en: {
    label: 'Draft preview',
    hint: 'You are viewing the unpublished draft. Visitors do not see this content.',
    sourceMismatch: 'The draft only exists in Chinese; the localized version is produced at publish time.',
    exit: 'Exit preview',
  },
  zh: {
    label: '草稿预览中',
    hint: '当前展示的是未发布草稿，访客看不到这些内容。',
    sourceMismatch: '草稿只有中文源稿，该语言版本在发布时才会生成。',
    exit: '退出预览',
  },
};

const HOME_DESCRIPTION: Record<Locale, string> = {
  de: 'Entdecke die faltbaren Carbon-E-Bikes von ALSVID. Vergleiche Modelle, Faltmaße und technische Daten.',
  en: 'Explore ALSVID lightweight carbon folding e-bikes for urban commuting. Compare models, folding dimensions, motor specs, and prices.',
  zh: '探索 ALSVID 轻量碳纤维折叠电助力自行车系列，对比 A1、A1 Ultra、L1 与 L1 Pro 的折叠尺寸、电机配置与整车价格。',
};

const HOME_HEADINGS: Record<Locale, string> = {
  de: 'ALSVID Carbon-E-Falträder',
  en: 'ALSVID Carbon Folding E-Bikes',
  zh: 'ALSVID 碳纤维折叠电动自行车',
};

function homepageModuleIds(blocks: { id: string; componentKey: string; moduleId?: string; visible?: boolean }[]) {
  const ids: Record<string, string> = {};
  const activeBlocks = blocks.filter(b => b.visible !== false);
  const slots = ['ALSVID-G03-01', 'ALSVID-G03-02', 'ALSVID-G03-03', 'ALSVID-G03-04', 'ALSVID-G03-05'];
  activeBlocks.forEach((block, idx) => {
    if (block.moduleId) {
      ids[block.id] = block.moduleId;
    } else if (idx < slots.length) {
      ids[block.id] = slots[idx];
    }
  });
  return ids;
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams?:Promise<{reviewToken?:string;cmsReviewToken?:string}> }): Promise<Metadata> {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const query = await searchParams;
  if(query?.reviewToken || query?.cmsReviewToken)return {title:localeLabels[locale].tagline,robots:{index:false,follow:false,nocache:true}};
  const cmsHome = await getCmsPage(locale, '/');
  const text = localeLabels[locale];
  const { title, description } = homeSearchMetadata(
    locale, cmsHome?.seo?.title, cmsHome?.seo?.description, text.tagline, HOME_DESCRIPTION[locale],
  );
  // 预览态绝不能进搜索引擎：即使运营误把预览链接分享出去，也不会污染索引。
  if ((await draftMode()).isEnabled) {
    return { title, description, robots: { index: false, follow: false, nocache: true } };
  }
  return {
    title,
    description,
    alternates: localeAlternates(siteUrl, locale, ''),
    ...buildSocialMetadata({
      siteUrl,
      locale,
      path: '',
      title,
      description,
    }),
  };
}

export default async function Home({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams?:Promise<{reviewToken?:string;cmsReviewToken?:string;parent?:string;device?:string}> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const query=(await searchParams)||{};
  const layoutReview=query.reviewToken?await getStorefrontLayoutReviewPreview(locale,query.reviewToken):null;
  if(query.reviewToken&&!layoutReview)return <main className="container"><h1>首页审核预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到后台重新开始审核。</p></main>;
  const cmsReview=query.cmsReviewToken?await getCmsHomeReviewPreview(locale,query.cmsReviewToken):null;
  if(query.cmsReviewToken&&!cmsReview)return <main className="container"><h1>首页草稿预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到装修工作台重新开始审核。</p></main>;

  // 草稿预览：Draft Mode 开启且持有令牌时读未发布草稿，否则一律读已发布版本。
  // 令牌存在 HttpOnly Cookie 里，不出现在 URL 与页面源码中。
  let layout = null;
  let preview = false;
  let previewSourceMismatch = false;
  if (!layoutReview && !isShellReviewVisualOnly() && (await draftMode()).isEnabled) {
    const token = (await cookies()).get('alsvid_preview')?.value;
    if (token) {
      const draft = await getPreviewLayout(locale, token);
      if (draft?.html) {
        layout = draft;
        preview = true;
        // 草稿只有中文源稿；de/en 的快照是发布时才渲染的，这里必须如实提示
        previewSourceMismatch = Boolean(draft.draftSourceLocale && draft.draftSourceLocale !== locale);
      }
    }
  }
  if (!layout) layout = layoutReview?.html?layoutReview:await getPublishedLayout(locale);

  // 快照是「整页 HTML」，自带旧站的 header/footer。布局层已经有统一的头部和页脚，
  // 原样注入会出现两条导航、两个页脚，所以注入前先剥掉站点外壳、把线上绝对链接本地化。
  // 访客正式版有装修四车型区（ModelShowcase），隐藏快照重复的车型区；
  // 草稿/审核预览不展示装修区，保留快照原样供运营核对发布内容。
  const snapshotHtml = layout?.html ? prepareLayoutSnapshot(layout.html, locale, { hideDuplicateModelSection: !preview && !layoutReview }) : '';

  const published = preview || layoutReview || cmsReview ? [] : await getProducts(locale, undefined, 'vehicle');
  const homeModels = models.flatMap(model => {
    const product = published.find(item => item.slug === model.slug);
    return product ? [{ name: product.title, url: `${siteUrl}/${locale}/e-bikes/${model.slug}` }] : [];
  });
  const orgJsonLd = buildOrganizationGraph(siteUrl, locale, HOME_DESCRIPTION[locale], homeModels);

  // 优先尝试读取 CMS 统一页面系统配置的首页（支持与内容页统一的模块化编排）
  const cmsHome = cmsReview ? cmsReview.page : (layoutReview || preview ? null : await getCmsPage(locale, '/'));
  // An empty reviewed draft is still the exact draft: falling back to a
  // published layout would let an operator confirm the wrong content.
  if (cmsHome?.blocks && (cmsReview || cmsHome.blocks.length > 0)) {
    // 首页只展示四款整车（ModelShowcase H02）：CMS 商品类区块（商品画廊/
    // 列表/分类/配件）不得在访客首页再叠商品；草稿审核保留原样供核对。
    const homepageProductBlockKeys = new Set(['productGallery', 'productList', 'productCategory', 'accessories']);
    const visitorBlocks = cmsReview ? cmsHome.blocks : cmsHome.blocks.filter(block => !homepageProductBlockKeys.has(block.componentKey));
    return <main data-alsvid-layout-source="cms-page">
      {!cmsReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }} />}
      {!cmsReview && <ModelShowcase locale={locale} />}
      <CmsBlocks blocks={visitorBlocks} locale={locale} moduleIds={homepageModuleIds(visitorBlocks)} allowPrimaryHeading={false}/>
      {cmsReview&&<CmsHomeReviewConfirm receipt={cmsReview.receipt} session={cmsReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={cmsReview.draft} parentOrigin={query.parent||''}/>}
    </main>;
  }

  const legacyHome = snapshotHtml ? null : await getLegacyHomepage(locale);
  const snapshotCss = snapshotHtml && layout?.css ? dedupeSnapshotCss(layout.css) : '';
  const needsFallbackH1 = (preview || layoutReview) && Boolean(snapshotHtml) && !/<h1\b/i.test(snapshotHtml);
  return <main data-alsvid-layout-version={layoutReview?.revision??layout?.version??'unpublished'} data-alsvid-preview={preview?'draft':layoutReview?'release-review':'live'}>
    {!preview && !layoutReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }} />}
    {needsFallbackH1 && <h1 className="sr-only">{HOME_HEADINGS[locale]}</h1>}
    {preview && <div className="preview-banner" role="status">
      <strong>{PREVIEW_TEXT[locale].label}</strong>
      <span>{previewSourceMismatch ? PREVIEW_TEXT[locale].sourceMismatch : PREVIEW_TEXT[locale].hint}</span>
      <a href={`/api/preview/exit?locale=${locale}`}>{PREVIEW_TEXT[locale].exit}</a>
    </div>}
    {!preview && !layoutReview && <ModelShowcase locale={locale} />}
    {snapshotHtml ? <><style>{snapshotCss + snapshotAnchorColors(snapshotCss)}</style><><div className="home-route-layout" dangerouslySetInnerHTML={{ __html: snapshotHtml }} /><SnapshotFoldingSteps locale={locale} /></></> : <LegacyHomepageFallback showHeroAndModels={Boolean(preview || layoutReview)} locale={locale} myUrl={`/${locale}/account`} dealerUrl={`/${locale}/dealers`} content={legacyHome} />}
    {layoutReview&&<StorefrontLayoutReviewConfirm confirmationToken={layoutReview.confirmationToken} session={layoutReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={layoutReview.draft} parentOrigin={query.parent||''}/>}
    {cmsReview&&<CmsHomeReviewConfirm receipt={cmsReview.receipt} session={cmsReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={cmsReview.draft} parentOrigin={query.parent||''}/>}

  </main>;
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
