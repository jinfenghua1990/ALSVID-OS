import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cookies, draftMode } from 'next/headers';
import { getLegacyHomepage, getPreviewLayout, getPublishedLayout, getCmsPage, getCmsHomeReviewPreview, getStorefrontLayoutReviewPreview, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { prepareLayoutSnapshot, snapshotAnchorColors } from '@/lib/layout-snapshot';
import { CmsBlocks } from '@/components/cms-blocks';
import { pageTitle } from '@/lib/seo';
import {StorefrontLayoutReviewConfirm} from '@/components/storefront-layout-review-confirm';
import { CmsHomeReviewConfirm } from '@/components/cms-home-review-confirm';
import { HomePage as LegacyHomepageFallback } from '@/website/_components/home/home-page';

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
  de: 'Entdecke ALSVID E-Bikes und elektrische Mobilität.',
  en: 'Explore ALSVID electric bikes and mobility.',
  zh: '探索 ALSVID 电动自行车与城市出行解决方案。',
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
  if(query?.reviewToken || query?.cmsReviewToken || (await draftMode()).isEnabled)return {title:localeLabels[locale].tagline,robots:{index:false,follow:false,nocache:true}};
  const cmsHome = await getCmsPage(locale, '/');
  const text = localeLabels[locale];
  const title = cmsHome?.seo?.title ? pageTitle(cmsHome.seo.title) : text.tagline;
  const description = cmsHome?.seo?.description || HOME_DESCRIPTION[locale];
  return {
    title,
    description,
    alternates: {
      canonical: `${siteUrl}/${locale}`,
      languages: { de: `${siteUrl}/de`, en: `${siteUrl}/en`, zh: `${siteUrl}/zh`, 'x-default': `${siteUrl}/de` },
    },
  };
}

export default async function Home({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams?:Promise<{reviewToken?:string;cmsReviewToken?:string;parent?:string;device?:string}> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const query=(await searchParams)||{};
  if (query.reviewToken && query.cmsReviewToken) return <main role="alert">装修审核凭证冲突，请返回工作台重新打开。</main>;
  const layoutReview=query.reviewToken?await getStorefrontLayoutReviewPreview(locale,query.reviewToken):null;
  if(query.reviewToken&&!layoutReview)return <main className="container"><h1>首页审核预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到后台重新开始审核。</p></main>;
  const cmsReview=query.cmsReviewToken?await getCmsHomeReviewPreview(locale,query.cmsReviewToken):null;
  if(query.cmsReviewToken&&!cmsReview)return <main className="container"><h1>首页草稿预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到装修工作台重新开始审核。</p></main>;

  // 草稿预览：Draft Mode 开启且持有令牌时读未发布草稿，否则一律读已发布版本。
  // 令牌存在 HttpOnly Cookie 里，不出现在 URL 与页面源码中。
  let layout = null;
  let preview = false;
  let previewSourceMismatch = false;
  if (!layoutReview && !cmsReview && (await draftMode()).isEnabled) {
    const token = (await cookies()).get('alsvid_preview')?.value;
    if (token) {
      const draft = await getPreviewLayout(locale, token);
      if (draft) {
        layout = draft;
        preview = true;
        // 草稿只有中文源稿；de/en 的快照是发布时才渲染的，这里必须如实提示
        previewSourceMismatch = Boolean(draft.draftSourceLocale && draft.draftSourceLocale !== locale);
      }
    }
    if (!preview) return <main role="alert">装修草稿预览已失效，请返回装修工作台重新打开。</main>;
  }
  if (layoutReview) layout = layoutReview;

  // 优先尝试读取 CMS 统一页面系统配置的首页（支持与内容页统一的模块化编排）
  const cmsHome = cmsReview ? cmsReview.page : (layoutReview || preview ? null : await getCmsPage(locale, '/'));
  // An empty reviewed draft is still the exact draft: falling back to a
  // published layout would let an operator confirm the wrong content.
  if (cmsHome) {
    return <main data-alsvid-layout-source="cms-page">
      <CmsBlocks blocks={cmsHome.blocks} locale={locale} moduleIds={homepageModuleIds(cmsHome.blocks)}/>
      {cmsReview&&<CmsHomeReviewConfirm receipt={cmsReview.receipt} session={cmsReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={cmsReview.draft} parentOrigin={query.parent||''}/>}
    </main>;
  }

  // Only an absent CMS publication may use the migration layout. Empty CMS
  // publications above are authoritative. Reviews must never show another version.
  if (!layout && !preview && !layoutReview) layout = await getPublishedLayout(locale);
  const snapshotHtml = layout?.html ? prepareLayoutSnapshot(layout.html, locale) : '';
  if ((preview || layoutReview) && !snapshotHtml) {
    return <main role="alert" data-alsvid-layout-source="empty-preview">装修预览没有可显示的内容，请返回装修工作台检查草稿。</main>;
  }
  const legacyHome = snapshotHtml ? null : await getLegacyHomepage(locale);
  return <main data-alsvid-layout-source={snapshotHtml?'layout-snapshot':'legacy-home'} data-alsvid-layout-version={layoutReview?.revision??layout?.version??'unpublished'} data-alsvid-preview={preview?'draft':layoutReview?'release-review':'live'}>
    {preview && <div className="preview-banner" role="status">
      <strong>{PREVIEW_TEXT[locale].label}</strong>
      <span>{previewSourceMismatch ? PREVIEW_TEXT[locale].sourceMismatch : PREVIEW_TEXT[locale].hint}</span>
      <a href={`/api/preview/exit?locale=${locale}`}>{PREVIEW_TEXT[locale].exit}</a>
    </div>}
    {snapshotHtml ? <><style>{(layout?.css || '') + snapshotAnchorColors(layout?.css || '')}</style><div className="home-route-layout" dangerouslySetInnerHTML={{ __html: snapshotHtml }} /></> : <LegacyHomepageFallback locale={locale} myUrl={`/${locale}/account`} dealerUrl={`/${locale}/dealers`} content={legacyHome} />}
    {layoutReview&&<StorefrontLayoutReviewConfirm confirmationToken={layoutReview.confirmationToken} session={layoutReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={layoutReview.draft} parentOrigin={query.parent||''}/>}
    {cmsReview&&<CmsHomeReviewConfirm receipt={cmsReview.receipt} session={cmsReview.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={cmsReview.draft} parentOrigin={query.parent||''}/>}

  </main>;
}
