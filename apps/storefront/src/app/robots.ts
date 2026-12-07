import type { MetadataRoute } from 'next';
export const dynamic = 'force-dynamic';
import { siteUrl } from '@/lib/alsvid-api';

// 放行对外展示的商品/素材媒体路由（JSON-LD / OG / 详情图需被搜索引擎抓取），
// 同时继续禁止爬虫抓取业务 JSON 接口与私有账户/交易路径。
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/api/catalog/products/*/images/',
        '/api/public/cms-media/',
        '/api/public/sku-media/',
        '/api/public/home-media/',
      ],
      disallow: [
        '/api/',
        '/my',
        '/dealer',
        '/*/account',
        '/*/dealers/center',
        '/*/cart',
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
