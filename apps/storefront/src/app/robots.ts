import type { MetadataRoute } from 'next';
export const dynamic = 'force-dynamic';
import { siteUrl } from '@/lib/alsvid-api';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/my', '/dealer'] }, sitemap: `${siteUrl}/sitemap.xml` };
}
