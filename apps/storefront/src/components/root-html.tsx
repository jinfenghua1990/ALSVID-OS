import type { Metadata, Viewport } from 'next';
import { analyticsConfigFromEnv } from '@/lib/seo';
import { siteUrl } from '@/lib/alsvid-api';

// 多根布局共享件：[locale] 与 (misc) 各自是根布局，<html lang> 直接取路由参数，
// 不再用 headers() 读 middleware 注入的语言——headers() 会让全站页面被迫动态渲染、
// HTML 无法静态化/ISR，CDN 也无法缓存。语言来自 URL 本身，静态生成时即可确定。
const ROOT_DESCRIPTIONS: Record<string, string> = {
  de: 'ALSVID Carbon-E-Falträder für urbane Mobilität: Modelle, Faltmaße und technische Daten.',
  en: 'ALSVID lightweight carbon folding e-bikes for urban mobility: models, folded dimensions and specifications.',
  zh: 'ALSVID 轻量化碳纤维折叠电动自行车：车型、折叠尺寸与技术参数。',
};

export function rootMetadata(locale = 'de'): Metadata {
  const { googleVerification } = analyticsConfigFromEnv(process.env);
  return {
    metadataBase: new URL(siteUrl),
    title: { default: 'ALSVID', template: '%s · ALSVID' },
    // 无自带描述的页面按语言继承，避免 de/zh 页面挂英文 meta 描述
    description: ROOT_DESCRIPTIONS[locale] || ROOT_DESCRIPTIONS.de,
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  };
}

// viewportFit cover: 让 env(safe-area-inset-*) 在 iOS 刘海机上真实生效（粘性栏/胶囊/抽屉避让）。
export const rootViewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#111111' };

export function RootHtml({ lang, children }: Readonly<{ lang: string; children: React.ReactNode }>) {
  const { plausibleDomain, plausibleScriptUrl } = analyticsConfigFromEnv(process.env);
  return (
    <html lang={lang}>
      <body>
        {children}
        {plausibleDomain && plausibleScriptUrl && (
          <script defer data-domain={plausibleDomain} src={plausibleScriptUrl} />
        )}
      </body>
    </html>
  );
}
