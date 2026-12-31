import { getProducts, siteUrl } from '@/lib/alsvid-api';

// llms.txt（GEO）：给 AI 搜索/引用爬虫的品牌与站点地图摘要。
// 只写已发布、可核验的事实：车型与链接运行时取已发布目录，未公布的
// 认证/保修/网点不写承诺；交易模式如实说明为非约束性订购申请。
export const dynamic = 'force-dynamic';

export async function GET() {
  const [de, en, zh] = await Promise.all([getProducts('de'), getProducts('en'), getProducts('zh')]);
  const line = (locale: string, products: typeof de) => products
    .filter((product) => product.slug)
    .map((product) => `- [${product.title}](${siteUrl}/${locale}/${product.kind === 'part' ? 'products' : 'e-bikes'}/${encodeURIComponent(product.slug)})`)
    .join('\n');

  const body = `# ALSVID

> ALSVID builds lightweight carbon folding e-bikes for urban mobility. The official store is available in German (default), English and Chinese. Orders are currently non-binding order requests with a quotation; there is no online payment checkout yet. Bikes ship directly from China. There are currently no publicly searchable dealer or service locations; dealer partnership applications are open on the dealers page. Published specifications on each model page are the authoritative source; certification, warranty and service documents are published on the service page when available.

## Models and accessories (German)
${line('de', de) || `- [E-Bikes](${siteUrl}/de/e-bikes)`}

## Models and accessories (English)
${line('en', en) || `- [E-Bikes](${siteUrl}/en/e-bikes)`}

## 车型与配件（中文）
${line('zh', zh) || `- [整车](${siteUrl}/zh/e-bikes)`}

## Key pages
- [Startseite (DE)](${siteUrl}/de): Carbon-E-Falträder im Überblick
- [Home (EN)](${siteUrl}/en): Carbon folding e-bikes overview
- [首页 (ZH)](${siteUrl}/zh): 碳纤维折叠电动自行车
- [E-Bikes vergleichen (DE)](${siteUrl}/de/e-bikes)
- [Compare e-bikes (EN)](${siteUrl}/en/e-bikes)
- [整车对比 (ZH)](${siteUrl}/zh/e-bikes)
- [Zubehör (DE)](${siteUrl}/de/accessories)
- [Marke (DE)](${siteUrl}/de/brand)
- [Brand (EN)](${siteUrl}/en/brand)
- [品牌故事 (ZH)](${siteUrl}/zh/brand)
- [Service & FAQ (DE)](${siteUrl}/de/services)
- [Service & FAQ (EN)](${siteUrl}/en/services)
- [服务与常见问题 (ZH)](${siteUrl}/zh/services)
- [Händlerpartnerschaft (DE)](${siteUrl}/de/dealers)
- [Dealer partnership (EN)](${siteUrl}/en/dealers)
- [经销商合作 (ZH)](${siteUrl}/zh/dealers)
- [Probefahrt (DE)](${siteUrl}/de/test-ride)
- [Sitemap](${siteUrl}/sitemap.xml)
`;

  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
