import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/alsvid-api';

// 放行对外展示的商品/素材媒体路由（JSON-LD / OG / 详情图需被搜索引擎抓取），
// 同时继续禁止爬虫抓取业务 JSON 接口与私有账户/交易路径。
//
// AI 爬虫显式分组（GEO 决策留痕）：搜索/引用类（OAI-SearchBot、ChatGPT-User、
// PerplexityBot/User、Claude-SearchBot/User 等）与训练类（GPTBot、ClaudeBot、
// Google-Extended、CCBot、Applebot-Extended、Bytespider）目前都与 * 同口径
// 放行公开页面、私有路径照样禁止。如需关停训练抓取，只改 AI_TRAINING_BOTS
// 一组为 disallow '/' 即可，不影响搜索引用。
const ALLOW = [
  '/',
  '/api/catalog/products/*/images/',
  '/api/public/cms-media/',
  '/api/public/sku-media/',
  '/api/public/home-media/',
  '/api/public/model-media/',
];
const DISALLOW = [
  '/api/',
  '/my',
  '/dealer',
  '/*/account',
  '/*/dealers/center',
  '/*/cart',
];
const AI_SEARCH_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'Applebot',
  'meta-externalagent',
];
const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'CCBot',
  'Applebot-Extended',
  'Bytespider',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: ALLOW, disallow: DISALLOW },
      { userAgent: AI_SEARCH_BOTS, allow: ALLOW, disallow: DISALLOW },
      { userAgent: AI_TRAINING_BOTS, allow: ALLOW, disallow: DISALLOW },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
